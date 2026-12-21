import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'stock_item_screen.dart';

/// Stock on hand per item (unexpired lots), searchable, filter by type or low stock.
class StockScreen extends StatefulWidget {
  const StockScreen({super.key});

  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  static const _types = {'': 'All', 'FINISHED': 'Finished', 'TRADED': 'Traded', 'RAW': 'Raw', 'PACKING': 'Packing'};
  String _q = '';
  String _type = '';
  bool _low = false;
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
    return Scaffold(
      appBar: AppBar(title: const Text('Stock')),
      body: Column(children: [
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
            load: () => SessionScope.api(context).get('/stock', query: {'q': _q, 'type': _type, 'low': _low ? '1' : null}),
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
      ]),
    );
  }
}

class _StockTile extends StatelessWidget {
  const _StockTile({required this.item});
  final Json item;

  @override
  Widget build(BuildContext context) {
    final low = item.boolv('low');
    final days = f.daysUntil(item.strOrNull('nearestExpiry'));
    final expiryText = item.strOrNull('nearestExpiry') == null
        ? null
        : 'Next expiry ${f.date(item.strOrNull('nearestExpiry'))}${days != null && days <= 7 ? ' ($days days)' : ''}';
    return Card(
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        title: Text(item.str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text([item.str('sku'), f.titleCase(item.str('type')), ?expiryText].join(' · ')),
        trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(f.qty(item.numv('onHand'), item.str('unit')),
              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: low ? Brand.danger : Brand.graphite)),
          if (low) const Text('Low', style: TextStyle(color: Brand.danger, fontSize: 12)),
        ]),
        onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => StockItemScreen(itemId: item.str('id'), title: item.str('name')),
        )),
      ),
    );
  }
}
