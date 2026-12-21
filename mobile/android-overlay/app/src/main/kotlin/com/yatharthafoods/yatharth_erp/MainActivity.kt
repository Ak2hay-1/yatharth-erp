package com.yatharthafoods.yatharth_erp

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.util.concurrent.Executors

/**
 * Yatharth ERP. The screens are native Flutter screens that talk to the ERP's JSON API.
 * This activity adds phone features: open call/WhatsApp/web links, save and share files
 * (invoices, reports, documents), and pick files or take photos for uploads.
 */
class MainActivity : FlutterActivity() {

    private val channelName = "in.yatharthafoods.erp/native"
    private val pickRequest = 4101
    private val io = Executors.newSingleThreadExecutor()
    private var pendingPick: MethodChannel.Result? = null
    private var cameraUri: Uri? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName).setMethodCallHandler { call, result ->
            try {
                when (call.method) {
                    "openExternal" -> openExternal(call.argument<String>("url"), result)
                    "saveFile" -> saveFile(call, result)
                    "pickFiles" -> pickFiles(call, result)
                    "toast" -> {
                        toast(call.argument<String>("text") ?: "")
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            } catch (e: Exception) {
                result.error("native_error", e.message, null)
            }
        }
    }

    // ---- Links ------------------------------------------------------------

    private fun openExternal(url: String?, result: MethodChannel.Result) {
        val uri = Uri.parse(url ?: "")
        val scheme = uri.scheme?.lowercase() ?: ""
        if (scheme !in setOf("https", "http", "mailto", "tel", "whatsapp", "upi")) {
            result.success(false)
            return
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            result.success(true)
        } catch (e: Exception) {
            toast("No app on this phone can open that link.")
            result.success(false)
        }
    }

    // ---- Save and share files ---------------------------------------------

    private fun safeName(raw: String?): String {
        val cleaned = (raw ?: "").replace(Regex("[\\\\/:*?\"<>|\\n\\r]"), "_").trim()
        return cleaned.ifEmpty { "yatharth-erp-file" }.take(120)
    }

    private fun saveFile(call: MethodCall, result: MethodChannel.Result) {
        val name = safeName(call.argument<String>("name"))
        val mime = call.argument<String>("mime")?.takeIf { it.isNotBlank() } ?: "application/octet-stream"
        val bytes = call.argument<ByteArray>("bytes") ?: ByteArray(0)
        io.execute {
            try {
                val dir = File(cacheDir, "shared").apply { mkdirs() }
                val file = File(dir, name)
                file.writeBytes(bytes)
                val inDownloads = copyToDownloads(name, mime, bytes)
                val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
                runOnUiThread {
                    if (inDownloads) toast("Saved to Downloads › Yatharth ERP")
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = mime
                        putExtra(Intent.EXTRA_STREAM, uri)
                        clipData = ClipData.newRawUri(name, uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(send, "Open or share $name"))
                    result.success(if (inDownloads) "downloads" else "shared")
                }
            } catch (e: Exception) {
                runOnUiThread {
                    toast("Could not save $name.")
                    result.error("save_failed", e.message, null)
                }
            }
        }
    }

    private fun copyToDownloads(name: String, mime: String, bytes: ByteArray): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        return try {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, mime)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Yatharth ERP")
            }
            val item = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
            contentResolver.openOutputStream(item)?.use { it.write(bytes) } ?: return false
            true
        } catch (e: Exception) {
            false
        }
    }

    // ---- Pick files or take a photo -----------------------------------------

    private fun pickFiles(call: MethodCall, result: MethodChannel.Result) {
        pendingPick?.success(emptyList<Map<String, Any>>())
        pendingPick = result
        cameraUri = null
        val multiple = call.argument<Boolean>("multiple") ?: false
        val camera = call.argument<Boolean>("camera") ?: false
        val imagesOnly = call.argument<Boolean>("imagesOnly") ?: false

        val content = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = if (imagesOnly) "image/*" else "*/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        }
        val cameraIntent = cameraIntent()
        val intent = if (camera && cameraIntent != null) {
            cameraIntent
        } else {
            Intent.createChooser(content, "Choose a file").apply {
                if (cameraIntent != null) putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
            }
        }
        startActivityForResult(intent, pickRequest)
    }

    private fun cameraIntent(): Intent? {
        val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        if (intent.resolveActivity(packageManager) == null) return null
        val dir = File(cacheDir, "camera").apply { mkdirs() }
        val file = File(dir, "photo-${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
        cameraUri = uri
        intent.putExtra(MediaStore.EXTRA_OUTPUT, uri)
        intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return intent
    }

    @Deprecated("Uses the platform result callback on purpose; FlutterActivity is not a ComponentActivity.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != pickRequest) return
        val result = pendingPick ?: return
        pendingPick = null

        val uris = mutableListOf<Uri>()
        if (resultCode == Activity.RESULT_OK) {
            val clip = data?.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { uris.add(it) }
            } else {
                data?.data?.let { uris.add(it) }
            }
            if (uris.isEmpty()) cameraUri?.let { uris.add(it) }
        }
        io.execute {
            val files = uris.mapNotNull { readUri(it) }
            runOnUiThread { result.success(files) }
        }
    }

    private fun readUri(uri: Uri): Map<String, Any>? = try {
        val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: ByteArray(0)
        if (bytes.isEmpty()) {
            null
        } else {
            var name = uri.lastPathSegment ?: "file"
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst() && !c.isNull(0)) name = c.getString(0)
            }
            val mime = contentResolver.getType(uri) ?: if (name.endsWith(".jpg")) "image/jpeg" else "application/octet-stream"
            mapOf("name" to name, "mime" to mime, "bytes" to bytes)
        }
    } catch (e: Exception) {
        null
    }

    private fun toast(text: String) {
        if (text.isNotBlank()) Toast.makeText(this, text, Toast.LENGTH_SHORT).show()
    }
}
