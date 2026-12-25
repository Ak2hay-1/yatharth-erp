import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../kit/form.dart';
import '../modules/common.dart';
import '../modules/inventory.dart';
import '../modules/production.dart';
import '../modules/purchase.dart';
import '../widgets/common.dart';
import 'stock_screen.dart';

/// Which part of Inventory to show (Home's alert cards open these).
enum InventoryView { stock, lowStock, lots, expiring, movements }

/// The Inventory section: stock health at a glance, stock actions, and Stock / Lots / Movements.
class InventoryScreen extends StatefulWidget {
  const InventoryScreen({super.key, required this.request});

  /// Set by Home to jump to a tab (for example low stock or expiring lots).
  final ValueNotifier<InventoryView?> request;

  @override
  State<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends State<InventoryScreen> with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 3, vsync: this);
  int _stockKey = 0;
  bool _lowOnly = false;
  int? _items;
  int? _inStock;
  int? _low;
  int? _expired;
  int? _expiring;

  @override
  void initState() {
    super.initState();
    widget.request.addListener(_onRequest);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _onRequest();
      _loadAlerts();
    });
  }

  @override
  void dispose() {
    widget.request.removeListener(_onRequest);
    _tabs.dispose();
    super.dispose();
  }

  void _onRequest() {
    final view = widget.request.value;
    if (view == null) return;
    widget.request.value = null;
    setState(() {
      switch (view) {
        case InventoryView.stock:
        case InventoryView.lowStock:
          _lowOnly = view == InventoryView.lowStock;
          _stockKey++;
          _tabs.index = 0;
        case InventoryView.lots:
        case InventoryView.expiring:
          _tabs.index = 1;
        case InventoryView.movements:
          _tabs.index = 2;
      }
    });
  }

  Future<void> _loadAlerts() async {
    try {
      final d = await SessionScope.api(context).get('/dashboard');
      if (!mounted) return;
      setState(() {
        _expired = d.intv('expiredCount');
        _expiring = d.list('expiringIn7').length;
      });
    } on ApiException {
      // The tabs below show their own errors.
    }
  }

  Future<void> _refreshAll() async {
    setState(() => _stockKey++);
    await _loadAlerts();
  }

  Future<void> _open(Widget form) async {
    final res = await openForm(context, form);
    if (res != null && mounted) await _refreshAll();
  }

  @override
  Widget build(BuildContext context) {
    String n(int? v) => v == null ? '…' : '$v';
    final chips = [
      if (canEdit(context, 'inventory')) ...[
        _chip(Icons.tune, 'Adjust stock', () => _open(const AdjustStockScreen())),
        _chip(Icons.delete_outline, 'Record waste', () => _open(const AdjustStockScreen(waste: true))),
      ],
      if (canEdit(context, 'purchase'))
        _chip(Icons.move_to_inbox_outlined, 'Receive goods', () => push(context, const GrnList()))
      else if (canView(context, 'purchase'))
        _chip(Icons.move_to_inbox_outlined, 'Goods receipts', () => push(context, const GrnList())),
      if (canView(context, 'purchase'))
        _chip(Icons.local_shipping_outlined, 'Purchase orders', () => push(context, const PurchaseOrdersList())),
      if (canView(context, 'production'))
        _chip(Icons.factory_outlined, 'Production', () => push(context, const WorkOrdersList())),
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Inventory'),
        actions: [IconButton(tooltip: 'Refresh', icon: const Icon(Icons.refresh), onPressed: _refreshAll), const SizedBox(width: 4)],
      ),
      body: NestedScrollView(
        headerSliverBuilder: (context, _) => [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
              child: Column(children: [
                Row(children: [
                  Expanded(
                    child: _Tile(
                      label: 'In stock',
                      value: _inStock == null ? '…' : '${_inStock!}/${n(_items)}',
                      color: Brand.ok,
                      tint: Brand.okTint,
                      icon: Icons.inventory_2_outlined,
                      onTap: () => widget.request.value = InventoryView.stock,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Tile(
                      label: 'Low',
                      value: n(_low),
                      color: Brand.orange,
                      tint: Brand.orangeTint,
                      icon: Icons.trending_down,
                      onTap: () => widget.request.value = InventoryView.lowStock,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Tile(
                      label: '7-day expiry',
                      value: n(_expiring),
                      color: Brand.warning,
                      tint: Brand.warningTint,
                      icon: Icons.schedule,
                      onTap: () => widget.request.value = InventoryView.expiring,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Tile(
                      label: 'Expired',
                      value: n(_expired),
                      color: Brand.danger,
                      tint: Brand.dangerTint,
                      icon: Icons.event_busy,
                      onTap: () => widget.request.value = InventoryView.expiring,
                    ),
                  ),
                ]),
                const SizedBox(height: 12),
                if (chips.isNotEmpty)
                  SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: chips)),
              ]),
            ),
          ),
          SliverPersistentHeader(
            pinned: true,
            delegate: _TabsHeader(TabBar(
              controller: _tabs,
              labelColor: Brand.graphite,
              unselectedLabelColor: Brand.graphiteSoft,
              indicatorColor: Brand.orange,
              indicatorWeight: 3,
              labelStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
              tabs: const [Tab(text: 'Stock'), Tab(text: 'Lots & expiry'), Tab(text: 'Movements')],
            )),
          ),
        ],
        body: Padding(
          padding: const EdgeInsets.only(top: 8),
          child: TabBarView(controller: _tabs, children: [
            StockScreen(
              key: ValueKey('stock-$_stockKey'),
              embedded: true,
              lowOnly: _lowOnly,
              onSummary: (items, inStock, low) {
                if (!mounted) return;
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (mounted) {
                    setState(() {
                      _items = items;
                      _inStock = inStock;
                      _low = low;
                    });
                  }
                });
              },
            ),
            BatchesList(key: ValueKey('lots-$_stockKey'), embedded: true),
            StockMovesList(key: ValueKey('moves-$_stockKey'), embedded: true),
          ]),
        ),
      ),
    );
  }

  Widget _chip(IconData icon, String label, VoidCallback onTap) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: ActionChip(avatar: Icon(icon, size: 18, color: Brand.orange), label: Text(label), onPressed: onTap),
      );
}

class _Tile extends StatelessWidget {
  const _Tile({required this.label, required this.value, required this.color, required this.tint, required this.icon, this.onTap});
  final String label;
  final String value;
  final Color color;
  final Color tint;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: tint,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          child: Column(children: [
            Icon(icon, color: color, size: 20),
            const SizedBox(height: 4),
            FittedBox(child: Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: color))),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: Brand.graphite)),
          ]),
        ),
      ),
    );
  }
}

class _TabsHeader extends SliverPersistentHeaderDelegate {
  _TabsHeader(this.bar);
  final TabBar bar;
  @override
  double get minExtent => bar.preferredSize.height;
  @override
  double get maxExtent => bar.preferredSize.height;
  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) =>
      Container(color: Brand.background, child: bar);
  @override
  bool shouldRebuild(covariant _TabsHeader old) => false;
}
