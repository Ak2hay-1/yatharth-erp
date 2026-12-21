import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../native_channel.dart';
import '../widgets/common.dart';

/// Downloads an ERP file (/files/{kind}/{id}) and opens the share sheet.
Future<void> downloadAndShare(BuildContext context, String kind, String id) async {
  showMessage(context, 'Downloading…');
  try {
    final file = await SessionScope.api(context).download('/files/$kind/${Uri.encodeComponent(id)}');
    await NativeChannel.saveFile(name: file.name, mime: file.mime, bytes: Uint8List.fromList(file.bytes));
  } on ApiException catch (e) {
    if (context.mounted) showMessage(context, e.message);
  } catch (_) {
    if (context.mounted) showMessage(context, 'Could not save the file.');
  }
}

/// Sends an action with files as multipart: fields plus files under [fileField].
Future<Json?> runActionWithFiles(
  BuildContext context,
  String name, {
  String? id,
  required Map<String, String> fields,
  required String fileField,
  required List<PickedFile> files,
}) async {
  final api = SessionScope.api(context);
  try {
    return await api.postMultipart('/actions/$name', {...fields, '_id': ?id}, [
      for (final f in files) http.MultipartFile.fromBytes(fileField, f.bytes, filename: f.name),
    ]);
  } on ApiException catch (e) {
    if (context.mounted) showMessage(context, e.message);
    return null;
  }
}
