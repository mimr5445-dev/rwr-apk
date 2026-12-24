# The page calls these by name.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
# Readable crash reports, and names that stay the same from one build to the next.
-dontobfuscate
