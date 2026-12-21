import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'new_sales_order_screen.dart';
import 'sales_order_screen.dart';

/// Sales orders, newest first, with search, status filter and paging.
class SalesOrdersScreen extends StatefulWidget {
  const SalesOrdersScreen({super.key});

  @override
  State<SalesOrdersScreen> createState() => _SalesOrdersScreenState();
}

class _SalesOrdersScreenState extends State<SalesOrdersScreen> {
  static const _statuses = {'': 'All', 'DRAFT': 'Draft', 'CONFIRMED': 'Confirmed', 'COMPLETED': 'Completed', 'CANCELLED': 'Cancelled'};
  final _orders = <Json>[];
  String _q = '';
  String _status = '';
  int _page = 0;
  bool _hasMore = false;
  bool _loading = true;
  String? _error;
  Timer? _debounce;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load(reset: true));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool reset = false}) async {
    final request = ++_request;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _orders.clear();
        _page = 0;
      }
    });
    try {
      final data = await SessionScope.api(context)
          .get('/sales/orders', query: {'q': _q, 'status': _status, 'page': '$_page'});
      if (!mounted || request != _request) return;
      setState(() {
        _orders.addAll(data.list('orders'));
        _hasMore = data.boolv('hasMore');
        _page++;
      });
    } on ApiException catch (e) {
      if (mounted && request == _request) setState(() => _error = e.message);
    } finally {
      if (mounted && request == _request) setState(() => _loading = false);
    }
  }

  void _search(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _q = v.trim();
      _load(reset: true);
    });
  }

  Future<void> _open(String id) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => SalesOrderScreen(orderId: id)));
    if (mounted) _load(reset: true);
  }

  Future<void> _newOrder() async {
    final id = await Navigator.of(context).push<String>(MaterialPageRoute(builder: (_) => const NewSalesOrderScreen()));
    if (!mounted) return;
    if (id != null) {
      await _open(id);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sales orders')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _newOrder,
        backgroundColor: Brand.orange,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add),
        label: const Text('New order'),
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SearchField(hint: 'Order number or customer', onChanged: _search),
        ),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              for (final e in _statuses.entries)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: ChoiceChip(
                    label: Text(e.value),
                    selected: _status == e.key,
                    onSelected: (_) {
                      _status = e.key;
                      _load(reset: true);
                    },
                  ),
                ),
            ],
          ),
        ),
        Expanded(child: _body()),
      ]),
    );
  }

  Widget _body() {
    if (_orders.isEmpty && _loading) return const Center(child: CircularProgressIndicator());
    if (_orders.isEmpty && _error != null) return ErrorView(message: _error!, onRetry: () => _load(reset: true));
    return RefreshIndicator(
      onRefresh: () => _load(reset: true),
      child: _orders.isEmpty
          ? ListView(children: const [EmptyView('No sales orders match')])
          : ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
              itemCount: _orders.length + 1,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, i) {
                if (i == _orders.length) {
                  if (_error != null) {
                    return TextButton(onPressed: _load, child: Text('$_error  Try again'));
                  }
                  if (!_hasMore) return const SizedBox.shrink();
                  return Center(
                    child: _loading
                        ? const Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator())
                        : TextButton(onPressed: _load, child: const Text('Load more')),
                  );
                }
                final o = _orders[i];
                return Card(
                  clipBehavior: Clip.antiAlias,
                  child: ListTile(
                    onTap: () => _open(o.str('id')),
                    title: Text(o.obj('customer').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${o.str('number')} · ${f.titleCase(o.str('kind'))} · ${f.date(o.strOrNull('date'))}'),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(f.rupees(o.numv('subtotal')), style: const TextStyle(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        StatusPill(o.str('status')),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
