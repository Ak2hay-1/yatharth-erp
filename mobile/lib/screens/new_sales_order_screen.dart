import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';

class _Line {
  _Line(this.item) : rate = TextEditingController(text: f.qty(item.numv('sellingPrice')));
  final Json item;
  final qty = TextEditingController(text: '1');
  final TextEditingController rate;
  void dispose() {
    qty.dispose();
    rate.dispose();
  }
}

/// New draft sales order: customer, kind, delivery date, items. Pops with the new order id.
class NewSalesOrderScreen extends StatefulWidget {
  const NewSalesOrderScreen({super.key});

  @override
  State<NewSalesOrderScreen> createState() => _NewSalesOrderScreenState();
}

class _NewSalesOrderScreenState extends State<NewSalesOrderScreen> {
  Json? _customer;
  String _kind = 'COMMERCIAL';
  DateTime _promised = DateTime.now();
  final _notes = TextEditingController();
  final _lines = <_Line>[];
  bool _busy = false;

  @override
  void dispose() {
    _notes.dispose();
    for (final l in _lines) {
      l.dispose();
    }
    super.dispose();
  }

  double get _total => _lines.fold(
      0, (s, l) => s + (double.tryParse(l.qty.text) ?? 0) * (double.tryParse(l.rate.text) ?? 0));

  Future<void> _pickCustomer() async {
    final picked = await Navigator.of(context).push<Json>(MaterialPageRoute(
      builder: (_) => const _PickerScreen(title: 'Choose customer', path: '/customers', listKey: 'customers'),
    ));
    if (picked != null) setState(() => _customer = picked);
  }

  Future<void> _addItem() async {
    final picked = await Navigator.of(context).push<Json>(MaterialPageRoute(
      builder: (_) => const _PickerScreen(title: 'Add item', path: '/items', listKey: 'items'),
    ));
    if (picked != null) setState(() => _lines.add(_Line(picked)));
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _promised,
      firstDate: now.subtract(const Duration(days: 30)),
      lastDate: now.add(const Duration(days: 365)),
    );
    if (d != null) setState(() => _promised = d);
  }

  Future<void> _save() async {
    if (_customer == null) return showMessage(context, 'Choose a customer');
    if (_lines.isEmpty) return showMessage(context, 'Add at least one item');
    for (final l in _lines) {
      if ((double.tryParse(l.qty.text) ?? 0) <= 0) {
        return showMessage(context, 'Enter a quantity for ${l.item.str('name')}');
      }
    }
    setState(() => _busy = true);
    try {
      final res = await SessionScope.api(context).post('/sales/orders', {
        'customerId': _customer!.str('id'),
        'kind': _kind,
        'promisedDate': f.inputDate(DateTime.utc(_promised.year, _promised.month, _promised.day, 6)),
        'notes': _notes.text.trim(),
        'lines': [
          for (final l in _lines)
            {
              'itemId': l.item.str('id'),
              'qty': double.tryParse(l.qty.text) ?? 0,
              'rate': double.tryParse(l.rate.text) ?? 0,
            },
        ],
      });
      if (!mounted) return;
      showMessage(context, 'Draft order saved');
      Navigator.of(context).pop(res.str('id'));
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('New sales order')),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: Row(children: [
            Expanded(
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Before GST', style: TextStyle(color: Brand.graphiteSoft, fontSize: 12)),
                Text(f.rupees(_total, paise: true), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              ]),
            ),
            FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : 'Save draft')),
          ]),
        ),
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(children: [
            ListTile(
              leading: const Icon(Icons.storefront_outlined),
              title: Text(_customer?.str('name') ?? 'Choose customer',
                  style: TextStyle(fontWeight: _customer == null ? FontWeight.normal : FontWeight.w600)),
              subtitle: _customer == null
                  ? null
                  : Text([_customer!.str('city'), _customer!.str('phone')].where((s) => s.isNotEmpty).join(' · ')),
              trailing: const Icon(Icons.chevron_right),
              onTap: _pickCustomer,
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
              child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'COMMERCIAL', label: Text('Commercial')),
                  ButtonSegment(value: 'SAMPLE', label: Text('Sample')),
                  ButtonSegment(value: 'TRIAL', label: Text('Trial')),
                ],
                selected: {_kind},
                onSelectionChanged: (s) => setState(() => _kind = s.first),
              ),
            ),
            ListTile(
              leading: const Icon(Icons.local_shipping_outlined),
              title: const Text('Promised delivery'),
              trailing: Text(f.date(DateTime.utc(_promised.year, _promised.month, _promised.day).toIso8601String())),
              onTap: _pickDate,
            ),
          ]),
        ),
        SectionTitle('Items', trailing: TextButton.icon(onPressed: _addItem, icon: const Icon(Icons.add), label: const Text('Add item'))),
        if (_lines.isEmpty)
          Card(child: InkWell(onTap: _addItem, child: const EmptyView('No items yet. Tap to add one.', icon: Icons.add_shopping_cart)))
        else
          for (final l in _lines)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 8, 12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(l.item.str('name'), style: const TextStyle(fontWeight: FontWeight.w600))),
                      IconButton(
                        tooltip: 'Remove',
                        icon: const Icon(Icons.close),
                        onPressed: () => setState(() {
                          _lines.remove(l);
                          l.dispose();
                        }),
                      ),
                    ]),
                    Text('In stock ${f.qty(l.item.numv('onHand'), l.item.str('unit'))}',
                        style: const TextStyle(color: Brand.graphiteSoft, fontSize: 12)),
                    const SizedBox(height: 8),
                    Row(children: [
                      Expanded(
                        child: TextField(
                          controller: l.qty,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: InputDecoration(labelText: 'Qty (${l.item.str('unit')})', isDense: true),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: l.rate,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Rate ₹', isDense: true),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 8),
                    ]),
                  ]),
                ),
              ),
            ),
        const SectionTitle('Notes'),
        TextField(controller: _notes, maxLines: 3, decoration: const InputDecoration(hintText: 'Optional')),
      ]),
    );
  }
}

