package com.example.data

import android.content.Context
import android.graphics.BitmapFactory
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap

object AssetBitmapCache {
    private val cache = ConcurrentHashMap<String, ImageBitmap>()

    suspend fun load(context: Context, assetPath: String): ImageBitmap? {
        cache[assetPath]?.let { return it }
        return withContext(Dispatchers.IO) {
            try {
                context.assets.open(assetPath).use { stream ->
                    val bmp = BitmapFactory.decodeStream(stream)?.asImageBitmap()
                    if (bmp != null) cache[assetPath] = bmp
                    bmp
                }
            } catch (_: Exception) {
                null
            }
        }
    }
}
