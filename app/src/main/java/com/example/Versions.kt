package com.example

import android.app.Activity
import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipFile

/**
 * Going back to an earlier release. Android never installs an older app over a newer one, and removing the app would
 * remove the films with it. The studio itself is a set of files inside the APK, so the APK of the earlier release is kept
 * beside the app and the studio is served from there. The installed app stays, and so do the films.
 */
class Versions(private val activity: Activity) {
    private val folder = File(activity.filesDir, "versions")
    private val prefs = activity.getSharedPreferences("versions", Context.MODE_PRIVATE)
    // A replaced file is not closed: the page may still be reading from it. It goes away with the last reader.
    @Volatile private var zip: ZipFile? = null

    val installed: PackageInfo get() = activity.packageManager.getPackageInfo(activity.packageName, 0)

    /** The earlier release in use, or null when the installed one is. */
    @Volatile var code = 0L
        private set
    @Volatile var name = ""
        private set
    val apk: File? get() = if (code > 0) File(folder, "$code.apk") else null

    init {
        // An update that was installed since then ends the visit to the earlier release.
        val chosen = prefs.getLong("code", 0)
        if (chosen > 0 && prefs.getLong("over", 0) == codeOf(installed)) {
            runCatching { load(chosen) }.onFailure { Log.e(TAG, "earlier release", it) }
        }
        if (code == 0L) forget()
    }

    /** Takes over an APK that has been checked against its published hash. */
    fun use(file: File, wanted: Long) {
        val own = signers(activity.packageManager.getPackageInfo(activity.packageName, SIGNERS))
        val other = activity.packageManager.getPackageArchiveInfo(file.path, SIGNERS) ?: throw IllegalStateException("not an app")
        check(other.packageName == activity.packageName && codeOf(other) == wanted) { "another app" }
        check(own.isNotEmpty() && signers(other) == own) { "signed with another key" }
        folder.mkdirs()
        val place = File(folder, "$wanted.apk")
        if (!file.renameTo(place)) {
            file.copyTo(place, overwrite = true)
            file.delete()
        }
        load(wanted)
        prefs.edit().putLong("code", wanted).putLong("over", codeOf(installed)).commit()
        folder.listFiles()?.forEach { if (it != place) it.delete() }
    }

    /** Back to the installed release. */
    fun forget() {
        zip = null
        code = 0
        name = ""
        prefs.edit().clear().commit()
        folder.deleteRecursively()
    }

    fun open(path: String): InputStream {
        val z = zip ?: return activity.assets.open("studio3d/$path")
        val entry = z.getEntry("assets/studio3d/$path") ?: throw IOException("no $path")
        return z.getInputStream(entry)
    }

    private fun load(wanted: Long) {
        val file = File(folder, "$wanted.apk")
        val next = ZipFile(file)
        if (next.getEntry("assets/studio3d/index.html") == null) {
            next.close()
            throw IOException("no studio in build $wanted")
        }
        val label = activity.packageManager.getPackageArchiveInfo(file.path, 0)?.versionName.orEmpty()
        zip = next
        code = wanted
        name = label
    }

    companion object {
        private const val TAG = "ScenarioStudio"

        @Suppress("DEPRECATION")
        private val SIGNERS = PackageManager.GET_SIGNATURES or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else 0) // Android 9 reads those of a file only when asked for both

        @Suppress("DEPRECATION")
        fun codeOf(p: PackageInfo) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) p.longVersionCode else p.versionCode.toLong()

        @Suppress("DEPRECATION")
        private fun signers(p: PackageInfo): Set<String> {
            val list = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) p.signingInfo?.apkContentsSigners ?: p.signatures else p.signatures
            return list.orEmpty().filterNotNull().map { it.toCharsString() }.toSet()
        }
    }
}
