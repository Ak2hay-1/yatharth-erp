import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';

const _orderFilters = [
  ListFilter('All'),
  ListFilter('Draft', status: 'DRAFT'),
  ListFilter('Confirmed', status: 'CONFIRMED'),
  ListFilter('Completed', status: 'COMPLETED'),
  ListFilter('Cancelled', status: 'CANCELLED'),
];

/// Sales orders (B2B commercial, sample and trial), or only samples and trials.
class SalesOrdersList extends StatelessWidget {
  const SalesOrdersList({super.key, this.samples = false});
  final bool samples;

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: samples ? 'Samples & trials' : 'Sales orders',
      resource: 'salesOrders',
      baseFilter: samples ? 'samples' : '',
      filters: _orderFilters,
      searchHint: 'Order number or customer',
      empty: 'No sales orders match',
      newLabel: samples ? 'New sample' : 'New order',
      openNew: !canEdit(context, 'sales') ? null : (context) async {
        final res = await openForm(context, SalesOrderForm(kind: samples ? 'SAMPLE' : 'COMMERCIAL'));
        if (res is Json && context.mounted) await push(context, SalesOrderDetail(id: res.str('id')));
        return res;
      },
      openDetail: (row) => SalesOrderDetail(id: row.str('id')),
      tile: (context, o) => RowTile(
        title: o.obj('customer').str('name'),
        subtitle: '${o.str('number')} · ${f.titleCase(o.str('kind'))} · ${f.date(o.strOrNull('date'))}',
        trailing: f.rupees(linesTotal(o.list('lines'))),
        status: o.str('status'),
      ),
    );
  }
}

class SalesOrderForm extends StatelessWidget {
  const SalesOrderForm({super.key, this.existing, this.kind = 'COMMERCIAL'});
  final Json? existing;
  final String kind;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'New sales order' : 'Edit ${e.str('number')}',
      submitLabel: e == null ? 'Save draft' : 'Save changes',
      fields: [
        PickSpec('customerId', 'Customer',
            resource: 'parties',
            filter: 'CUSTOMER',
            required: true,
            initialId: e?.obj('customer').str('id'),
            initialLabel: e?.obj('customer').str('name')),
        SelectSpec('kind', 'Order kind',
            options: const [('COMMERCIAL', 'Commercial'), ('SAMPLE', 'Sample'), ('TRIAL', 'Trial')], initial: e?.str('kind') ?? kind),
        SelectSpec('channel', 'Channel', options: channels, initial: e?.str('channel') ?? 'B2B'),
        DateSpec('date', 'Date', initial: e?.strOrNull('date'), required: true),
        DateSpec('promisedDate', 'Promised delivery', initial: e?.strOrNull('promisedDate'), allowEmpty: e != null),
        LinesSpec('lines', 'Items', mode: LineMode.sale, initial: e == null ? const [] : formLines(e.list('lines'))),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: e?.str('notes') ?? ''),
      ],
      onSubmit: (v) async {
        final api = SessionScope.api(context);
        final res = e == null
            ? await api.post('/actions/createSalesOrder', {'fields': v})
            : await api.post('/actions/updateSalesOrder', {'id': e.str('id'), 'fields': v});
        return e == null ? res : {'id': e.str('id')};
      },
    );
  }
}

