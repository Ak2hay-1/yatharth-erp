import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../modules/common.dart';
import '../widgets/common.dart';
import '../kit/form.dart';
import '../modules/inventory.dart';

/// One item's lots with stock, earliest expiry first (the order FEFO uses them).
class StockItemScreen extends StatelessWidget {
  const StockItemScreen({super.key, required this.itemId, required this.title});
  final String itemId;
  final String title;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Loader<Json>(
        load: () => SessionScope.api(context).get('/stock/${Uri.encodeComponent(itemId)}'),
        builder: (context, data, reload) {
          final item = data.obj('item');
          final lots = data.list('lots');
          final unit = item.str('unit');
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${item.str('sku')} · ${f.titleCase(item.str('type'))}',
                            style: const TextStyle(color: Brand.graphiteSoft)),
                        const SizedBox(height: 6),
                        const Text('Usable stock', style: TextStyle(color: Brand.graphiteSoft, fontSize: 13)),
                        Text(f.qty(item.numv('onHand'), unit),
                            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: Brand.graphite)),
                      ]),
                    ),
                    if (item.numv('reorderLevel') > 0)
                      Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        const Text('Reorder at', style: TextStyle(color: Brand.graphiteSoft, fontSize: 13)),
                        Text(f.qty(item.numv('reorderLevel'), unit), style: const TextStyle(fontWeight: FontWeight.w600)),
                      ]),
                  ]),
                ),
              ),
              if (canEdit(context, 'inventory')) ...[
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.tune),
                    label: const Text('Adjust'),
                    onPressed: () async {
                      final res = await openForm(context, AdjustStockScreen(itemId: itemId, itemName: title));
                      if (res != null) reload();
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.delete_outline, color: Brand.danger),
                    label: const Text('Waste'),
                    onPressed: () async {
                      final res = await openForm(context, AdjustStockScreen(itemId: itemId, itemName: title, waste: true));
                      if (res != null) reload();
                    },
                  ),
                ),
              ]),
              ],
              const SectionTitle('Lots in stock (used earliest expiry first)'),
              Card(
                clipBehavior: Clip.antiAlias,
                child: lots.isEmpty
                    ? const EmptyView('No lots in stock')
                    : Column(children: [
                        for (final l in lots)
                          ListTile(
                            leading: Icon(l.boolv('expired') ? Icons.event_busy : Icons.inventory_2_outlined,
                                color: l.boolv('expired') ? Brand.danger : Brand.orange),
                            title: Text('Lot ${l.str('lotNo')}'),
                            subtitle: Text([
                              'Mfg ${f.date(l.strOrNull('mfgDate'))}',
                              l.boolv('expired')
                                  ? 'Expired ${f.date(l.strOrNull('expiryDate'))}'
                                  : 'Exp ${f.date(l.strOrNull('expiryDate'))}',
                            ].join(' · ')),
                            trailing: Text(f.qty(l.numv('qty'), unit),
                                style: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    color: l.boolv('expired') ? Brand.danger : Brand.graphite)),
                          ),
                      ]),
              ),
            ]),
          );
        },
      ),
    );
  }
}
