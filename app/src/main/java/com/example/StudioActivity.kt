package com.example

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.annotation.RequiresApi
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Hosts the 3D studio (assets/studio3d). The page is served from the APK under an https origin, because the
 * video encoder, the project database and WebAssembly streaming are only available to secure origins.
 */
class StudioActivity : Activity() {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private lateinit var updater: Updater
    private lateinit var versions: Versions
    @Volatile private var shared: String? = null
    private var pendingFiles: ValueCallback<Array<Uri>>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        root = FrameLayout(this).apply { setBackgroundColor(BACKGROUND) }
        setContentView(root)
        // Android 15+ always draws edge to edge: keep the tools clear of the camera cut-out and the keyboard.
        root.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val safe = insets.getInsets(WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            }
            insets
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                OnBackInvokedCallback { goBack() },
            )
        }
        versions = Versions(this)
        updater = Updater(this, versions, { event -> runOnUiThread { web?.evaluateJavascript("window.onAppUpdate && window.onAppUpdate($event)", null) } }, { runOnUiThread { reopenStudio() } })
        if (savedInstanceState == null) receive(intent)
        openStudio()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val old = versions.code
        receive(intent)
        if (old != versions.code) reopenStudio()
    }

    /** The launcher shortcut that leaves an earlier release, and film code sent here from another app. */
    private fun receive(intent: Intent?) {
        when (intent?.action) {
            ACTION_LATEST -> versions.forget()
            Intent.ACTION_SEND, Intent.ACTION_VIEW -> {
                val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
                @Suppress("DEPRECATION")
                val uri = intent.data ?: intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                if (uri == null) offer(text) else if (uri.scheme == "content") Thread {
                    offer(runCatching { contentResolver.openInputStream(uri)?.use { read(it) } }.onFailure { Log.e(TAG, "shared file", it) }.getOrNull() ?: text)
                }.start()
            }
        }
    }

    private fun read(input: InputStream): String? {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val n = input.read(buffer)
            if (n < 0) return out.toString("UTF-8")
            out.write(buffer, 0, n)
            if (out.size() > MAX_SHARED) return null
        }
    }

    private fun offer(text: String?) {
        if (text.isNullOrBlank()) return
        shared = text
        runOnUiThread { web?.evaluateJavascript("window.onShared && window.onShared()", null) }
    }

    /** After another release was chosen. The page has saved its film by then. */
    private fun reopenStudio() {
        if (isDestroyed) return
        web?.let { root.removeView(it); it.destroy() }
        web = null
        openStudio()
        if (versions.code > 0) Toast.makeText(this, getString(R.string.earlier_release, versions.name), Toast.LENGTH_LONG).show()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun openStudio() {
        val debuggable = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        if (debuggable) WebView.setWebContentsDebuggingEnabled(true) // left alone otherwise: test images of Android turn it on by themselves
        val view = WebView(this)
        view.setBackgroundColor(BACKGROUND)
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true // files the user picks for import arrive as content:// URIs
            setSupportZoom(false)
            textZoom = 100
        }
        view.webViewClient = StudioClient()
        view.webChromeClient = StudioChrome()
        view.addJavascriptInterface(StudioHost(), "StudioHost")
        root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        web = view
        view.loadUrl("$ORIGIN/index.html")
    }

    override fun onResume() {
        super.onResume()
        web?.onResume()
    }

    override fun onPause() {
        // The page saves the open project when it is hidden.
        web?.onPause()
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onDestroy() {
        updater.close()
        pendingFiles?.onReceiveValue(null)
        pendingFiles = null
        web?.let { root.removeView(it); it.destroy() }
        web = null
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
    }

    // Used below Android 13; newer versions go through the dispatcher registered in onCreate.
    @Suppress("DEPRECATION")
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = goBack()

    /** Back closes the topmost panel of the studio first, and only then leaves the app. */
    private fun goBack() {
        val view = web ?: return finish()
        view.evaluateJavascript("!!(window.studioBack && window.studioBack())") { handled ->
            if (handled != "true") moveTaskToBack(true)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != PICK_FILES) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        val callback = pendingFiles ?: return
        pendingFiles = null
        val clip = data?.clipData
        val uris = when {
            resultCode != RESULT_OK || data == null -> null
            clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            else -> data.data?.let { arrayOf(it) }
        }
        callback.onReceiveValue(uris)
    }

    private inner class StudioClient : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val url = request.url
            if (url.host != HOST) return null
            val path = url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            if (path.split('/').any { it == ".." }) return notFound()
            return try {
                val headers = mapOf("Cache-Control" to "no-cache", "Access-Control-Allow-Origin" to ORIGIN)
                val type = mimeOf(path)
                val charset = if (type.startsWith("text/") || type == "application/json") "utf-8" else null
                WebResourceResponse(type, charset, 200, "OK", headers, versions.open(path))
            } catch (e: IOException) {
                notFound()
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (request.url.host == HOST) return false
            if (request.url.scheme == "https" || request.url.scheme == "http") {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (e: ActivityNotFoundException) {
                    Log.w(TAG, "No browser for ${request.url}")
                }
            }
            return true
        }

        /** A heavy scene can exhaust the renderer's memory. Projects are saved as they change, so reopen the last one. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.e(TAG, "Renderer stopped")
            root.removeView(view)
            view.destroy()
            if (web === view) web = null
            if (!isFinishing) root.postDelayed({ if (web == null && !isDestroyed) openStudio() }, 400)
            return true
        }

        private fun notFound() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArray(0).inputStream())
    }

    private inner class StudioChrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            pendingFiles?.onReceiveValue(null)
            pendingFiles = callback
            // Phones have no MIME type for GLB, FBX or BVH, so offer every file and let the importer check it.
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            return try {
                @Suppress("DEPRECATION")
                startActivityForResult(pick, PICK_FILES)
                true
            } catch (e: ActivityNotFoundException) {
                pendingFiles = null
                false
            }
        }

        override fun onConsoleMessage(message: ConsoleMessage): Boolean {
            if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                Log.e(TAG, "${message.message()} (${message.sourceId()}:${message.lineNumber()})")
            }
            return true
        }
    }

    private class Save(val out: OutputStream, val uri: Uri?, val file: File?, val label: String)

    /** The page streams finished films and project files through this bridge, a slice at a time. Calls arrive off the main thread. */
    private inner class StudioHost {
        private val saves = ConcurrentHashMap<Int, Save>()
        private val ids = AtomicInteger()

        @JavascriptInterface
        fun beginSave(name: String, mime: String): Int {
            val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().ifEmpty { "file" }
            return try {
                val save = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) publicSave(clean, mime) else privateSave(clean, mime)
                ids.incrementAndGet().also { saves[it] = save }
            } catch (e: Exception) {
                Log.e(TAG, "beginSave", e)
                0
            }
        }

        @JavascriptInterface
        fun appendSave(id: Int, base64: String): Boolean {
            val save = saves[id] ?: return false
            return try {
                save.out.write(Base64.decode(base64, Base64.DEFAULT))
                true
            } catch (e: Exception) {
                Log.e(TAG, "appendSave", e)
                saves.remove(id)
                discard(save)
                false
            }
        }

        /** Returns where the file is, in words, or an empty string when it could not be stored. */
        @JavascriptInterface
        fun endSave(id: Int): String {
            val save = saves.remove(id) ?: return ""
            return try {
                save.out.close()
                if (save.uri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    contentResolver.update(save.uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
                }
                save.label
            } catch (e: Exception) {
                Log.e(TAG, "endSave", e)
                discard(save)
                ""
            }
        }

        /** The installed version, for the updates page. */
        @JavascriptInterface
        fun appInfo(): String = updater.info().toString()

        /** Answers through window.onAppReleases(text or null). */
        @JavascriptInterface
        fun fetchReleases() = updater.releases { text ->
            val value = if (text == null) "null" else JSONObject.quote(text)
            runOnUiThread { web?.evaluateJavascript("window.onAppReleases && window.onAppReleases($value)", null) }
        }

        @JavascriptInterface
        fun update(job: String) = updater.update(JSONObject(job))

        /** Uses an earlier release inside this app. */
        @JavascriptInterface
        fun openVersion(job: String) = updater.openVersion(JSONObject(job))

        @JavascriptInterface
        fun openInstalled() = updater.openInstalled()

        /** Film code sent from another app, once; empty when there is none. */
        @JavascriptInterface
        fun takeShared(): String = shared.orEmpty().also { shared = null }

        @JavascriptInterface
        fun cancelUpdate() = updater.cancel()

        @JavascriptInterface
        fun allowUpdates() = runOnUiThread { updater.askPermission() }

        /** Keeps a full APK of any release in the Download folder. */
        @JavascriptInterface
        fun saveApk(job: String) {
            val file = JSONObject(job)
            var id = 0
            updater.save(file, {
                id = beginSave(file.getString("name"), "application/vnd.android.package-archive")
                saves[id]?.out ?: throw IOException("cannot create the file")
            }, { endSave(id).ifEmpty { throw IOException("cannot store the file") } })
        }

        /** Opens the earlier 2D map simulator, which is still part of the app. */
        @JavascriptInterface
        fun openClassic() {
            runOnUiThread { startActivity(Intent(this@StudioActivity, MainActivity::class.java)) }
        }

        @RequiresApi(Build.VERSION_CODES.Q)
        private fun publicSave(name: String, mime: String): Save {
            val video = mime.startsWith("video/")
            val folder = (if (video) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_DOWNLOADS) + "/ScenarioStudio"
            val table = if (video) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime.substringBefore(';'))
                put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = contentResolver.insert(table, values) ?: throw IOException("MediaStore refused $name")
            val out = contentResolver.openOutputStream(uri) ?: throw IOException("Cannot write $uri")
            return Save(out.buffered(), uri, null, "$folder/$name")
        }

        /** Before Android 10 the shared folders need a storage permission, so the app's own folder is used. */
        private fun privateSave(name: String, mime: String): Save {
            val kind = if (mime.startsWith("video/")) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_DOWNLOADS
            val folder = getExternalFilesDir(kind) ?: filesDir
            val file = File(folder, name)
            return Save(file.outputStream().buffered(), null, file, file.path)
        }

        private fun discard(save: Save) {
            runCatching { save.out.close() }
            runCatching { save.uri?.let { contentResolver.delete(it, null, null) } }
            save.file?.delete()
        }
    }

    private companion object {
        const val TAG = "ScenarioStudio"
        const val ACTION_LATEST = "com.example.LATEST"
        const val MAX_SHARED = 40_000_000
        const val HOST = "appassets.androidplatform.net" // reserved by Google for content served from inside an app
        const val ORIGIN = "https://$HOST"
        const val PICK_FILES = 41
        val BACKGROUND = Color.rgb(16, 24, 32)

        fun mimeOf(path: String) = when (path.substringAfterLast('.', "").lowercase()) {
            "html" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json" -> "application/json"
            "wasm" -> "application/wasm"
            "webp" -> "image/webp"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "svg" -> "image/svg+xml"
            "woff2" -> "font/woff2"
            "glb" -> "model/gltf-binary"
            "mp3" -> "audio/mpeg"
            "ogg" -> "audio/ogg"
            else -> "application/octet-stream"
        }
    }
}
