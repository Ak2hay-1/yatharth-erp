import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/files.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';

class PaymentsList extends StatelessWidget {
  const PaymentsList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Payments',
      resource: 'payments',
      filters: const [ListFilter('All'), ListFilter('Received', filter: 'IN'), ListFilter('Paid out', filter: 'OUT')],
      searchHint: 'Payment number, party or reference',
      empty: 'No payments match',
      newLabel: 'Record payment',
      openNew: !canEdit(context, 'money') ? null : (context) => openForm(context, const PaymentForm()),
      openDetail: (r) => PaymentDetail(id: r.str('id')),
      tile: (context, p) => RowTile(
        leading: Icon(p.str('direction') == 'IN' ? Icons.south_west : Icons.north_east,
            color: p.str('direction') == 'IN' ? Brand.ok : Brand.danger),
        title: p.obj('party').str('name'),
        subtitle: '${p.str('number')} · ${f.titleCase(p.str('mode'))} · ${f.date(p.strOrNull('date'))}',
        trailing: f.rupees(p.numv('amount')),
      ),
    );
  }
}

class PaymentDetail extends StatelessWidget {
  const PaymentDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Payment',
      resource: 'payments',
      id: id,
      builder: (context, p, reload) => [
        HeaderCard(title: p.str('number'), lines: [
          '${p.str('direction') == 'IN' ? 'Received from' : 'Paid to'} ${p.obj('party').str('name')}',
          '${f.titleCase(p.str('mode'))} · ${f.date(p.strOrNull('date'))}',
        ]),
        InfoCard(rows: [
          ('Amount', f.rupees(p.numv('amount'), paise: true)),
          ('Reference', p.str('reference')),
          ('Notes', p.str('notes')),
        ]),
        ListCard(title: 'Allocated to', empty: 'Not allocated (on account)', children: [
          for (final a in p.list('allocations'))
            ListTile(
              dense: true,
              title: Text(a.obj('invoice').str('number').isNotEmpty ? a.obj('invoice').str('number') : a.obj('supplierBill').str('number')),
              trailing: Text(f.rupees(a.numv('amount'), paise: true)),
            ),
        ]),
        ActionButtons([
          if (canDelete(context))
            secondaryButton('Void payment', Icons.block, () async {
            final res = await runErpAction(context, 'voidPayment',
                id: id,
                confirmTitle: 'Void ${p.str('number')}?',
                confirmText: 'The payment is deleted and the amounts go back as due on the invoices or bills. $kDeleteNote',
                danger: true,
                done: 'Payment voided');
            if (res != null && context.mounted) Navigator.of(context).pop();
          }, danger: true),
        ]),
      ],
    );
  }
}

/// Record a receipt (IN) from a customer or a payment (OUT) to a supplier, allocated to open documents.
class PaymentForm extends StatefulWidget {
  const PaymentForm({super.key, this.direction = 'IN', this.party});
  final String direction;
  final Json? party;

  @override
  State<PaymentForm> createState() => _PaymentFormState();
}

