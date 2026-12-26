package com.cook45.imagecompressor.image_compressor

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.concurrent.Executors

class MainActivity : FlutterActivity() {
    private val codecChannelName = "com.cook45.imagecompressor/native_codec"
    private val platformChannelName = "com.cook45.imagecompressor/platform"

    private val workerPool = Executors.newFixedThreadPool(2)
    private val mainHandler = Handler(Looper.getMainLooper())

    private val reqPickImages = 4501
    private val reqPickDir = 4502
    private var pendingPickImagesResult: MethodChannel.Result? = null
    private var pendingPickDirResult: MethodChannel.Result? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, codecChannelName)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "decodeImageBytes" -> {
                        val bytes = call.argument<ByteArray>("bytes")
                        if (bytes == null) {
                            result.error("ARG_ERROR", "Missing bytes", null)
                            return@setMethodCallHandler
                        }
                        workerPool.execute {
                            try {
                                val decoded = decodeToRgba(bytes)
                                mainHandler.post { result.success(decoded) }
                            } catch (e: Exception) {
                                mainHandler.post {
                                    result.error("DECODE_ERROR", e.message, null)
                                }
                            }
                        }
                    }

                    "encodeWebpRgba" -> {
                        val rgba = call.argument<ByteArray>("rgba")
                        val width = call.argument<Int>("width") ?: 0
                        val height = call.argument<Int>("height") ?: 0
                        val quality = (call.argument<Int>("quality") ?: 80).coerceIn(0, 100)
                        val lossless = call.argument<Boolean>("lossless") ?: false
                        if (rgba == null || width <= 0 || height <= 0) {
                            result.error("ARG_ERROR", "Invalid RGBA args", null)
                            return@setMethodCallHandler
                        }
                        workerPool.execute {
                            try {
                                val encoded = encodeWebp(rgba, width, height, quality, lossless)
                                mainHandler.post { result.success(encoded) }
                            } catch (e: Exception) {
                                mainHandler.post {
                                    result.error("ENCODE_ERROR", e.message, null)
                                }
                            }
                        }
                    }

                    "encodeJpegRgba" -> {
                        val rgba = call.argument<ByteArray>("rgba")
                        val width = call.argument<Int>("width") ?: 0
                        val height = call.argument<Int>("height") ?: 0
                        val quality = (call.argument<Int>("quality") ?: 85).coerceIn(1, 100)
                        if (rgba == null || width <= 0 || height <= 0) {
                            result.error("ARG_ERROR", "Invalid RGBA args", null)
                            return@setMethodCallHandler
                        }
                        workerPool.execute {
                            try {
                                val encoded = encodeJpeg(rgba, width, height, quality)
                                mainHandler.post { result.success(encoded) }
                            } catch (e: Exception) {
                                mainHandler.post {
                                    result.error("ENCODE_ERROR", e.message, null)
                                }
                            }
                        }
                    }

                    "scanMediaFile" -> {
                        val path = call.argument<String>("path")
                        if (path != null) {
                            MediaScannerConnection.scanFile(
                                applicationContext,
                                arrayOf(path),
                                null,
                                null
                            )
                        }
                        result.success(true)
                    }

                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, platformChannelName)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "getAppDirs" -> {
                        val configDir = applicationContext.filesDir.absolutePath
                        val picturesDir =
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
                        val defaultOut = File(picturesDir, "ImageCompressor")
                        val fallbackOut = File(
                            applicationContext.getExternalFilesDir(Environment.DIRECTORY_PICTURES)
                                ?: applicationContext.filesDir,
                            "ImageCompressor"
                        )
                        val chosenOut = try {
                            if (!defaultOut.exists()) defaultOut.mkdirs()
                            if (defaultOut.exists() && defaultOut.canWrite()) {
                                defaultOut.absolutePath
                            } else {
                                fallbackOut.mkdirs()
                                fallbackOut.absolutePath
                            }
                        } catch (_: Exception) {
                            fallbackOut.mkdirs()
                            fallbackOut.absolutePath
                        }
                        result.success(
                            mapOf(
                                "configDir" to configDir,
                                "defaultOutputDir" to chosenOut
                            )
                        )
                    }

                    "pickImages" -> {
                        if (pendingPickImagesResult != null) {
                            result.error("BUSY", "Picker already active", null)
                            return@setMethodCallHandler
                        }
                        pendingPickImagesResult = result
                        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "image/*"
                            putExtra(
                                Intent.EXTRA_MIME_TYPES,
                                arrayOf(
                                    "image/jpeg",
                                    "image/png",
                                    "image/webp",
                                    "image/heic",
                                    "image/heif"
                                )
                            )
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                        @Suppress("DEPRECATION")
                        startActivityForResult(intent, reqPickImages)
                    }

                    "pickDirectory" -> {
                        if (pendingPickDirResult != null) {
                            result.error("BUSY", "Directory picker already active", null)
                            return@setMethodCallHandler
                        }
                        pendingPickDirResult = result
                        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                            addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                            )
                        }
                        @Suppress("DEPRECATION")
                        startActivityForResult(intent, reqPickDir)
                    }

                    "saveFileToTreeUri" -> {
                        val treeUriStr = call.argument<String>("treeUri")
                        val fileName = call.argument<String>("fileName")
                        val mimeType = call.argument<String>("mimeType") ?: "image/jpeg"
                        val bytes = call.argument<ByteArray>("bytes")
                        if (treeUriStr == null || fileName == null || bytes == null) {
                            result.error("ARG_ERROR", "Missing arguments", null)
                            return@setMethodCallHandler
                        }
                        workerPool.execute {
                            try {
                                val treeUri = Uri.parse(treeUriStr)
                                val docId = DocumentsContract.getTreeDocumentId(treeUri)
                                val parentDocUri =
                                    DocumentsContract.buildDocumentUriUsingTree(treeUri, docId)
                                val createdUri = DocumentsContract.createDocument(
                                    contentResolver,
                                    parentDocUri,
                                    mimeType,
                                    fileName
                                ) ?: throw IllegalStateException("Failed to create SAF document")

                                contentResolver.openOutputStream(createdUri)?.use { out ->
                                    out.write(bytes)
                                    out.flush()
                                } ?: throw IllegalStateException("Failed to open output stream")

                                // Verify written size via AssetFileDescriptor
                                val writtenSize = contentResolver
                                    .openAssetFileDescriptor(createdUri, "r")
                                    ?.use { it.length }
                                    ?: bytes.size.toLong()

                                mainHandler.post {
                                    result.success(
                                        mapOf(
                                            "savedPath" to createdUri.toString(),
                                            "verifiedDiskBytes" to writtenSize.toInt()
                                        )
                                    )
                                }
                            } catch (e: Exception) {
                                mainHandler.post {
                                    result.error("SAF_WRITE_ERROR", e.message, null)
                                }
                            }
                        }
                    }

                    else -> result.notImplemented()
                }
            }
    }

    @Deprecated("Handled for FlutterActivity compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)

        if (requestCode == reqPickImages) {
            val cb = pendingPickImagesResult
            pendingPickImagesResult = null
            if (cb == null) return

            if (resultCode != Activity.RESULT_OK || data == null) {
                cb.success(emptyList<String>())
                return
            }

            val uris = mutableListOf<Uri>()
            val clipData = data.clipData
            if (clipData != null) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i).uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }

            workerPool.execute {
                val copiedPaths = mutableListOf<String>()
                val importDir = File(cacheDir, "imported_images").apply { mkdirs() }
                for (uri in uris) {
                    try {
                        val displayName = resolveDisplayName(uri)
                            ?: "image_${System.currentTimeMillis()}.jpg"
                        val safeName = displayName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                        val outFile = File(importDir, "${System.nanoTime()}_$safeName")
                        contentResolver.openInputStream(uri)?.use { input ->
                            FileOutputStream(outFile).use { output ->
                                input.copyTo(output)
                            }
                        }
                        if (outFile.exists() && outFile.length() > 0) {
                            copiedPaths.add(outFile.absolutePath)
                        }
                    } catch (_: Exception) {
                        // Skip unreadable URI
                    }
                }
                mainHandler.post { cb.success(copiedPaths) }
            }
            return
        }

        if (requestCode == reqPickDir) {
            val cb = pendingPickDirResult
            pendingPickDirResult = null
            if (cb == null) return

            if (resultCode != Activity.RESULT_OK || data?.data == null) {
                cb.success(null)
                return
            }

            val treeUri = data.data!!
            try {
                contentResolver.takePersistableUriPermission(
                    treeUri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or
                        Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                )
            } catch (_: Exception) {}
            cb.success(treeUri.toString())
        }
    }

    private fun resolveDisplayName(uri: Uri): String? {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) return cursor.getString(idx)
                }
            }
        return uri.lastPathSegment
    }

    private fun decodeToRgba(bytes: ByteArray): Map<String, Any>? {
        val rawBitmap: Bitmap = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val source = ImageDecoder.createSource(ByteBuffer.wrap(bytes))
            ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                decoder.isMutableRequired = false
            }
        } else {
            val opts = BitmapFactory.Options().apply {
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                ?: return null
        }

        val bitmap = if (rawBitmap.config != Bitmap.Config.ARGB_8888) {
            val converted = rawBitmap.copy(Bitmap.Config.ARGB_8888, false)
            rawBitmap.recycle()
            converted
        } else {
            rawBitmap
        }

        val width = bitmap.width
        val height = bitmap.height
        val buf = ByteBuffer.allocate(width * height * 4)
        bitmap.copyPixelsToBuffer(buf)
        bitmap.recycle()

        return mapOf(
            "width" to width,
            "height" to height,
            "rgba" to buf.array()
        )
    }

    private fun rgbaToBitmap(rgba: ByteArray, width: Int, height: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        bitmap.copyPixelsFromBuffer(ByteBuffer.wrap(rgba))
        return bitmap
    }

    private fun encodeWebp(
        rgba: ByteArray,
        width: Int,
        height: Int,
        quality: Int,
        lossless: Boolean
    ): ByteArray {
        val bitmap = rgbaToBitmap(rgba, width, height)
        try {
            val baos = ByteArrayOutputStream()
            val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if (lossless) Bitmap.CompressFormat.WEBP_LOSSLESS else Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }
            val q = if (lossless && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) 100 else quality
            bitmap.compress(format, q, baos)
            return baos.toByteArray()
        } finally {
            bitmap.recycle()
        }
    }

    private fun encodeJpeg(
        rgba: ByteArray,
        width: Int,
        height: Int,
        quality: Int
    ): ByteArray {
        val bitmap = rgbaToBitmap(rgba, width, height)
        try {
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
            return baos.toByteArray()
        } finally {
            bitmap.recycle()
        }
    }

    override fun onDestroy() {
        workerPool.shutdownNow()
        super.onDestroy()
    }
}
