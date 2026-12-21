import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import '../widgets/ui.dart';
import 'stock_item_screen.dart';

/// Stock on hand per item (unexpired lots), searchable, filter by type or low stock.
class StockScreen extends StatefulWidget {
  const StockScreen({super.key, this.embedded = false, this.lowOnly = false, this.onSummary});

  /// Inside the Inventory tab: no app bar of its own.
  final bool embedded;
  final bool lowOnly;

  /// Reports item, low-stock and in-stock counts each time the full list loads.
  final void Function(int items, int inStock, int low)? onSummary;

  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  static const _types = {'': 'All', 'FINISHED': 'Finished', 'TRADED': 'Traded', 'RAW': 'Raw', 'PACKING': 'Packing'};
  String _q = '';
  String _type = '';
  late bool _low = widget.lowOnly;
  int _version = 0;
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _search(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () => setState(() {
          _q = v.trim();
          _version++;
        }));
  }

  @override
  Widget build(BuildContext context) {
    final body = _body();
    if (widget.embedded) return body;
    return Scaffold(appBar: AppBar(title: const Text('Stock')), body: body);
  }

  Widget _body() {
    return Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SearchField(hint: 'Item name or SKU', onChanged: _search),
        ),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: FilterChip(
                  label: const Text('Low stock'),
                  selected: _low,
                  onSelected: (v) => setState(() {
                    _low = v;
                    _version++;
                  }),
                ),
              ),
              for (final e in _types.entries)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: ChoiceChip(
                    label: Text(e.value),
                    selected: _type == e.key,
                    onSelected: (_) => setState(() {
                      _type = e.key;
                      _version++;
                    }),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: Loader<Json>(
            key: ValueKey('$_q|$_type|$_low|$_version'),
            load: () async {
              final data = await SessionScope.api(context).get('/stock', query: {'q': _q, 'type': _type, 'low': _low ? '1' : null});
              if (_q.isEmpty && _type.isEmpty && !_low) {
                final items = data.list('items');
                widget.onSummary?.call(items.length, items.where((i) => i.numv('onHand') > 0).length, items.where((i) => i.boolv('low')).length);
              }
              return data;
            },
            builder: (context, data, reload) {
              final items = data.list('items');
              return RefreshIndicator(
                onRefresh: reload,
                child: items.isEmpty
                    ? ListView(children: const [EmptyView('No items match')])
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                        itemCount: items.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (context, i) => _StockTile(item: items[i]),
                      ),
              );
            },
          ),
        ),
      ]);
  }
}

class _StockTile extends StatelessWidget {
  const _StockTile({required this.item});
  final Json item;

  static IconData iconFor(String type) => switch (type) {
        'RAW' => Icons.grass_outlined,
        'PACKING' => Icons.inventory_outlined,
        'TRADED' => Icons.local_shipping_outlined,
        _ => Icons.lunch_dining_outlined,
      };

  @override
  Widget build(BuildContext context) {
    final low = item.boolv('low');
    final onHand = item.numv('onHand');
    final reorder = item.numv('reorderLevel');
    final days = f.daysUntil(item.strOrNull('nearestExpiry'));
    final soon = days != null && days <= 7;
    final color = onHand <= 0 ? Brand.danger : (low ? Brand.orange : Brand.ok);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => StockItemScreen(itemId: item.str('id'), title: item.str('name')),
        )),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Row(children: [
            TintIcon(iconFor(item.str('type')), color: Brand.graphite, tint: Brand.background, size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(item.str('name'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                const SizedBox(height: 2),
                Text('${item.str('sku')} · ${f.titleCase(item.str('type'))}', style: const TextStyle(fontSize: 12.5, color: Brand.graphiteSoft)),
                if (item.strOrNull('nearestExpiry') != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text(
                      'Next expiry ${f.date(item.strOrNull('nearestExpiry'))}${soon ? ' · $days days' : ''}',
                      style: TextStyle(fontSize: 12.5, color: soon ? Brand.warning : Brand.graphiteSoft, fontWeight: soon ? FontWeight.w600 : FontWeight.w400),
                    ),
                  ),
                if (reorder > 0) ...[
                  const SizedBox(height: 7),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(6),
                    child: LinearProgressIndicator(
                      value: (onHand / (reorder * 2)).clamp(0, 1).toDouble(),
                      minHeight: 5,
                      backgroundColor: Brand.line,
                      color: color,
                    ),
                  ),
                ],
              ]),
            ),
            const SizedBox(width: 12),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(f.qty(onHand), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: onHand <= 0 ? Brand.danger : Brand.graphite)),
              Text(item.str('unit'), style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
              if (low)
                Container(
                  margin: const EdgeInsets.only(top: 4),
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(color: Brand.dangerTint, borderRadius: BorderRadius.circular(10)),
                  child: const Text('Low', style: TextStyle(color: Brand.danger, fontSize: 11, fontWeight: FontWeight.w700)),
                ),
            ]),
          ]),
        ),
      ),
    );
  }
}
