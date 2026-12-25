import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/form.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';
import 'money.dart';

const _filters = [
  ListFilter('All'),
  ListFilter('Draft', status: 'DRAFT'),
  ListFilter('Confirmed', status: 'CONFIRMED'),
  ListFilter('Completed', status: 'COMPLETED'),
  ListFilter('Cancelled', status: 'CANCELLED'),
];

class PurchaseOrdersList extends StatelessWidget {
  const PurchaseOrdersList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Purchase orders',
      resource: 'purchaseOrders',
      filters: _filters,
      searchHint: 'PO number or supplier',
      empty: 'No purchase orders match',
      newLabel: 'New PO',
      openNew: !canEdit(context, 'purchase') ? null : (context) async {
        final res = await openForm(context, const PurchaseOrderForm());
        if (res is Json && context.mounted) await push(context, PurchaseOrderDetail(id: res.str('id')));
        return res;
      },
      openDetail: (r) => PurchaseOrderDetail(id: r.str('id')),
      tile: (context, p) => RowTile(
        title: p.obj('supplier').str('name'),
        subtitle: '${p.str('number')} · ${f.date(p.strOrNull('date'))}',
        trailing: f.rupees(linesTotal(p.list('lines'))),
        status: p.str('status'),
      ),
    );
  }
}

class PurchaseOrderForm extends StatelessWidget {
  const PurchaseOrderForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'New purchase order' : 'Edit ${e.str('number')}',
      submitLabel: e == null ? 'Save draft' : 'Save changes',
      fields: [
        PickSpec('supplierId', 'Supplier',
            resource: 'parties',
            filter: 'SUPPLIER',
            required: true,
            initialId: e?.obj('supplier').str('id'),
            initialLabel: e?.obj('supplier').str('name')),
        DateSpec('date', 'Date', initial: e?.strOrNull('date'), required: true),
        LinesSpec('lines', 'Items', mode: LineMode.purchase, initial: e == null ? const [] : formLines(e.list('lines'))),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: e?.str('notes') ?? ''),
      ],
      onSubmit: (v) async {
        final api = SessionScope.api(context);
        if (e == null) return api.post('/actions/createPurchaseOrder', {'fields': v});
        await api.post('/actions/updatePurchaseOrder', {'id': e.str('id'), 'fields': v});
        return {'id': e.str('id')};
      },
    );
  }
}

/// What is still to be received on a PO: ordered minus confirmed receipts.
List<Json> remainingLines(Json po) {
  final received = <String, double>{};
  for (final r in po.list('receipts')) {
    if (r.str('status') != 'CONFIRMED') continue;
    for (final l in r.list('lines')) {
      received[l.str('itemId')] = (received[l.str('itemId')] ?? 0) + l.numv('qty');
    }
  }
  final out = <Json>[];
  for (final l in po.list('lines')) {
    final id = l.obj('item').str('id');
    final left = l.numv('qty') - (received[id] ?? 0);
    received[id] = (received[id] ?? 0) - l.numv('qty') < 0 ? 0 : (received[id] ?? 0) - l.numv('qty');
    if (left > 0.0005) out.add({'item': l.obj('item'), 'qty': left, 'rate': l.numv('rate')});
  }
  return out;
}