class SalesOrderDetail extends StatelessWidget {
  const SalesOrderDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Sales order',
      resource: 'salesOrders',
      id: id,
      builder: (context, o, reload) {
        final c = o.obj('customer');
        final status = o.str('status');
        final lines = o.list('lines');
        final sampleOrTrial = o.str('kind') != 'COMMERCIAL';
        final edit = canEdit(context, 'sales');
        Future<void> act(String name, {String? title, String? text, bool danger = false, String? done}) async {
          final res = await runErpAction(context, name,
              id: id, confirmTitle: title, confirmText: text, danger: danger, done: done);
          if (res == null || !context.mounted) return;
          final to = res.strOrNull('redirectTo') ?? '';
          if (to.startsWith('/sales/invoices/')) {
            await push(context, InvoiceDetail(id: res.str('id')));
          } else if (to.startsWith('/sales/orders/') && res.str('id') != id) {
            await push(context, SalesOrderDetail(id: res.str('id')));
          }
          reload();
        }

        return [
          HeaderCard(
            title: o.str('number'),
            status: status,
            lines: [
              '${f.titleCase(o.str('kind'))} · ${o.str('channel')} · ${f.date(o.strOrNull('date'))}',
              if (o.strOrNull('promisedDate') != null) 'Delivery promised ${f.date(o.strOrNull('promisedDate'))}',
            ],
            children: [
              const Divider(height: 24),
              Text(c.str('name'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              if (c.str('city').isNotEmpty) Text(c.str('city')),
              if (c.str('gstin').isNotEmpty) Text('GSTIN ${c.str('gstin')}'),
              contactButtons(c.str('phone')),
            ],
          ),
          ListCard(title: 'Items', children: [
            for (final l in lines) lineTile(l),
            const Divider(height: 1),
            ListTile(
              title: const Text('Total before GST', style: TextStyle(fontWeight: FontWeight.w700)),
              trailing: Text(f.rupees(linesTotal(lines), paise: true), style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', o.str('notes'))]),
          if (sampleOrTrial)
            InfoCard(title: 'Trial feedback', rows: [
              ('Use case', o.str('feedbackUseCase')),
              ('Taste', o.str('feedbackTaste')),
              ('Size', o.str('feedbackSize')),
              ('Coating', o.str('feedbackCoating')),
              ('Kitchen waste', o.str('feedbackKitchenWaste')),
              ('Notes', o.str('feedbackNotes')),
              ('Recorded', o.strOrNull('feedbackAt') == null ? '' : f.date(o.strOrNull('feedbackAt'))),
            ]),
          ListCard(title: 'Invoices', children: [
            for (final i in o.list('invoices'))
              ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text(i.str('number')),
                subtitle: Text(f.date(i.strOrNull('date'))),
                trailing: Text(f.rupees(i.numv('total'), paise: true)),
                onTap: () async {
                  await push(context, InvoiceDetail(id: i.str('id')));
                  reload();
                },
              ),
          ]),
          ActionButtons([
            if (edit && status == 'DRAFT')
              primaryButton('Confirm order', Icons.check, () => act('confirmSalesOrder',
                  title: 'Confirm ${o.str('number')}?',
                  text: 'The ERP checks stock (earliest expiry first) and, for commercial orders, the credit limit.',
                  done: 'Order confirmed')),
            if (edit && status == 'CONFIRMED' && o.list('invoices').where((i) => i.str('status') != 'CANCELLED').isEmpty)
              primaryButton('Make invoice', Icons.receipt_long, () => act('createInvoiceFromOrder',
                  title: 'Make an invoice for ${o.str('number')}?', text: 'A draft invoice is created from this order.')),
            if (edit && status == 'DRAFT')
              secondaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, SalesOrderForm(existing: o));
                if (res != null) reload();
              }),
            if (edit && sampleOrTrial)
              secondaryButton('Trial feedback', Icons.rate_review_outlined, () async {
                final res = await openForm(context, _FeedbackForm(order: o));
                if (res != null) reload();
              }),
            if (edit && o.str('kind') == 'COMMERCIAL')
              secondaryButton('Repeat order', Icons.replay, () => act('repeatLastOrder',
                  title: 'Repeat the last order for ${c.str('name')}?', text: 'A new draft order is made from their last commercial order.')),
            if (canCancel(context) && (status == 'DRAFT' || status == 'CONFIRMED'))
              secondaryButton('Cancel order', Icons.block, () => act('cancelSalesOrder',
                  title: 'Cancel ${o.str('number')}?', danger: true, done: 'Order cancelled'), danger: true),
          ]),
        ];
      },
    );
  }
}

class _FeedbackForm extends StatelessWidget {
  const _FeedbackForm({required this.order});
  final Json order;

  @override
  Widget build(BuildContext context) {
    final o = order;
    return ErpForm(
      title: 'Trial feedback',
      fields: [
        TextSpec('feedbackUseCase', 'Use case', initial: o.str('feedbackUseCase')),
        TextSpec('feedbackTaste', 'Taste', initial: o.str('feedbackTaste')),
        TextSpec('feedbackSize', 'Size', initial: o.str('feedbackSize')),
        TextSpec('feedbackCoating', 'Coating', initial: o.str('feedbackCoating')),
        TextSpec('feedbackKitchenWaste', 'Kitchen waste', initial: o.str('feedbackKitchenWaste')),
        TextSpec('feedbackNotes', 'Notes', kind: TextKind.multiline, initial: o.str('feedbackNotes')),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/saveTrialFeedback', {'id': o.str('id'), 'fields': v}),
    );
  }
}

/// Counter sale (B2C): confirmed GST invoice in one step.
class CounterSaleForm extends StatelessWidget {
  const CounterSaleForm({super.key});

