package com.yatharthafoods.yatharth_erp

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.widget.Toast
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugins.webviewflutter.WebViewFlutterAndroidExternalApi
import java.io.File
import java.util.concurrent.Executors

/**
 * Yatharth ERP. The Flutter side shows the live ERP in a web view; this activity
 * adds what a web view can't do alone: printing, saving/sharing files and picking
 * files or photos for uploads.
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
                    "print" -> printPage(flutterEngine, call, result)
                    "saveFile" -> saveFile(call, result)
                    "openExternal" -> openExternal(call.argument<String>("url"), result)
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

    // ---- Print ------------------------------------------------------------

    @Suppress("DEPRECATION")
    private fun printPage(engine: FlutterEngine, call: MethodCall, result: MethodChannel.Result) {
        val id = (call.argument<Number>("webViewId") ?: -1).toLong()
        val webView = WebViewFlutterAndroidExternalApi.getWebView(engine, id)
        if (webView == null) {
            result.error("no_webview", "Page not ready to print", null)
            return
        }
        val title = call.argument<String>("title")?.takeIf { it.isNotBlank() } ?: "Yatharth ERP"
        val printManager = getSystemService(Context.PRINT_SERVICE) as PrintManager
        printManager.print(title, webView.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
        result.success(null)
    }

    // ---- Save and share files ---------------------------------------------

    private fun safeName(raw: String?): String {
        var clean = (raw ?: "").replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim()
        if (clean.isEmpty() || clean == "." || clean == "..") clean = "file"
        if (clean.length > 120) clean = clean.takeLast(120)
        return clean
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

    // ---- Links outside the ERP --------------------------------------------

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

    // ---- File and photo uploads -------------------------------------------

    private fun pickFiles(call: MethodCall, result: MethodChannel.Result) {
        pendingPick?.success(emptyList<String>())
        pendingPick = result
        cameraUri = null

        val accept = (call.argument<List<String>>("acceptTypes") ?: emptyList())
            .flatMap { it.split(",") }
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }
        val multiple = call.argument<Boolean>("multiple") ?: false
        val capture = call.argument<Boolean>("capture") ?: false

        val mimes = accept.map { type ->
            when {
                type.contains("/") -> type
                type == ".pdf" -> "application/pdf"
                type == ".csv" -> "text/csv"
                type in setOf(".jpg", ".jpeg", ".png", ".webp", ".heic") -> "image/*"
                else -> "*/*"
            }
        }.distinct()
        val wantsImages = mimes.isEmpty() || mimes.any { it.startsWith("image/") || it == "*/*" }

        val content = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = if (mimes.size == 1) mimes[0] else "*/*"
            if (mimes.size > 1 && "*/*" !in mimes) putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        }

        val camera = if (wantsImages) cameraIntent() else null
        val intent = if (capture && camera != null) {
            camera
        } else {
            Intent.createChooser(content, "Choose a file").apply {
                if (camera != null) putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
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

        val picked = mutableListOf<String>()
        if (resultCode == Activity.RESULT_OK) {
            val clip = data?.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { picked.add(it.toString()) }
            } else {
                data?.data?.let { picked.add(it.toString()) }
            }
            if (picked.isEmpty()) {
                val photo = cameraUri
                if (photo != null && photoHasBytes(photo)) picked.add(photo.toString())
            }
        }
        result.success(picked)
    }

    private fun photoHasBytes(uri: Uri): Boolean = try {
        contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length > 0 } ?: false
    } catch (e: Exception) {
        false
    }

    private fun toast(text: String) {
        if (text.isNotBlank()) Toast.makeText(this, text, Toast.LENGTH_SHORT).show()
    }
}