class PurchaseOrderDetail extends StatelessWidget {
  const PurchaseOrderDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Purchase order',
      resource: 'purchaseOrders',
      id: id,
      builder: (context, p, reload) {
        final s = p.obj('supplier');
        final status = p.str('status');
        final left = remainingLines(p);
        Future<void> act(String name, {String? title, bool danger = false, String? done}) async {
          final res = await runErpAction(context, name, id: id, confirmTitle: title, danger: danger, done: done);
          if (res != null) reload();
        }

        return [
          HeaderCard(title: p.str('number'), status: status, lines: [f.date(p.strOrNull('date'))], children: [
            const Divider(height: 24),
            Text(s.str('name'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            if (s.str('gstin').isNotEmpty) Text('GSTIN ${s.str('gstin')}'),
            contactButtons(s.str('phone')),
          ]),
          ListCard(title: 'Items', children: [
            for (final l in p.list('lines')) lineTile(l),
            const Divider(height: 1),
            ListTile(
              title: const Text('Total before GST', style: TextStyle(fontWeight: FontWeight.w700)),
              trailing: Text(f.rupees(linesTotal(p.list('lines')), paise: true), style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
          ]),
          ListCard(title: 'Goods receipts', children: [
            for (final r in p.list('receipts'))
              ListTile(
                title: Text(r.str('number')),
                subtitle: Text(f.date(r.strOrNull('date'))),
                trailing: StatusPill(r.str('status')),
                onTap: () async {
                  await push(context, GrnDetail(id: r.str('id')));
                  reload();
                },
              ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', p.str('notes'))]),
          ActionButtons([
            if (canEdit(context, 'purchase') && status == 'DRAFT')
              primaryButton('Confirm PO', Icons.check, () => act('confirmPurchaseOrder', title: 'Confirm ${p.str('number')}?', done: 'PO confirmed')),
            if (canEdit(context, 'purchase') && status == 'CONFIRMED' && left.isNotEmpty)
              primaryButton('Receive goods', Icons.move_to_inbox_outlined, () async {
                final res = await openForm(context, GrnForm(po: p, lines: left));
                if (res is Json && context.mounted) await push(context, GrnDetail(id: res.str('id')));
                reload();
              }),
            if (canEdit(context, 'purchase') && status == 'DRAFT')
              secondaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, PurchaseOrderForm(existing: p));
                if (res != null) reload();
              }),
            if (canCancel(context) && (status == 'DRAFT' || status == 'CONFIRMED'))
              secondaryButton('Cancel PO', Icons.block,
                  () => act('cancelPurchaseOrder', title: 'Cancel ${p.str('number')}?', danger: true, done: 'PO cancelled'), danger: true),
          ]),
        ];
      },
    );
  }
}

/// New GRN against a PO, or edit a draft GRN.
class GrnForm extends StatelessWidget {
  const GrnForm({super.key, this.po, this.lines = const [], this.existing});
  final Json? po;
  final List<Json> lines;
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'Receive goods' : 'Edit ${e.str('number')}',
      submitLabel: e == null ? 'Save draft GRN' : 'Save changes',
      intro: e == null ? 'Against ${po!.str('number')} from ${po!.obj('supplier').str('name')}. Enter the lot, mfg and expiry for each line.' : null,
      fields: [
        DateSpec('date', 'Received on', initial: e?.strOrNull('date'), required: true),
        LinesSpec('lines', 'Items received',
            mode: LineMode.receipt,
            initial: e == null
                ? lines
                : [
                    for (final l in e.list('lines'))
                      {
                        'item': l.obj('item'),
                        'qty': l.numv('qty'),
                        'rate': l.numv('rate'),
                        'lotNo': l.str('lotNo'),
                        'mfgDate': l.strOrNull('mfgDate')?.substring(0, 10),
                        'expiryDate': l.strOrNull('expiryDate')?.substring(0, 10),
                      },
                  ]),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: e?.str('notes') ?? ''),
      ],
      onSubmit: (v) async {
        final api = SessionScope.api(context);
        if (e == null) return api.post('/actions/createGoodsReceipt', {'fields': {...v, 'poId': po!.str('id')}});
        await api.post('/actions/updateGoodsReceipt', {'id': e.str('id'), 'fields': v});
        return {'id': e.str('id')};
      },
    );
  }
}

