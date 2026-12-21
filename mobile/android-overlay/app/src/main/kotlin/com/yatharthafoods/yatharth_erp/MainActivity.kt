package com.yatharthafoods.yatharth_erp

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Yatharth ERP. The app's screens are native Flutter screens that talk to the ERP's
 * JSON API; this activity opens phone numbers, WhatsApp, mail and web links in their own apps.
 */
class MainActivity : FlutterActivity() {

    private val channelName = "in.yatharthafoods.erp/native"

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName).setMethodCallHandler { call, result ->
            when (call.method) {
                "openExternal" -> openExternal(call.argument<String>("url"), result)
                "toast" -> {
                    toast(call.argument<String>("text") ?: "")
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }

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

    private fun toast(text: String) {
        if (text.isNotBlank()) Toast.makeText(this, text, Toast.LENGTH_SHORT).show()
    }
}
