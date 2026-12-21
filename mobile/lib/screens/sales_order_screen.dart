import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../native_channel.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';

/// One sales order: customer, lines, invoices, and Confirm for drafts.
class SalesOrderScreen extends StatefulWidget {
  const SalesOrderScreen({super.key, required this.orderId});
  final String orderId;

  @override
  State<SalesOrderScreen> createState() => _SalesOrderScreenState();
}

class _SalesOrderScreenState extends State<SalesOrderScreen> {
  int _version = 0;
  bool _busy = false;

  Future<void> _confirm(Json order) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Confirm ${order.str('number')}?'),
        content: const Text(
            'The ERP checks stock (earliest expiry first) and, for commercial orders, the customer\'s credit limit.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Confirm')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await SessionScope.api(context).post('/sales/orders/${Uri.encodeComponent(widget.orderId)}/confirm');
      if (!mounted) return;
      showMessage(context, 'Order confirmed');
      setState(() => _version++);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sales order')),
      body: Loader<Json>(
        key: ValueKey(_version),
        load: () => SessionScope.api(context).get('/sales/orders/${Uri.encodeComponent(widget.orderId)}'),
        builder: (context, data, reload) {
          final o = data.obj('order');
          final c = o.obj('customer');
          final phone = c.str('phone').replaceAll(RegExp(r'[^0-9+]'), '');
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 32), children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(
                        child: Text(o.str('number'),
                            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Brand.graphite)),
                      ),
                      StatusPill(o.str('status')),
                    ]),
                    const SizedBox(height: 4),
                    Text('${f.titleCase(o.str('kind'))} · ${o.str('channel')} · ${f.date(o.strOrNull('date'))}',
                        style: const TextStyle(color: Brand.graphiteSoft)),
                    if (o.strOrNull('promisedDate') != null)
                      Text('Delivery promised ${f.date(o.strOrNull('promisedDate'))}',
                          style: const TextStyle(color: Brand.graphiteSoft)),
                    const Divider(height: 24),
                    Text(c.str('name'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                    if (c.str('city').isNotEmpty) Text(c.str('city'), style: const TextStyle(color: Brand.graphiteSoft)),
                    if (c.str('gstin').isNotEmpty)
                      Text('GSTIN ${c.str('gstin')}', style: const TextStyle(color: Brand.graphiteSoft)),
                    if (phone.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Wrap(spacing: 8, children: [
                          OutlinedButton.icon(
                            onPressed: () => NativeChannel.openExternal('tel:$phone'),
                            icon: const Icon(Icons.call_outlined),
                            label: const Text('Call'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => NativeChannel.openExternal(
                                'https://wa.me/${phone.length == 10 ? '91$phone' : phone.replaceAll('+', '')}'),
                            icon: const Icon(Icons.chat_outlined),
                            label: const Text('WhatsApp'),
                          ),
                        ]),
                      ),
                  ]),
                ),
              ),
              const SectionTitle('Items'),
              Card(
                clipBehavior: Clip.antiAlias,
                child: Column(children: [
                  for (final l in o.list('lines'))
                    ListTile(
                      title: Text(l.obj('item').str('name')),
                      subtitle: Text('${f.qty(l.numv('qty'), l.obj('item').str('unit'))} × ${f.rupees(l.numv('rate'), paise: true)}'),
                      trailing: Text(f.rupees(l.numv('amount'), paise: true), style: const TextStyle(fontWeight: FontWeight.w600)),
                    ),
                  const Divider(height: 1),
                  ListTile(
                    title: const Text('Total before GST', style: TextStyle(fontWeight: FontWeight.w700)),
                    trailing: Text(f.rupees(o.numv('subtotal'), paise: true),
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                  ),
                ]),
              ),
              if (o.str('notes').isNotEmpty) ...[
                const SectionTitle('Notes'),
                Card(child: Padding(padding: const EdgeInsets.all(16), child: Text(o.str('notes')))),
              ],
              if (o.list('invoices').isNotEmpty) ...[
                const SectionTitle('Invoices'),
                Card(
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    for (final i in o.list('invoices'))
                      ListTile(
                        leading: const Icon(Icons.receipt_long_outlined),
                        title: Text(i.str('number')),
                        subtitle: Text(f.date(i.strOrNull('date'))),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(f.rupees(i.numv('total'), paise: true), style: const TextStyle(fontWeight: FontWeight.w600)),
                            StatusPill(i.str('status')),
                          ],
                        ),
                      ),
                  ]),
                ),
              ],
              if (o.str('status') == 'DRAFT') ...[
                const SizedBox(height: 24),
                FilledButton.icon(
                  onPressed: _busy ? null : () => _confirm(o),
                  icon: const Icon(Icons.check),
                  label: Text(_busy ? 'Confirming…' : 'Confirm order'),
                ),
              ],
            ]),
          );
        },
      ),
    );
  }
}