/// Searchable list of customers or items; pops with the chosen row.
class _PickerScreen extends StatefulWidget {
  const _PickerScreen({required this.title, required this.path, required this.listKey});
  final String title;
  final String path;
  final String listKey;

  @override
  State<_PickerScreen> createState() => _PickerScreenState();
}

class _PickerScreenState extends State<_PickerScreen> {
  String _q = '';
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isItems = widget.listKey == 'items';
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SearchField(
            hint: isItems ? 'Item name or SKU' : 'Name, phone, city or GSTIN',
            onChanged: (v) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 300), () => setState(() => _q = v.trim()));
            },
          ),
        ),
        Expanded(
          child: Loader<Json>(
            key: ValueKey(_q),
            load: () => SessionScope.api(context).get(widget.path, query: {'q': _q}),
            builder: (context, data, _) {
              final rows = data.list(widget.listKey);
              if (rows.isEmpty) return const EmptyView('Nothing matches');
              return ListView.separated(
                itemCount: rows.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (context, i) {
                  final r = rows[i];
                  return ListTile(
                    title: Text(r.str('name')),
                    subtitle: Text(isItems
                        ? '${r.str('sku')} · in stock ${f.qty(r.numv('onHand'), r.str('unit'))}'
                        : [r.str('city'), r.str('phone'), if (r.str('lifecycle') == 'PROSPECT') 'prospect']
                            .where((s) => s.isNotEmpty)
                            .join(' · ')),
                    trailing: isItems ? Text(f.rupees(r.numv('sellingPrice'), paise: true)) : null,
                    onTap: () => Navigator.of(context).pop(r),
                  );
                },
              );
            },
          ),
        ),
      ]),
    );
  }
}