class GrnList extends StatelessWidget {
  const GrnList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Goods receipts',
      resource: 'grns',
      filters: const [ListFilter('All'), ListFilter('Draft', status: 'DRAFT'), ListFilter('Confirmed', status: 'CONFIRMED'), ListFilter('Cancelled', status: 'CANCELLED')],
      searchHint: 'GRN number or supplier',
      empty: 'No goods receipts match',
      newLabel: 'Receive goods',
      openNew: !canEdit(context, 'purchase') ? null : (context) async {
        final po = await Navigator.of(context).push<Json>(MaterialPageRoute(
          builder: (_) => RecordPicker(
            title: 'Choose a confirmed PO',
            path: '/r/purchaseOrders',
            status: 'CONFIRMED',
            titleOf: (r) => '${r.str('number')} · ${r.obj('supplier').str('name')}',
            subtitleOf: (r) => f.date(r.strOrNull('date')),
          ),
        ));
        if (po == null || !context.mounted) return null;
        final full = (await SessionScope.api(context).get('/r/purchaseOrders/${po.str('id')}')).obj('row');
        if (!context.mounted) return null;
        final res = await openForm(context, GrnForm(po: full, lines: remainingLines(full)));
        if (res is Json && context.mounted) await push(context, GrnDetail(id: res.str('id')));
        return res;
      },
      openDetail: (r) => GrnDetail(id: r.str('id')),
      tile: (context, g) => RowTile(
        title: g.obj('po').obj('supplier').str('name'),
        subtitle: '${g.str('number')} · PO ${g.obj('po').str('number')} · ${f.date(g.strOrNull('date'))}',
        status: g.str('status'),
      ),
    );
  }
}

class GrnDetail extends StatelessWidget {
  const GrnDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Goods receipt',
      resource: 'grns',
      id: id,
      builder: (context, g, reload) {
        final status = g.str('status');
        final liveBill = g.list('bills').any((b) => b.str('status') != 'CANCELLED');
        Future<void> act(String name, {String? title, String? text, bool danger = false, String? done}) async {
          final res = await runErpAction(context, name, id: id, confirmTitle: title, confirmText: text, danger: danger, done: done);
          if (res != null) reload();
        }

        return [
          HeaderCard(title: g.str('number'), status: status, lines: [
            g.obj('po').obj('supplier').str('name'),
            'PO ${g.obj('po').str('number')} · received ${f.date(g.strOrNull('date'))}',
          ]),
          ListCard(title: 'Items', children: [
            for (final l in g.list('lines'))
              lineTile(l, extra: 'lot ${l.str('lotNo')} · exp ${f.date(l.strOrNull('expiryDate'))}'),
          ]),
          ListCard(title: 'Supplier bills', children: [
            for (final b in g.list('bills'))
              ListTile(
                title: Text(b.str('number')),
                trailing: Text(f.rupees(b.numv('total'), paise: true)),
                onTap: () => push(context, SupplierBillDetail(id: b.str('id'))),
              ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', g.str('notes'))]),
          ActionButtons([
            if (canEdit(context, 'purchase') && status == 'DRAFT')
              primaryButton('Confirm GRN', Icons.check, () => act('confirmGoodsReceipt',
                  title: 'Confirm ${g.str('number')}?', text: 'This puts the stock in, lot by lot.', done: 'GRN confirmed')),
            if (status == 'CONFIRMED' && !liveBill && canEdit(context, 'money'))
              primaryButton('Make supplier bill', Icons.receipt_outlined, () async {
                final res = await openForm(context, _BillForm(grn: g));
                if (res is Json && context.mounted) await push(context, SupplierBillDetail(id: res.str('id')));
                reload();
              }),
            if (canEdit(context, 'purchase') && status == 'DRAFT')
              secondaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, GrnForm(existing: g));
                if (res != null) reload();
              }),
            if (canCancel(context) && (status == 'DRAFT' || status == 'CONFIRMED'))
              secondaryButton('Cancel GRN', Icons.block, () => act('cancelGoodsReceipt',
                  title: 'Cancel ${g.str('number')}?',
                  text: status == 'CONFIRMED' ? 'The received stock is taken back out.' : null,
                  danger: true,
                  done: 'GRN cancelled'), danger: true),
          ]),
        ];
      },
    );
  }
}

class _BillForm extends StatelessWidget {
  const _BillForm({required this.grn});
  final Json grn;