class _PaymentFormState extends State<PaymentForm> {
  late String _direction = widget.direction;
  Json? _party;
  String _mode = 'UPI';
  DateTime _date = DateTime.now();
  final _amount = TextEditingController();
  final _reference = TextEditingController();
  final _notes = TextEditingController();
  List<Json> _docs = [];
  final _alloc = <String, TextEditingController>{};
  bool _loadingDocs = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    if (widget.party != null) {
      _party = widget.party;
      WidgetsBinding.instance.addPostFrameCallback((_) => _loadDocs());
    }
  }

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    _notes.dispose();
    for (final c in _alloc.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadDocs() async {
    final p = _party;
    if (p == null) return;
    setState(() => _loadingDocs = true);
    try {
      final data = await SessionScope.api(context).get('/r/openDocs', query: {'filter': p.str('id'), 'status': _direction});
      for (final c in _alloc.values) {
        c.dispose();
      }
      _alloc.clear();
      _docs = data.list('rows');
      for (final d in _docs) {
        _alloc[d.str('id')] = TextEditingController();
      }
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _loadingDocs = false);
    }
  }

  void _autoAllocate() {
    var left = double.tryParse(_amount.text) ?? 0;
    for (final d in _docs) {
      final take = left <= 0 ? 0.0 : (d.numv('due') < left ? d.numv('due') : left);
      _alloc[d.str('id')]!.text = take > 0 ? take.toStringAsFixed(2) : '';
      left -= take;
    }
    setState(() {});
  }

  Future<void> _save() async {
    final amount = double.tryParse(_amount.text) ?? 0;
    if (_party == null) return showMessage(context, 'Choose the ${_direction == 'IN' ? 'customer' : 'supplier'}');
    if (amount <= 0) return showMessage(context, 'Enter the amount');
    setState(() => _busy = true);
    try {
      await SessionScope.api(context).post('/actions/recordPayment', {
        'fields': {
          'direction': _direction,
          'partyId': _party!.str('id'),
          'amount': amount,
          'date': f.inputDate(DateTime.utc(_date.year, _date.month, _date.day, 6)),
          'mode': _mode,
          'reference': _reference.text.trim(),
          'notes': _notes.text.trim(),
          'allocations': [
            for (final d in _docs)
              if ((double.tryParse(_alloc[d.str('id')]!.text) ?? 0) > 0)
                {'id': d.str('id'), 'amount': double.parse(_alloc[d.str('id')]!.text)},
          ],
        },
      });
      if (!mounted) return;
      showMessage(context, 'Payment recorded');
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final allocated = _alloc.values.fold<double>(0, (s, c) => s + (double.tryParse(c.text) ?? 0));
    return Scaffold(
      appBar: AppBar(title: const Text('Record payment')),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : 'Save payment')),
        ),
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        SegmentedButton<String>(
          segments: const [ButtonSegment(value: 'IN', label: Text('Received')), ButtonSegment(value: 'OUT', label: Text('Paid out'))],
          selected: {_direction},
          onSelectionChanged: widget.party != null
              ? null
              : (s) => setState(() {
                    _direction = s.first;
                    _party = null;
                    _docs = [];
                  }),
        ),
        const SizedBox(height: 14),
        Card(
          child: ListTile(
            title: Text(_direction == 'IN' ? 'Customer *' : 'Supplier *', style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
            subtitle: Text(_party?.str('name') ?? 'Choose',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Brand.graphite)),
            trailing: const Icon(Icons.chevron_right),
            onTap: widget.party != null
                ? null
                : () async {
                    final row = await Navigator.of(context).push<Json>(MaterialPageRoute(
                      builder: (_) => RecordPicker(
                        title: _direction == 'IN' ? 'Customer' : 'Supplier',
                        path: '/r/parties',
                        filter: _direction == 'IN' ? 'CUSTOMER' : 'SUPPLIER',
                      ),
                    ));
                    if (row == null) return;
                    setState(() => _party = row);
                    await _loadDocs();
                  },
          ),
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Amount ₹ *'),
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          initialValue: _mode,
          decoration: const InputDecoration(labelText: 'Mode'),
          items: [for (final m in paymentModes) DropdownMenuItem(value: m.$1, child: Text(m.$2))],
          onChanged: (v) => setState(() => _mode = v ?? 'UPI'),
        ),
        const SizedBox(height: 14),
        InkWell(
          onTap: () async {
            final d = await showDatePicker(context: context, initialDate: _date, firstDate: DateTime(2020), lastDate: DateTime(2040));
            if (d != null) setState(() => _date = d);
          },
          child: InputDecorator(
            decoration: const InputDecoration(labelText: 'Date', suffixIcon: Icon(Icons.event)),
            child: Text(f.date(DateTime.utc(_date.year, _date.month, _date.day).toIso8601String())),
          ),
        ),
        const SizedBox(height: 14),
        TextField(controller: _reference, decoration: const InputDecoration(labelText: 'Reference (UTR, cheque no.)')),
        const SizedBox(height: 14),
        TextField(controller: _notes, maxLines: 2, decoration: const InputDecoration(labelText: 'Notes')),
        if (_party != null)
          SectionTitle(_direction == 'IN' ? 'Allocate to invoices' : 'Allocate to bills',
              trailing: _docs.isEmpty ? null : TextButton(onPressed: _autoAllocate, child: const Text('Oldest first'))),
        if (_loadingDocs) const Center(child: Padding(padding: EdgeInsets.all(16), child: CircularProgressIndicator())),
        if (_party != null && !_loadingDocs && _docs.isEmpty)
          const Card(child: EmptyView('Nothing due. The payment is kept on account.')),
        for (final d in _docs)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(d.str('number'), style: const TextStyle(fontWeight: FontWeight.w600)),
                      Text('${f.date(d.strOrNull('date'))} · due ${f.rupees(d.numv('due'), paise: true)}',
                          style: const TextStyle(color: Brand.graphiteSoft, fontSize: 13)),
                    ]),
                  ),
                  SizedBox(
                    width: 110,
                    child: TextField(
                      controller: _alloc[d.str('id')],
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: '₹', isDense: true),
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                ]),
              ),
            ),
          ),
        if (_docs.isNotEmpty)
          Align(
            alignment: Alignment.centerRight,
            child: Text('Allocated ${f.rupees(allocated, paise: true)}', style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
      ]),
    );
  }
}

