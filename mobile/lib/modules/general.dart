import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';
import 'masters.dart';
import 'sales.dart';

/// Search invoices, parties and items.
class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  String _q = '';
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Search')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SearchField(
            hint: 'Invoice number, customer, supplier or SKU',
            onChanged: (v) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 350), () => setState(() => _q = v.trim()));
            },
          ),
        ),
        Expanded(
          child: _q.isEmpty
              ? const EmptyView('Type a number or a name', icon: Icons.search)
              : Loader<Json>(
                  key: ValueKey(_q),
                  load: () => SessionScope.api(context).get('/search', query: {'q': _q}),
                  builder: (context, d, _) {
                    final inv = d.list('invoices');
                    final parties = d.list('parties');
                    final items = d.list('items');
                    if (inv.isEmpty && parties.isEmpty && items.isEmpty) return EmptyView('Nothing matches “$_q”');
                    return ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), children: [
                      if (inv.isNotEmpty) const SectionTitle('Invoices'),
                      for (final i in inv)
                        Card(
                          margin: const EdgeInsets.only(bottom: 6),
                          child: ListTile(
                            title: Text(i.str('number')),
                            subtitle: Text('${i.obj('customer').str('name')} · ${f.date(i.strOrNull('date'))}'),
                            trailing: Text(f.rupees(i.numv('total'))),
                            onTap: () => push(context, InvoiceDetail(id: i.str('id'))),
                          ),
                        ),
                      if (parties.isNotEmpty) const SectionTitle('Parties'),
                      for (final p in parties)
                        Card(
                          margin: const EdgeInsets.only(bottom: 6),
                          child: ListTile(
                            title: Text(p.str('name')),
                            subtitle: Text([f.titleCase(p.str('kind')), p.str('city'), p.str('phone')].where((s) => s.isNotEmpty).join(' · ')),
                            onTap: () => push(context, PartyDetail(id: p.str('id'))),
                          ),
                        ),
                      if (items.isNotEmpty) const SectionTitle('Items'),
                      for (final i in items)
                        Card(
                          margin: const EdgeInsets.only(bottom: 6),
                          child: ListTile(
                            title: Text(i.str('name')),
                            subtitle: Text('${i.str('sku')} · ${f.titleCase(i.str('type'))}'),
                            onTap: () => push(context, ItemDetail(id: i.str('id'))),
                          ),
                        ),
                    ]);
                  },
                ),
        ),
      ]),
    );
  }
}

/// The user manual, the same as the web Help page.
class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help')),
      body: Loader<Json>(
        load: () => SessionScope.api(context).get('/help'),
        builder: (context, d, _) => ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 32), children: [
          Text(d.str('title'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Brand.graphite)),
          const SizedBox(height: 4),
          Text(d.str('subtitle'), style: const TextStyle(color: Brand.graphiteSoft)),
          for (final s in d.list('sections'))
            Card(
              margin: const EdgeInsets.only(top: 12),
              clipBehavior: Clip.antiAlias,
              child: ExpansionTile(
                title: Text(s.str('title'), style: const TextStyle(fontWeight: FontWeight.w700)),
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [for (final b in s.list('blocks')) _block(b)],
              ),
            ),
        ]),
      ),
    );
  }

  Widget _block(Json b) {
    final items = (b['items'] as List?)?.map((e) => e.toString()).toList() ?? const <String>[];
    switch (b.str('type')) {
      case 'ul':
      case 'ol':
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (var i = 0; i < items.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('${b.str('type') == 'ol' ? '${i + 1}.' : '•'} ${items[i]}'),
              ),
          ]),
        );
      case 'table':
        final headers = (b['headers'] as List?)?.map((e) => e.toString()).toList() ?? const <String>[];
        final rows = (b['rows'] as List?)?.whereType<List>().toList() ?? const <List>[];
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final r in rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text([
                  for (var i = 0; i < r.length; i++) '${i < headers.length ? '${headers[i]}: ' : ''}${r[i]}',
                ].join('\n')),
              ),
          ]),
        );
      case 'tip':
      case 'callout':
        return Container(
          margin: const EdgeInsets.only(top: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Brand.orange.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12)),
          child: Text([if (b.str('title').isNotEmpty) b.str('title'), b.str('text')].join('\n')),
        );
      default:
        return Padding(padding: const EdgeInsets.only(top: 8), child: Text(b.str('text')));
    }
  }
}