  @override
  Widget build(BuildContext context) {
    return ErpForm(
      title: 'Counter sale',
      submitLabel: 'Make invoice',
      intro: 'Makes a confirmed GST invoice straight away and takes the stock out (earliest expiry first).',
      fields: const [
        PickSpec('customerId', 'Customer', resource: 'parties', filter: 'CUSTOMER', required: true),
        DateSpec('date', 'Date', required: true),
        LinesSpec('lines', 'Items', mode: LineMode.sale),
        TextSpec('notes', 'Notes', kind: TextKind.multiline),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/createCounterSale', {'fields': v}),
    );
  }
}

class InvoicesList extends StatelessWidget {
  const InvoicesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Invoices',
      resource: 'invoices',
      searchHint: 'Invoice number or customer',
      filters: const [
        ListFilter('All'),
        ListFilter('Draft', status: 'DRAFT'),
        ListFilter('Confirmed', status: 'CONFIRMED'),
        ListFilter('Cancelled', status: 'CANCELLED'),
      ],
      empty: 'No invoices match',
      newLabel: 'Counter sale',
      openNew: !canEdit(context, 'sales') ? null : (context) async {
        final res = await openForm(context, const CounterSaleForm());
        if (res is Json && context.mounted) await push(context, InvoiceDetail(id: res.str('id')));
        return res;
      },
      openDetail: (row) => InvoiceDetail(id: row.str('id')),
      tile: (context, i) {
        final due = i.numv('total') - i.numv('paid');
        return RowTile(
          title: i.obj('customer').str('name'),
          subtitle: [
            i.str('number'),
            f.date(i.strOrNull('date')),
            if (i.str('status') == 'CONFIRMED' && due > 0.009) 'due ${f.rupees(due)}',
          ].join(' · '),
          trailing: f.rupees(i.numv('total')),
          status: i.str('status'),
        );
      },
    );
  }
}

