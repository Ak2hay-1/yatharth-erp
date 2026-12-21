import 'package:flutter/services.dart';

/// Calls into the Android side (MainActivity.kt) for things a web view can't do alone.
class NativeChannel {
  static const _channel = MethodChannel('in.yatharthafoods.erp/native');

  static Future<void> print({required int webViewId, required String title}) =>
      _channel.invokeMethod('print', {'webViewId': webViewId, 'title': title});

  static Future<String?> saveFile({
    required String name,
    required String mime,
    required Uint8List bytes,
  }) =>
      _channel.invokeMethod<String>('saveFile', {'name': name, 'mime': mime, 'bytes': bytes});

  static Future<void> openExternal(String url) => _channel.invokeMethod('openExternal', {'url': url});

  static Future<List<String>> pickFiles({
    required List<String> acceptTypes,
    required bool multiple,
    required bool capture,
  }) async {
    final picked = await _channel.invokeListMethod<String>('pickFiles', {
      'acceptTypes': acceptTypes,
      'multiple': multiple,
      'capture': capture,
    });
    return picked ?? const [];
  }

  static Future<void> toast(String text) => _channel.invokeMethod('toast', {'text': text});
}
