import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../native_channel.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';

/// Call and WhatsApp buttons for a party's phone number.
Widget contactButtons(String rawPhone) {
  final phone = rawPhone.replaceAll(RegExp(r'[^0-9+]'), '');
  if (phone.isEmpty) return const SizedBox.shrink();
  final wa = phone.length == 10 ? '91$phone' : phone.replaceAll('+', '');
  return Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Wrap(spacing: 8, children: [
      OutlinedButton.icon(
        onPressed: () => NativeChannel.openExternal('tel:$phone'),
        icon: const Icon(Icons.call_outlined),
        label: const Text('Call'),
      ),
      OutlinedButton.icon(
        onPressed: () => NativeChannel.openExternal('https://wa.me/$wa'),
        icon: const Icon(Icons.chat_outlined),
        label: const Text('WhatsApp'),
      ),
    ]),
  );
}

/// Item line tile: name, qty × rate, amount.
Widget lineTile(Json l, {bool withRate = true, String? extra}) {
  final item = l.obj('item');
  final unit = item.str('unit');
  final amount = l.numv('qty') * l.numv('rate');
  return ListTile(
    dense: true,
    title: Text(item.str('name')),
    subtitle: Text([
      withRate ? '${f.qty(l.numv('qty'), unit)} × ${f.rupees(l.numv('rate'), paise: true)}' : f.qty(l.numv('qty'), unit),
      ?extra,
    ].join(' · ')),
    trailing: withRate ? Text(f.rupees(amount, paise: true), style: const TextStyle(fontWeight: FontWeight.w600)) : null,
  );
}

/// Lines as the form's LinesSpec expects: {item, qty, rate}.
List<Json> formLines(List<Json> lines) => [
      for (final l in lines) {'item': l.obj('item'), 'qty': l.numv('qty'), 'rate': l.numv('rate')},
    ];

double linesTotal(List<Json> lines) => lines.fold(0, (s, l) => s + l.numv('qty') * l.numv('rate'));

/// Opens a screen and returns when it closes.
Future<void> push(BuildContext context, Widget screen) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));

/// True when the signed-in user may use finance sections (Admin, Super Admin).
bool isFinance(BuildContext context) => SessionScope.of(context).user?.isFinance ?? false;
bool isSuperAdmin(BuildContext context) => SessionScope.of(context).user?.role == 'SUPER_ADMIN';
