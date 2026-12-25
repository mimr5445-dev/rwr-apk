package com.example

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.DataInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream

/**
 * Updates the app from its GitHub releases. An update is normally a patch (see studio3d/tools/apk-patch.mjs): the parts
 * of the new APK that differ from the installed one. The rebuilt APK is byte for byte the published file, so Android
 * checks its signature as usual and installs it over the app, keeping the user's films.
 *
 * @param emit receives {state, ...} for the page: download, prepare, install, permission, saved, opened, cancelled, error
 * @param reopen starts the studio again after another release was chosen
 */
class Updater(private val activity: Activity, private val versions: Versions, private val emit: (JSONObject) -> Unit, private val reopen: () -> Unit) {
    private val worker = Executors.newSingleThreadExecutor()
    private val folder = File(activity.cacheDir, "updates")
    @Volatile private var cancelled = false
    @Volatile private var busy = false
    @Volatile private var connection: HttpURLConnection? = null

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = installStatus(intent)
    }

    init {
        val filter = IntentFilter(ACTION_STATUS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            activity.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            activity.registerReceiver(receiver, filter)
        }
    }

    fun close() {
        cancel()
        activity.unregisterReceiver(receiver)
        worker.shutdown()
    }

    fun info(): JSONObject {
        // While an earlier release is in use its page sees itself as the installed one, and so offers the way forward.
        val own = versions.installed
        val old = versions.code
        return JSONObject().put("code", if (old > 0) old else Versions.codeOf(own)).put("name", if (old > 0) versions.name else own.versionName)
            .put("installed", Versions.codeOf(own)).put("installedName", own.versionName).put("canOpen", true).put("canInstall", canInstall()).put("busy", busy)
    }

    /**
     * The list of releases, or null. It is a file of the newest release: GitHub's API allows only a few requests per
     * address, and mobile networks put many phones behind one. The page cannot read it itself (no CORS headers).
     */
    fun releases(done: (String?) -> Unit) = Thread {
        val text = runCatching {
            val c = URL(LIST).openConnection() as HttpURLConnection
            c.connectTimeout = 15_000
            c.readTimeout = 15_000
            c.useCaches = false
            try {
                if (c.responseCode == HttpURLConnection.HTTP_OK) c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) } else null
            } finally {
                c.disconnect()
            }
        }.getOrNull()
        done(text)
    }.start()

    private fun canInstall() = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.packageManager.canRequestPackageInstalls()

    /** Android asks the owner once to let this app install updates. Some versions restart the app when that is granted. */
    fun askPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
        } catch (e: android.content.ActivityNotFoundException) {
            activity.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS))
        }
    }

    fun cancel() {
        cancelled = true
        connection?.let { c -> Thread { runCatching { c.disconnect() } }.start() }
    }

    /** @param job {url, size, sha256} of the file to download, and patch: true with apkSha256 when it is a patch */
    fun update(job: JSONObject) = run {
        // Pages of earlier releases know only this way forward: to the installed release nothing has to be fetched.
        val target = buildOf(job.getString("url"))
        val installed = Versions.codeOf(versions.installed)
        if (target == installed) {
            versions.forget()
            opened()
            return@run
        }
        if (target < installed) {
            visit(job, target)
            return@run
        }
        if (!canInstall()) {
            state("permission")
            return@run
        }
        val patch = job.optBoolean("patch")
        val file = download(job, if (patch) "patch" else "apk")
        state("prepare")
        val apk = if (patch) File(folder, "new.apk").also { rebuild(base(file), file, it) } else file
        if (patch) check(sha256(apk) == job.getString("apkSha256")) { "rebuilt APK does not match" }
        install(apk)
    }

    /** Uses an earlier release inside this app; the job is the same as for update. */
    fun openVersion(job: JSONObject) = run { visit(job, buildOf(job.getString("url"))) }

    /** Leaves the earlier release. */
    fun openInstalled() = run {
        versions.forget()
        opened()
    }

    private fun visit(job: JSONObject, target: Long) {
        check(target in FIRST_BUILD until Versions.codeOf(versions.installed)) { "build $target cannot be opened here" }
        val patch = job.optBoolean("patch")
        val file = download(job, if (patch) "patch" else "apk")
        state("prepare")
        val apk = if (patch) File(folder, "old.apk").also { rebuild(base(file), file, it) } else file
        check(sha256(apk) == job.getString("apkSha256").lowercase()) { "APK does not match" }
        versions.use(apk, target)
        folder.deleteRecursively()
        opened()
    }

    private fun opened() {
        state("opened")
        reopen()
    }

    /** The APK a patch starts from: that of the earlier release in use, or the installed one. */
    private fun base(patch: File): File {
        val installed = File(activity.applicationInfo.sourceDir)
        val visited = versions.apk ?: return installed
        val head = DataInputStream(patch.inputStream()).use { s -> ByteArray(52).also(s::readFully) }
        val hash = head.copyOfRange(20, 52).joinToString("") { "%02x".format(it) }
        return if (sha256(visited) == hash) visited else installed
    }

    /** Stores a full APK in the user's Download folder. */
    fun save(job: JSONObject, open: () -> OutputStream, done: () -> String) = run {
        val file = download(job, "apk")
        state("prepare")
        open().use { out -> file.inputStream().use { it.copyTo(out) } }
        file.delete()
        emit(JSONObject().put("state", "saved").put("where", done()))
    }

    private fun run(task: () -> Unit) {
        if (busy) return
        busy = true
        cancelled = false
        worker.execute {
            try {
                task()
            } catch (e: Exception) {
                if (cancelled) state("cancelled") else {
                    Log.e(TAG, "update", e)
                    val kind = when {
                        e is NoSpace -> "space"
                        e is IOException -> "network"
                        else -> "damaged"
                    }
                    emit(JSONObject().put("state", "error").put("kind", kind).put("detail", e.message.orEmpty()))
                }
            } finally {
                busy = false
            }
        }
    }

    private class NoSpace : IOException("not enough storage")

    private fun state(name: String) = emit(JSONObject().put("state", name))

    /** Continues a partial file where it stopped, also after the app was closed, so a weak connection still gets there. */
    private fun download(job: JSONObject, kind: String): File {
        val url = job.getString("url")
        val size = job.getLong("size")
        val hash = job.getString("sha256").lowercase()
        require(url.startsWith(SOURCE)) { "unexpected address" }
        require(size in 1..MAX_SIZE && hash.matches(Regex("[0-9a-f]{64}"))) { "bad description" }
        folder.mkdirs()
        val file = File(folder, "$hash.$kind")
        folder.listFiles()?.forEach { if (it != file) it.delete() }
        val room = size - file.length() + (if (kind == "patch") File(activity.applicationInfo.sourceDir).length() * 2 else size)
        if (folder.usableSpace < room) throw NoSpace()
        var failures = 0
        while (file.length() < size) {
            val before = file.length()
            try {
                fetch(url, file, size)
                if (file.length() < size) throw IOException("connection closed early")
            } catch (e: IOException) {
                if (cancelled) throw e
                failures = if (file.length() > before) 1 else failures + 1
                if (failures > 5) throw e
                emit(JSONObject().put("state", "waiting").put("done", file.length()).put("total", size))
                Thread.sleep(1500L * failures)
            }
            if (cancelled) throw IOException("cancelled")
        }
        if (sha256(file) != hash) {
            file.delete()
            throw IllegalStateException("download does not match")
        }
        return file
    }

    private fun fetch(url: String, file: File, size: Long) {
        val have = file.length()
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 20_000
            readTimeout = 30_000
            setRequestProperty("Accept-Encoding", "identity")
            if (have > 0) setRequestProperty("Range", "bytes=$have-")
        }
        connection = c
        try {
            val resumed = c.responseCode == HttpURLConnection.HTTP_PARTIAL
            if (!resumed && c.responseCode != HttpURLConnection.HTTP_OK) throw IOException("HTTP ${c.responseCode}")
            var done = if (resumed) have else 0L
            var shown = 0L
            c.inputStream.use { input ->
                FileOutputStream(file, resumed).use { out ->
                    val buffer = ByteArray(64 * 1024)
                    while (!cancelled) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        done += n
                        if (done > size) throw IllegalStateException("file is larger than announced")
                        out.write(buffer, 0, n)
                        val now = System.nanoTime()
                        if (now - shown > 100_000_000 || done == size) {
                            shown = now
                            emit(JSONObject().put("state", "download").put("done", done).put("total", size))
                        }
                    }
                }
            }
        } finally {
            connection = null
            c.disconnect()
        }
    }

    private fun install(apk: File) {
        val installer = activity.packageManager.packageInstaller
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(activity.packageName)
        params.setSize(apk.length())
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            session.openWrite("app.apk", 0, apk.length()).use { out ->
                apk.inputStream().use { it.copyTo(out, 256 * 1024) }
                session.fsync(out)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
            val status = Intent(ACTION_STATUS).setPackage(activity.packageName)
            session.commit(PendingIntent.getBroadcast(activity, id, status, flags).intentSender)
        }
        state("install")
    }

    private fun installStatus(intent: Intent) {
        when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                activity.startActivity(confirm)
            }
            PackageInstaller.STATUS_SUCCESS -> folder.deleteRecursively()
            PackageInstaller.STATUS_FAILURE_ABORTED -> state("cancelled")
            else -> {
                val detail = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()
                Log.e(TAG, "install failed $status $detail")
                val kind = when (status) {
                    PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "signature"
                    PackageInstaller.STATUS_FAILURE_STORAGE -> "space"
                    PackageInstaller.STATUS_FAILURE_BLOCKED -> "blocked"
                    else -> "install"
                }
                emit(JSONObject().put("state", "error").put("kind", kind).put("detail", detail))
            }
        }
    }

    companion object {
        private const val TAG = "ScenarioStudio"
        private const val ACTION_STATUS = "com.example.UPDATE_STATUS"
        private const val SOURCE = "https://github.com/mimr5445-dev/rwr-apk/releases/download/"
        private const val LIST = "https://github.com/mimr5445-dev/rwr-apk/releases/latest/download/list.json"
        private const val FIRST_BUILD = 23L // earlier builds are another app to Android
        private const val MAX_SIZE = 1L shl 30

        /** The build a release file leads to. A patch names it itself: those for going back belong to the newer release. */
        fun buildOf(url: String) = (Regex("-to-(\\d+)\\.patch$").find(url) ?: Regex("-build\\.(\\d+)/").find(url))?.groupValues?.get(1)?.toLong() ?: throw IllegalArgumentException("unexpected address")

        fun sha256(file: File): String {
            val digest = MessageDigest.getInstance("SHA-256")
            DigestInputStream(file.inputStream(), digest).use { s -> val b = ByteArray(256 * 1024); while (s.read(b) >= 0) Unit }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }

        /** Applies a patch. The format is described in studio3d/tools/apk-patch.mjs. */
        fun rebuild(old: File, patch: File, out: File) {
            DataInputStream(BufferedInputStream(patch.inputStream())).use { head ->
                val magic = ByteArray(4).also(head::readFully)
                check(String(magic, Charsets.US_ASCII) == "SSP1") { "not a patch" }
                check(head.readLong() == old.length()) { "patch is for another version" }
                val size = head.readLong()
                val oldHash = ByteArray(32).also(head::readFully).joinToString("") { "%02x".format(it) }
                head.readFully(ByteArray(32))
                check(sha256(old) == oldHash) { "patch is for another version" }
                val steps = DataInputStream(BufferedInputStream(GZIPInputStream(head), 64 * 1024))
                val buffer = ByteArray(256 * 1024)
                RandomAccessFile(old, "r").use { from ->
                    out.outputStream().buffered(256 * 1024).use { to ->
                        var written = 0L
                        while (true) {
                            val step = steps.readByte().toInt()
                            if (step == 0) break
                            if (step == 1) from.seek(steps.readLong()) else check(step == 2) { "damaged patch" }
                            var left = steps.readInt()
                            written += left
                            check(left >= 0 && written <= size) { "damaged patch" }
                            while (left > 0) {
                                val n = minOf(left, buffer.size)
                                if (step == 1) from.readFully(buffer, 0, n) else steps.readFully(buffer, 0, n)
                                to.write(buffer, 0, n)
                                left -= n
                            }
                        }
                        check(written == size) { "damaged patch" }
                    }
                }
            }
        }
    }
}
