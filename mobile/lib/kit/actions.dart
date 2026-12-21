import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../widgets/common.dart';

/// Runs an ERP server action (same rules as the web) and shows the result.
/// Returns the server's JSON on success, or null when cancelled or refused.
Future<Json?> runErpAction(
  BuildContext context,
  String name, {
  String? id,
  Map<String, Object?>? fields,
  bool? active,
  String? confirmTitle,
  String? confirmText,
  String confirmLabel = 'Yes',
  bool danger = false,
  String? done,
}) async {
  if (confirmTitle != null) {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(confirmTitle),
        content: confirmText == null ? null : Text(confirmText),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Back')),
          FilledButton(
            style: danger ? FilledButton.styleFrom(backgroundColor: Colors.red.shade700) : null,
            onPressed: () => Navigator.pop(context, true),
            child: Text(confirmLabel),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return null;
  }
  final api = SessionScope.api(context);
  try {
    final res = await api.post('/actions/$name', {
      'id': ?id,
      'active': ?active,
      'fields': fields ?? const <String, Object?>{},
    });
    if (context.mounted && done != null) showMessage(context, done);
    return res;
  } on ApiException catch (e) {
    if (context.mounted) showMessage(context, e.message);
    return null;
  }
}
