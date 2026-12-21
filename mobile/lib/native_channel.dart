import 'package:flutter/services.dart';

/// A file picked on the phone or taken with the camera.
class PickedFile {
  PickedFile(this.name, this.mime, this.bytes);
  final String name;
  final String mime;
  final Uint8List bytes;
}

/// Calls into the Android side (MainActivity.kt).
class NativeChannel {
  static const _channel = MethodChannel('in.yatharthafoods.erp/native');

  /// Opens a phone number, WhatsApp link, mail or web page in its own app.
  static Future<void> openExternal(String url) => _channel.invokeMethod('openExternal', {'url': url});

  /// Saves to Downloads › Yatharth ERP and opens the share sheet.
  static Future<String?> saveFile({required String name, required String mime, required Uint8List bytes}) =>
      _channel.invokeMethod<String>('saveFile', {'name': name, 'mime': mime, 'bytes': bytes});

  static Future<List<PickedFile>> pickFiles({bool multiple = false, bool camera = false, bool imagesOnly = false}) async {
    final raw = await _channel.invokeListMethod<Object?>('pickFiles', {
      'multiple': multiple,
      'camera': camera,
      'imagesOnly': imagesOnly,
    });
    return [
      for (final m in raw ?? const <Object?>[])
        if (m is Map && m['bytes'] is Uint8List)
          PickedFile(m['name']?.toString() ?? 'file', m['mime']?.toString() ?? 'application/octet-stream', m['bytes'] as Uint8List),
    ];
  }

  static Future<void> toast(String text) => _channel.invokeMethod('toast', {'text': text});
}
