import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/form.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';

const _statusFilters = [
  ListFilter('All'),
  ListFilter('Draft', status: 'DRAFT'),
  ListFilter('In progress', status: 'CONFIRMED'),
  ListFilter('Completed', status: 'COMPLETED'),
  ListFilter('Cancelled', status: 'CANCELLED'),
];

class WorkOrdersList extends StatelessWidget {
  const WorkOrdersList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Work orders',
      resource: 'workOrders',
      filters: _statusFilters,
      searchHint: 'WO number or product',
      empty: 'No work orders match',
      newLabel: 'New work order',
      openNew: !canEdit(context, 'production') ? null : (context) async {
        final res = await openForm(context, const WorkOrderForm());
        if (res is Json && context.mounted) await push(context, WorkOrderDetail(id: res.str('id')));
        return res;
      },
      openDetail: (r) => WorkOrderDetail(id: r.str('id')),
      tile: (context, w) {
        final item = w.obj('recipe').obj('finishedItem');
        return RowTile(
          title: item.str('name'),
          subtitle: '${w.str('number')} · ${f.date(w.strOrNull('date'))}',
          trailing: f.qty(w.numv('plannedQty'), item.str('unit')),
          status: w.str('status'),
        );
      },
    );
  }
}

class WorkOrderForm extends StatelessWidget {
  const WorkOrderForm({super.key});

  @override
  Widget build(BuildContext context) {
    return ErpForm(
      title: 'New work order',
      fields: [
        PickSpec('recipeId', 'Recipe',
            resource: 'recipes',
            required: true,
            titleOf: (r) => r.str('name'),
            subtitleOf: (r) => '${r.obj('finishedItem').str('name')} · makes ${f.qty(r.numv('outputQty'), r.obj('finishedItem').str('unit'))}'),
        const TextSpec('plannedQty', 'Planned quantity', kind: TextKind.number, required: true),
        const DateSpec('date', 'Date', required: true),
        const TextSpec('notes', 'Notes', kind: TextKind.multiline),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/createWorkOrder', {'fields': v}),
    );
  }
}

class WorkOrderDetail extends StatelessWidget {
  const WorkOrderDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Work order',
      resource: 'workOrders',
      id: id,
      builder: (context, w, reload) {
        final recipe = w.obj('recipe');
        final item = recipe.obj('finishedItem');
        final status = w.str('status');
        final scale = recipe.numv('outputQty') > 0 ? w.numv('plannedQty') / recipe.numv('outputQty') : 0;
        Future<void> act(String name, {String? title, String? text, bool danger = false, String? done}) async {
          final res = await runErpAction(context, name, id: id, confirmTitle: title, confirmText: text, danger: danger, done: done);
          if (res != null) reload();
        }

        return [
          HeaderCard(title: w.str('number'), status: status, lines: [
            item.str('name'),
            'Planned ${f.qty(w.numv('plannedQty'), item.str('unit'))} · ${f.date(w.strOrNull('date'))}',
            'Recipe ${recipe.str('name')}',
          ]),
          ListCard(title: 'Materials for the planned quantity', children: [
            for (final l in recipe.list('lines'))
              ListTile(
                dense: true,
                title: Text(l.obj('item').str('name')),
                trailing: Text(f.qty(l.numv('qty') * scale, l.obj('item').str('unit'))),
              ),
          ]),
          ListCard(title: 'Batches produced', empty: 'No batches yet', children: [
            for (final b in w.list('batches'))
              ListTile(
                title: Text('${b.str('number')} · lot ${b.str('lotNo')}'),
                subtitle: Text('Mfg ${f.date(b.strOrNull('mfgDate'))} · exp ${f.date(b.strOrNull('expiryDate'))}'),
                trailing: Text(f.qty(b.numv('outputQty'), item.str('unit'))),
                onTap: () => push(context, ProductionBatchDetail(id: b.str('id'))),
              ),
          ]),
          InfoCard(title: 'Notes', rows: [('Notes', w.str('notes'))]),
          ActionButtons([
            if (canEdit(context, 'production') && status == 'DRAFT')
              primaryButton('Start', Icons.play_arrow, () => act('startWorkOrder', done: 'Work order started')),
            if (canEdit(context, 'production') && status == 'CONFIRMED')
              primaryButton('Record batch', Icons.factory_outlined, () async {
                final res = await openForm(context, ProduceBatchForm(workOrder: w));
                if (res != null) reload();
              }),
            if (canCancel(context) && (status == 'CONFIRMED' || status == 'COMPLETED'))
              secondaryButton('Reverse', Icons.undo, () => act('reverseWorkOrder',
                  title: 'Reverse ${w.str('number')}?',
                  text: 'Produced stock is taken back out and the materials are returned, as on the web.',
                  danger: true,
                  done: 'Work order reversed'), danger: true),
            if (canCancel(context) && (status == 'DRAFT' || status == 'CONFIRMED'))
              secondaryButton('Cancel', Icons.block, () => act('cancelWorkOrder',
                  title: 'Cancel ${w.str('number')}?', danger: true, done: 'Work order cancelled'), danger: true),
          ]),
        ];
      },
    );
  }
}

