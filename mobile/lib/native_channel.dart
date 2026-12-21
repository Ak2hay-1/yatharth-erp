import 'package:flutter/services.dart';

/// Calls into the Android side (MainActivity.kt).
class NativeChannel {
  static const _channel = MethodChannel('in.yatharthafoods.erp/native');

  /// Opens a phone number, WhatsApp link, mail or web page in its own app.
  static Future<void> openExternal(String url) => _channel.invokeMethod('openExternal', {'url': url});

  static Future<void> toast(String text) => _channel.invokeMethod('toast', {'text': text});
}
