import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import '../widgets/ui.dart';

class BatchesList extends StatelessWidget {
  const BatchesList({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      embedded: embedded,
      title: 'Batches',
      resource: 'batches',
      filters: const [ListFilter('In stock'), ListFilter('All lots', filter: 'all')],
      searchHint: 'Item, SKU or lot',
      empty: 'No lots match',
      tile: (context, b) {
        final days = f.daysUntil(b.strOrNull('expiryDate'));
        final expired = days != null && days < 0;
        final soon = days != null && !expired && days <= 7;
        final color = expired ? Brand.danger : (soon ? Brand.warning : Brand.ok);
        final tint = expired ? Brand.dangerTint : (soon ? Brand.warningTint : Brand.okTint);
        return Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(b.obj('item').str('name'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                const SizedBox(height: 2),
                Text('Lot ${b.str('lotNo')} · ${f.titleCase(b.str('source'))} · mfg ${f.date(b.strOrNull('mfgDate'))}',
                    style: const TextStyle(fontSize: 12.5, color: Brand.graphiteSoft)),
                const SizedBox(height: 6),
                if (b.strOrNull('expiryDate') != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: tint, borderRadius: BorderRadius.circular(10)),
                    child: Text(
                      expired
                          ? 'Expired ${f.date(b.strOrNull('expiryDate'))}'
                          : 'Expires ${f.date(b.strOrNull('expiryDate'))}${days != null && days <= 30 ? ' · $days days' : ''}',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: color),
                    ),
                  ),
              ]),
            ),
            const SizedBox(width: 12),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(f.qty(b.numv('qtyOnHand')),
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: expired ? Brand.danger : Brand.graphite)),
              Text(b.obj('item').str('unit'), style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
            ]),
          ]),
        );
      },
    );
  }
}

class StockMovesList extends StatelessWidget {
  const StockMovesList({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      embedded: embedded,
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
        final inbound = q > 0;
        final icon = switch (m.str('type')) {
          'PURCHASE' => Icons.move_to_inbox_outlined,
          'PRODUCTION_IN' => Icons.factory_outlined,
          'PRODUCTION_OUT' => Icons.blender_outlined,
          'SALE' => Icons.receipt_long_outlined,
          'WASTE' => Icons.delete_outline,
          _ => Icons.tune,
        };
        return ListTile(
          leading: TintIcon(icon,
              color: inbound ? Brand.ok : Brand.danger, tint: inbound ? Brand.okTint : Brand.dangerTint, size: 38),
          title: Text(m.obj('item').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text([
            f.titleCase(m.str('type')),
            'lot ${m.obj('batch').str('lotNo')}',
            f.date(m.strOrNull('createdAt')),
            if (m.str('notes').isNotEmpty) m.str('notes'),
          ].join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis),
          trailing: Text('${inbound ? '+' : ''}${f.qty(q, m.obj('item').str('unit'))}',
              style: TextStyle(fontWeight: FontWeight.w800, color: inbound ? Brand.ok : Brand.danger)),
        );
      },
    );
  }
}

/// Stock adjustment: positive adds a lot, negative takes stock out (earliest expiry first).
class AdjustStockScreen extends StatelessWidget {
  const AdjustStockScreen({super.key, this.itemId, this.itemName, this.waste = false});

  /// Open for one item (from its stock page) and/or as a waste entry.
  final String? itemId;
  final String? itemName;
  final bool waste;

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
          title: waste ? 'Record waste' : 'Adjust stock',
          submitLabel: waste ? 'Record waste' : 'Post adjustment',
          intro: waste
              ? 'Enter the wasted quantity as a negative number (for example −5). It comes out of the earliest-expiring lots.'
              : 'Enter a negative quantity to take stock out (earliest expiry first), or a positive one to add a lot.',
          fields: [
            PickSpec('itemId', 'Item', resource: 'items', required: true, initialId: itemId, initialLabel: itemName),
            TextSpec('qty', waste ? 'Wasted quantity (negative)' : 'Quantity (+ add, − remove)',
                kind: TextKind.number, required: true, initial: waste ? '-' : ''),
            SelectSpec('adjustType', 'Type',
                options: const [('ADJUST', 'Adjustment / count correction'), ('WASTE', 'Waste')], initial: waste ? 'WASTE' : 'ADJUST'),
            SelectSpec('wasteCause', 'Waste cause', options: Meta.options(snap.data!, 'wasteCauses'), help: 'Used only for waste.'),
            const TextSpec('reason', 'Reason', required: true),
            const TextSpec('lotNo', 'Lot number (when adding)'),
            const DateSpec('mfgDate', 'Mfg date (when adding)', allowEmpty: true),
            const TextSpec('notes', 'Notes', kind: TextKind.multiline),
          ],
          onSubmit: (v) async {
            await SessionScope.api(context).post('/actions/adjustStock', {'fields': v});
            if (context.mounted) showMessage(context, waste ? 'Waste recorded' : 'Stock adjusted');
            return true;
          },
        );
      },
    );
  }
}