/// Record a production batch (BMR): consumes materials FEFO and makes the finished lot.
class ProduceBatchForm extends StatelessWidget {
  const ProduceBatchForm({super.key, required this.workOrder});
  final Json workOrder;

  @override
  Widget build(BuildContext context) {
    final unit = workOrder.obj('recipe').obj('finishedItem').str('unit');
    return ErpForm(
      title: 'Record batch',
      submitLabel: 'Record batch',
      intro: 'Materials are taken out by earliest expiry, scaled to output + wastage + reject.',
      fields: [
        TextSpec('outputQty', 'Good output ($unit)', kind: TextKind.number, required: true),
        TextSpec('wastageQty', 'Wastage ($unit)', kind: TextKind.number, initial: '0'),
        TextSpec('rejectQty', 'Reject ($unit)', kind: TextKind.number, initial: '0'),
        const TextSpec('lotNo', 'Lot number', required: true),
        const DateSpec('mfgDate', 'Mfg date', required: true),
        const DateSpec('expiryDate', 'Expiry date', allowEmpty: true, help: 'Leave empty to use the item shelf life.'),
        const TextSpec('operator', 'Operator'),
        const TextSpec('actualWeight', 'Actual weight per piece (g)', kind: TextKind.number),
        const CheckSpec('coatingOk', 'Coating OK', initial: true, asString: true),
        const TextSpec('bmrNotes', 'BMR notes', kind: TextKind.multiline),
        const TextSpec('notes', 'Notes', kind: TextKind.multiline),
      ],
      onSubmit: (v) => SessionScope.api(context)
          .post('/actions/produceBatch', {'fields': {...v, 'workOrderId': workOrder.str('id')}}),
    );
  }
}

class ProductionBatchesList extends StatelessWidget {
  const ProductionBatchesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Production batches',
      resource: 'productionBatches',
      searchHint: 'Batch, lot or product',
      empty: 'No production batches match',
      openDetail: (r) => ProductionBatchDetail(id: r.str('id')),
      tile: (context, b) {
        final item = b.obj('workOrder').obj('recipe').obj('finishedItem');
        return RowTile(
          title: item.str('name'),
          subtitle: '${b.str('number')} · lot ${b.str('lotNo')} · ${f.date(b.strOrNull('mfgDate'))}',
          trailing: f.qty(b.numv('outputQty'), item.str('unit')),
          status: b.str('status'),
        );
      },
    );
  }
}

class ProductionBatchDetail extends StatelessWidget {
  const ProductionBatchDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Production batch',
      resource: 'productionBatches',
      id: id,
      builder: (context, b, reload) {
        final wo = b.obj('workOrder');
        final item = wo.obj('recipe').obj('finishedItem');
        final unit = item.str('unit');
        return [
          HeaderCard(title: b.str('number'), status: b.str('status'), lines: [item.str('name'), 'Work order ${wo.str('number')}']),
          InfoCard(title: 'Batch record', rows: [
            ('Lot', b.str('lotNo')),
            ('Mfg date', f.date(b.strOrNull('mfgDate'))),
            ('Expiry', f.date(b.strOrNull('expiryDate'))),
            ('Good output', f.qty(b.numv('outputQty'), unit)),
            ('Wastage', f.qty(b.numv('wastageQty'), unit)),
            ('Reject', f.qty(b.numv('rejectQty'), unit)),
            ('Unit cost', f.rupees(b.numv('unitCost'), paise: true)),
            ('Total cost', f.rupees(b.numv('totalCost'), paise: true)),
            ('Operator', b.str('operator')),
            ('Actual weight', b['actualWeight'] == null ? '' : '${f.qty(b.numv('actualWeight'))} g'),
            ('Coating OK', b.boolv('coatingOk') ? 'Yes' : 'No'),
            ('BMR notes', b.str('bmrNotes')),
            ('Notes', b.str('notes')),
          ]),
          ActionButtons([
            secondaryButton('Open work order', Icons.assignment_outlined, () => push(context, WorkOrderDetail(id: wo.str('id')))),
          ]),
        ];
      },
    );
  }
}