/// This month's figures, mentor KPIs, overdue invoices and CSV exports.
class ReportsScreen extends StatelessWidget {
  const ReportsScreen({super.key});

  static const _exports = [
    ('kpis', 'KPIs this month'),
    ('sales', 'Sales'),
    ('purchases', 'Purchases'),
    ('production', 'Production'),
    ('waste', 'Waste'),
    ('expiry', 'Expiring stock'),
    ('expired', 'Expired stock'),
    ('payments', 'Payments'),
    ('discontinue', 'Discontinue list'),
  ];

  String _pct(Object? v) => v is num ? '${v.toStringAsFixed(1)}%' : '—';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Reports')),
      body: Loader<Json>(
        load: () => SessionScope.api(context).get('/reports'),
        builder: (context, d, reload) {
          final o = d.obj('overview');
          final k = d.obj('kpis');
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 32), children: [
              InfoCard(title: '${o.str('monthLabel')} at a glance', rows: [
                ('Sales this month', f.rupees(o.obj('revenue').numv('value'))),
                ('Sales today', f.rupees(o.obj('sales').numv('today'))),
                ('Orders', '${o.obj('orders').intv('value')}'),
                ('Customers', '${o.obj('customers').intv('value')} (${o.obj('customers').intv('newThisMonth')} new)'),
                ('Manufacturing', f.rupees(o.obj('split').numv('manufacturing'))),
                ('Distribution', f.rupees(o.obj('split').numv('distribution'))),
              ]),
              InfoCard(title: 'KPIs (${k.str('monthKey')})', rows: [
                ('Contribution', '${f.rupees(k.numv('contribution'))} · ${_pct(k['contributionPct'])}'),
                ('Yield', _pct(k['yieldPct'])),
                ('Rejection', _pct(k['rejectionPct'])),
                ('Wastage', _pct(k['wastagePct'])),
                ('On-time delivery', _pct(k['onTimePct'])),
                ('Complaints', _pct(k['complaintPct'])),
                ('Repeat customers', _pct(k['repeatPct'])),
                ('New leads', '${k.intv('newLeads')}'),
                ('Samples out', '${k.intv('samplesOut')} · ${_pct(k['sampleConversionPct'])} converted'),
                ('Receivables', f.rupees(k.numv('receivables'))),
              ]),
              ListCard(title: 'Overdue invoices', empty: 'Nothing overdue', children: [
                for (final i in k.list('overdue'))
                  ListTile(
                    dense: true,
                    title: Text(i.str('customer')),
                    subtitle: Text('${i.str('number')} · due since ${f.date(i.strOrNull('dueDate'))}'),
                    trailing: Text(f.rupees(i.numv('due')), style: const TextStyle(color: Brand.danger, fontWeight: FontWeight.w700)),
                  ),
              ]),
              ListCard(title: 'Top contribution', children: [
                for (final s in k.list('topContribution'))
                  ListTile(dense: true, title: Text(s.str('name')), trailing: Text(f.rupees(s.numv('contribution')))),
              ]),
              ListCard(title: 'Discontinue list', children: [
                for (final s in k.list('discontinue'))
                  ListTile(dense: true, title: Text(s.str('name')), subtitle: Text('Fails on ${(s['reasons'] as List?)?.join(', ') ?? ''}')),
              ]),
              ListCard(title: 'No reorder lately', children: [
                for (final p in k.list('noReorder')) ListTile(dense: true, title: Text(p.str('name'))),
              ]),
              ListCard(title: 'Download as CSV', children: [
                for (final e in _exports)
                  ListTile(
                    leading: const Icon(Icons.download_outlined),
                    title: Text(e.$2),
                    onTap: () => downloadAndShare(context, 'report', e.$1),
                  ),
              ]),
            ]),
          );
        },
      ),
    );
  }
}
