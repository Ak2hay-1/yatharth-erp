import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';

class BatchesList extends StatelessWidget {
  const BatchesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Batches',
      resource: 'batches',
      filters: const [ListFilter('In stock'), ListFilter('All lots', filter: 'all')],
      searchHint: 'Item, SKU or lot',
      empty: 'No lots match',
      tile: (context, b) {
        final days = f.daysUntil(b.strOrNull('expiryDate'));
        final expired = days != null && days < 0;
        return ListTile(
          title: Text(b.obj('item').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text('Lot ${b.str('lotNo')} · ${f.titleCase(b.str('source'))} · '
              '${expired ? 'expired' : 'exp'} ${f.date(b.strOrNull('expiryDate'))}'),
          trailing: Text(f.qty(b.numv('qtyOnHand'), b.obj('item').str('unit')),
              style: TextStyle(fontWeight: FontWeight.w700, color: expired ? Brand.danger : Brand.graphite)),
        );
      },
    );
  }
}

class StockMovesList extends StatelessWidget {
  const StockMovesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Movements',
      resource: 'stockMoves',
      filters: const [
        ListFilter('All'),
        ListFilter('Purchase', filter: 'PURCHASE'),
        ListFilter('Production in', filter: 'PRODUCTION_IN'),
        ListFilter('Production out', filter: 'PRODUCTION_OUT'),
        ListFilter('Sale', filter: 'SALE'),
        ListFilter('Waste', filter: 'WASTE'),
        ListFilter('Adjust', filter: 'ADJUST'),
      ],
      searchHint: 'Item, lot or note',
      empty: 'No movements match',
      tile: (context, m) {
        final q = m.numv('qty');
        return ListTile(
          title: Text(m.obj('item').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text([
            f.titleCase(m.str('type')),
            'lot ${m.obj('batch').str('lotNo')}',
            f.date(m.strOrNull('createdAt')),
            if (m.str('notes').isNotEmpty) m.str('notes'),
          ].join(' · ')),
          trailing: Text('${q > 0 ? '+' : ''}${f.qty(q, m.obj('item').str('unit'))}',
              style: TextStyle(fontWeight: FontWeight.w700, color: q < 0 ? Brand.danger : Brand.ok)),
        );
      },
    );
  }
}

/// Stock adjustment: positive adds a lot, negative takes stock out (earliest expiry first).
class AdjustStockScreen extends StatelessWidget {
  const AdjustStockScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Json>(
      future: Meta.load(context),
      builder: (context, snap) {
        if (!snap.hasData) {
          return Scaffold(
            appBar: AppBar(title: const Text('Adjust stock')),
            body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
          );
        }
        return ErpForm(
          title: 'Adjust stock',
          submitLabel: 'Post adjustment',
          intro: 'Enter a negative quantity to take stock out (earliest expiry first), or a positive one to add a lot.',
          fields: [
            const PickSpec('itemId', 'Item', resource: 'items', required: true),
            const TextSpec('qty', 'Quantity (+ add, − remove)', kind: TextKind.number, required: true),
            const SelectSpec('adjustType', 'Type', options: [('ADJUST', 'Adjustment / count correction'), ('WASTE', 'Waste')]),
            SelectSpec('wasteCause', 'Waste cause', options: Meta.options(snap.data!, 'wasteCauses'), help: 'Used only for waste.'),
            const TextSpec('reason', 'Reason', required: true),
            const TextSpec('lotNo', 'Lot number (when adding)'),
            const DateSpec('mfgDate', 'Mfg date (when adding)', allowEmpty: true),
            const TextSpec('notes', 'Notes', kind: TextKind.multiline),
          ],
          onSubmit: (v) async {
            await SessionScope.api(context).post('/actions/adjustStock', {'fields': v});
            if (context.mounted) showMessage(context, 'Stock adjusted');
            return true;
          },
        );
      },
    );
  }
}