class RecipesList extends StatelessWidget {
  const RecipesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Recipes',
      resource: 'recipes',
      searchHint: 'Recipe or product',
      empty: 'No recipes yet',
      newLabel: 'New recipe',
      openNew: !canEdit(context, 'recipes') ? null : (context) => openForm(context, const RecipeForm()),
      openDetail: (r) => RecipeDetail(id: r.str('id')),
      tile: (context, r) => RowTile(
        title: r.str('name'),
        subtitle: '${r.obj('finishedItem').str('name')} · ${r.obj('_count').intv('lines')} materials',
        trailing: f.qty(r.numv('outputQty'), r.obj('finishedItem').str('unit')),
      ),
    );
  }
}

class RecipeForm extends StatelessWidget {
  const RecipeForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'New recipe' : 'Edit recipe',
      fields: [
        if (e == null)
          const PickSpec('finishedItemId', 'Finished product', resource: 'items', filter: 'FINISHED', required: true),
        TextSpec('name', 'Recipe name', initial: e?.str('name') ?? '', required: true),
        TextSpec('outputQty', 'Batch output quantity', kind: TextKind.number, initial: e == null ? '' : f.qty(e.numv('outputQty')), required: true),
        LinesSpec('lines', 'Materials per batch',
            mode: LineMode.recipe, initial: e == null ? const [] : [for (final l in e.list('lines')) {'item': l.obj('item'), 'qty': l.numv('qty')}]),
        TextSpec('notes', 'Method / notes', kind: TextKind.multiline, initial: e?.str('notes') ?? ''),
      ],
      onSubmit: (v) {
        final api = SessionScope.api(context);
        return e == null
            ? api.post('/actions/createRecipe', {'fields': v})
            : api.post('/actions/updateRecipe', {'id': e.str('id'), 'fields': v});
      },
    );
  }
}

class RecipeDetail extends StatelessWidget {
  const RecipeDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Recipe',
      resource: 'recipes',
      id: id,
      builder: (context, r, reload) {
        final item = r.obj('finishedItem');
        return [
          HeaderCard(title: r.str('name'), lines: [item.str('name'), 'One batch makes ${f.qty(r.numv('outputQty'), item.str('unit'))}']),
          ListCard(title: 'Materials per batch', children: [
            for (final l in r.list('lines'))
              ListTile(dense: true, title: Text(l.obj('item').str('name')), trailing: Text(f.qty(l.numv('qty'), l.obj('item').str('unit')))),
          ]),
          InfoCard(title: 'Method / notes', rows: [('Notes', r.str('notes'))]),
          if (r.list('translations').isNotEmpty)
            ListCard(title: 'Translations', children: [
              for (final t in r.list('translations')) ListTile(dense: true, title: Text(t.str('name')), trailing: Text(t.str('locale'))),
            ]),
          ActionButtons([
            if (canEdit(context, 'recipes'))
              primaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, RecipeForm(existing: r));
                if (res != null) reload();
              }),
            if (canDelete(context))
              secondaryButton('Delete', Icons.delete_outline, () async {
              final res = await runErpAction(context, 'deleteRecipe',
                  id: id,
                  confirmTitle: 'Delete ${r.str('name')}?',
                  confirmText: kDeleteNote,
                  danger: true,
                  confirmLabel: 'Delete',
                  done: 'Recipe deleted');
              if (res != null && context.mounted) Navigator.of(context).pop();
            }, danger: true),
          ]),
        ];
      },
    );
  }
}