  @override
  Widget build(BuildContext context) {
    return ErpForm(
      title: 'Supplier bill',
      submitLabel: 'Make bill',
      intro: 'A GST purchase bill from ${grn.str('number')}, using the received quantities and rates.',
      fields: const [
        DateSpec('date', 'Bill date', required: true),
        TextSpec('notes', 'Notes (supplier bill number, etc.)', kind: TextKind.multiline),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/createSupplierBill', {'fields': {...v, 'grnId': grn.str('id')}}),
    );
  }
}

class SupplierBillsList extends StatelessWidget {
  const SupplierBillsList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Supplier bills',
      resource: 'supplierBills',
      filters: const [ListFilter('All'), ListFilter('Confirmed', status: 'CONFIRMED'), ListFilter('Cancelled', status: 'CANCELLED')],
      searchHint: 'Bill number or supplier',
      empty: 'No supplier bills match',
      openDetail: (r) => SupplierBillDetail(id: r.str('id')),
      tile: (context, b) {
        final due = b.numv('total') - b.numv('paid');
        return RowTile(
          title: b.obj('supplier').str('name'),
          subtitle: [b.str('number'), f.date(b.strOrNull('date')), if (b.str('status') == 'CONFIRMED' && due > 0.009) 'due ${f.rupees(due)}']
              .join(' · '),
          trailing: f.rupees(b.numv('total')),
          status: b.str('status'),
        );
      },
    );
  }
}

class SupplierBillDetail extends StatelessWidget {
  const SupplierBillDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Supplier bill',
      resource: 'supplierBills',
      id: id,
      builder: (context, b, reload) {
        final interstate = b.boolv('isInterstate');
        final due = b.numv('total') - b.numv('paid');
        return [
          HeaderCard(title: b.str('number'), status: b.str('status'), lines: [
            b.obj('supplier').str('name'),
            [f.date(b.strOrNull('date')), if (b.obj('grn').str('number').isNotEmpty) 'GRN ${b.obj('grn').str('number')}'].join(' · '),
          ]),
          ListCard(title: 'Items', children: [
            for (final l in b.list('lines')) lineTile(l, extra: 'GST ${f.qty(l.numv('gstRate'))}%'),
          ]),
          InfoCard(title: 'Totals', rows: [
            ('Taxable', f.rupees(b.numv('taxable'), paise: true)),
            if (interstate) ('IGST', f.rupees(b.numv('igst'), paise: true)),
            if (!interstate) ('CGST', f.rupees(b.numv('cgst'), paise: true)),
            if (!interstate) ('SGST', f.rupees(b.numv('sgst'), paise: true)),
            ('Total', f.rupees(b.numv('total'), paise: true)),
            ('Paid', f.rupees(b.numv('paid'), paise: true)),
            ('Due', f.rupees(due < 0 ? 0 : due, paise: true)),
          ]),
          ListCard(title: 'Payments', children: [
            for (final a in b.list('allocations'))
              ListTile(
                dense: true,
                title: Text(a.obj('payment').str('number')),
                subtitle: Text(f.date(a.obj('payment').strOrNull('date'))),
                trailing: Text(f.rupees(a.numv('amount'), paise: true)),
              ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', b.str('notes'))]),
          ActionButtons([
            if (canEdit(context, 'money') && b.str('status') == 'CONFIRMED' && due > 0.009)
              primaryButton('Record payment', Icons.payments_outlined, () async {
                final res = await openForm(context, PaymentForm(direction: 'OUT', party: b.obj('supplier')));
                if (res != null) reload();
              }),
            if (canCancel(context) && isFinance(context) && b.str('status') == 'CONFIRMED')
              secondaryButton('Cancel bill', Icons.block, () async {
                final res = await runErpAction(context, 'cancelSupplierBill',
                    id: id, confirmTitle: 'Cancel ${b.str('number')}?', danger: true, done: 'Bill cancelled');
                if (res != null) reload();
              }, danger: true),
          ]),
        ];
      },
    );
  }
}