class InvoiceDetail extends StatelessWidget {
  const InvoiceDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Invoice',
      resource: 'invoices',
      id: id,
      builder: (context, i, reload) {
        final c = i.obj('customer');
        final status = i.str('status');
        final due = i.numv('total') - i.numv('paid');
        final interstate = i.boolv('isInterstate');
        Future<void> act(String name, {String? title, String? text, bool danger = false, String? done}) async {
          final res = await runErpAction(context, name, id: id, confirmTitle: title, confirmText: text, danger: danger, done: done);
          if (res == null || !context.mounted) return;
          if ((res.strOrNull('redirectTo') ?? '').startsWith('/sales/orders/')) {
            await push(context, SalesOrderDetail(id: res.str('id')));
          }
          reload();
        }

        return [
          HeaderCard(
            title: i.str('number'),
            status: status,
            lines: [
              '${f.titleCase(i.str('kind'))} · ${i.str('channel')} · ${f.date(i.strOrNull('date'))}',
              if (i.obj('salesOrder').str('number').isNotEmpty) 'From order ${i.obj('salesOrder').str('number')}',
              if (i.str('placeOfSupply').isNotEmpty) 'Place of supply ${i.str('placeOfSupply')}',
            ],
            children: [
              const Divider(height: 24),
              Text(c.str('name'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              if (c.str('gstin').isNotEmpty) Text('GSTIN ${c.str('gstin')}'),
              if (c.str('billingAddress').isNotEmpty) Text(c.str('billingAddress')),
              contactButtons(c.str('phone')),
            ],
          ),
          ListCard(title: 'Items', children: [
            for (final l in i.list('lines'))
              lineTile(l,
                  extra: [
                    'GST ${f.qty(l.numv('gstRate'))}%',
                    if (l.obj('batch').str('lotNo').isNotEmpty) 'lot ${l.obj('batch').str('lotNo')}',
                  ].join(' · ')),
          ]),
          InfoCard(title: 'Totals', rows: [
            ('Taxable', f.rupees(i.numv('taxable'), paise: true)),
            if (interstate) ('IGST', f.rupees(i.numv('igst'), paise: true)),
            if (!interstate) ('CGST', f.rupees(i.numv('cgst'), paise: true)),
            if (!interstate) ('SGST', f.rupees(i.numv('sgst'), paise: true)),
            ('Total', f.rupees(i.numv('total'), paise: true)),
            ('Paid', f.rupees(i.numv('paid'), paise: true)),
            if (status == 'CONFIRMED') ('Due', f.rupees(due < 0 ? 0 : due, paise: true)),
          ]),
          for (final ch in i.list('challans'))
            ListCard(
              title: 'Dispatch ${ch.str('number')}',
              trailing: status == 'CONFIRMED' && canEdit(context, 'sales')
                  ? TextButton(
                      onPressed: () async {
                        final res = await openForm(context, _DispatchForm(challan: ch));
                        if (res != null) reload();
                      },
                      child: const Text('Update'))
                  : null,
              children: [
                ListTile(dense: true, title: const Text('Vehicle'), trailing: Text(ch.str('vehicleNo').isEmpty ? '—' : ch.str('vehicleNo'))),
                ListTile(dense: true, title: const Text('Freezer checked'), trailing: Text(ch.boolv('freezerOk') ? 'Yes' : 'No')),
                ListTile(dense: true, title: const Text('Seal intact'), trailing: Text(ch.boolv('sealOk') ? 'Yes' : 'No')),
                ListTile(
                    dense: true,
                    title: const Text('Dispatched'),
                    trailing: Text(ch.strOrNull('dispatchedAt') == null ? '—' : f.date(ch.strOrNull('dispatchedAt')))),
              ],
            ),
          ListCard(title: 'Payments', children: [
            for (final a in i.list('allocations'))
              ListTile(
                dense: true,
                title: Text(a.obj('payment').str('number')),
                subtitle: Text('${f.date(a.obj('payment').strOrNull('date'))} · ${f.titleCase(a.obj('payment').str('mode'))}'),
                trailing: Text(f.rupees(a.numv('amount'), paise: true)),
              ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', i.str('notes'))]),
          ActionButtons([
            if (canEdit(context, 'sales') && status == 'DRAFT')
              primaryButton('Confirm invoice', Icons.check, () => act('confirmInvoice',
                  title: 'Confirm ${i.str('number')}?',
                  text: 'This takes the stock out (earliest expiry first), checks the credit limit and makes the delivery challan.',
                  done: 'Invoice confirmed')),
            if (canEdit(context, 'sales') && status == 'DRAFT')
              secondaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, _InvoiceEditForm(invoice: i));
                if (res != null) reload();
              }),
            if (canEdit(context, 'sales'))
              secondaryButton('Repeat as order', Icons.replay, () => act('repeatFromInvoice',
                title: 'Make a new order from ${i.str('number')}?', text: 'A new draft sales order is made with the same items.')),
            if (canCancel(context) && (status == 'DRAFT' || status == 'CONFIRMED'))
              secondaryButton('Cancel invoice', Icons.block, () => act('cancelInvoice',
                  title: 'Cancel ${i.str('number')}?',
                  text: status == 'CONFIRMED' ? 'The stock goes back to its lots.' : null,
                  danger: true,
                  done: 'Invoice cancelled'), danger: true),
          ]),
        ];
      },
    );
  }
}

class _InvoiceEditForm extends StatelessWidget {
  const _InvoiceEditForm({required this.invoice});
  final Json invoice;

  @override
  Widget build(BuildContext context) {
    return ErpForm(
      title: 'Edit ${invoice.str('number')}',
      fields: [
        LinesSpec('lines', 'Items', mode: LineMode.sale, initial: formLines(invoice.list('lines'))),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: invoice.str('notes')),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/updateDraftInvoice', {'id': invoice.str('id'), 'fields': v}),
    );
  }
}

class _DispatchForm extends StatelessWidget {
  const _DispatchForm({required this.challan});
  final Json challan;

  @override
  Widget build(BuildContext context) {
    final ch = challan;
    return ErpForm(
      title: 'Dispatch checklist',
      intro: 'Cold-chain checks for challan ${ch.str('number')}.',
      fields: [
        TextSpec('vehicleNo', 'Vehicle number', initial: ch.str('vehicleNo')),
        CheckSpec('freezerOk', 'Vehicle freezer checked', initial: ch.boolv('freezerOk')),
        CheckSpec('sealOk', 'Seal intact', initial: ch.boolv('sealOk')),
        DateSpec('dispatchedAt', 'Dispatched at', initial: ch.strOrNull('dispatchedAt'), withTime: true),
        TextSpec('customerFreezerNote', "Customer's freezer note", initial: ch.str('customerFreezerNote')),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: ch.str('notes')),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/saveDispatchChecklist', {'id': ch.str('id'), 'fields': v}),
    );
  }
}
