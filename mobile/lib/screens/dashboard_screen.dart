import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../api/session.dart';
import '../brand.dart';
import '../kit/form.dart';
import '../modules/common.dart';
import '../modules/general.dart';
import '../modules/inventory.dart';
import '../modules/money.dart';
import '../modules/production.dart';
import '../modules/purchase.dart';
import '../modules/quality.dart';
import '../modules/sales.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import '../widgets/ui.dart';
import 'inventory_screen.dart';
import 'more_screen.dart';
import 'stock_item_screen.dart';

/// Home: this month's business at a glance, stock alerts and shortcuts. Mirrors the web dashboard.
class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key, this.onOpenInventory, this.onOpenSales});

  /// Opens the Inventory tab; null when this person can't open Inventory.
  final void Function(InventoryView view)? onOpenInventory;

  /// Opens the Sales tab; null when this person can't open Sales.
  final VoidCallback? onOpenSales;

  static String greeting(DateTime now) {
    final h = now.toUtc().add(const Duration(hours: 5, minutes: 30)).hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  Future<(Json, Json?)> _load(BuildContext context, bool reports) async {
    final api = SessionScope.api(context);
    final results = await Future.wait([
      api.get('/dashboard'),
      if (reports) api.get('/reports'),
    ]);
    return (results[0], reports ? results[1] : null);
  }

  @override
  Widget build(BuildContext context) {
    final session = SessionScope.of(context);
    final u = me(context);
    // Business figures come from Reports (Admin, Super Admin, or limited staff with Reports open).
    final reports = u.canView('reports');
    final sales = u.canView('sales');
    final production = u.canView('production');
    final stock = u.canView('inventory') && onOpenInventory != null;
    final shortcuts = <Widget>[
      if (u.canEdit('sales'))
        ActionTile(label: 'New order', icon: Icons.add_shopping_cart, onTap: () => openForm(context, const SalesOrderForm())),
      if (u.canEdit('sales'))
        ActionTile(
            label: 'Counter sale',
            icon: Icons.storefront_outlined,
            color: Brand.ok,
            tint: Brand.okTint,
            onTap: () => openForm(context, const CounterSaleForm())),
      if (u.canEdit('purchase'))
        ActionTile(
            label: 'Receive goods',
            icon: Icons.move_to_inbox_outlined,
            color: Brand.blue,
            tint: Brand.blueTint,
            onTap: () => push(context, const GrnList())),
      if (u.canEdit('production'))
        ActionTile(
            label: 'Work order',
            icon: Icons.precision_manufacturing_outlined,
            color: Brand.graphite,
            tint: Brand.line,
            onTap: () => openForm(context, const WorkOrderForm())),
      if (u.canEdit('inventory'))
        ActionTile(
            label: 'Adjust stock',
            icon: Icons.tune,
            color: Brand.warning,
            tint: Brand.warningTint,
            onTap: () => openForm(context, const AdjustStockScreen())),
      if (u.canEdit('money'))
        ActionTile(
            label: 'Payment',
            icon: Icons.payments_outlined,
            color: Brand.ok,
            tint: Brand.okTint,
            onTap: () => openForm(context, const PaymentForm())),
      if (u.canEdit('quality'))
        ActionTile(
            label: 'Complaint',
            icon: Icons.report_problem_outlined,
            color: Brand.danger,
            tint: Brand.dangerTint,
            onTap: () => openForm(context, const ComplaintForm())),
    ];
    final first = (session.user?.name ?? '').split(' ').first;
    final now = DateTime.now();
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 68,
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(first.isEmpty ? greeting(now) : '${greeting(now)}, $first'),
          Text(f.date(now.toUtc().toIso8601String()),
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: Brand.graphiteSoft)),
        ]),
        actions: [
          if (canView(context, 'sales') || canView(context, 'masters'))
          IconButton(
            tooltip: 'Search',
            icon: const Icon(Icons.search),
            onPressed: () => push(context, const SearchScreen()),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: Loader<(Json, Json?)>(
        load: () => _load(context, reports),
        builder: (context, data, reload) {
          final (d, r) = data;
          final o = r?.obj('overview');
          final k = r?.obj('kpis');
          final expiring7 = d.list('expiringIn7');
          final low = d.list('lowStock');
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
              // ---- Figures
              if (o != null) ...[
                _grid([
                  StatCard(
                    label: 'Revenue in ${o.str('monthLabel')} (ex-GST)',
                    value: f.rupees(o.obj('revenue').numv('value')),
                    icon: Icons.trending_up,
                    change: o.obj('revenue')['change'] as num?,
                    onTap: () => push(context, const ReportsScreen()),
                  ),
                  StatCard(
                    label: 'Orders this month',
                    value: '${o.obj('orders').intv('value')}',
                    icon: Icons.shopping_bag_outlined,
                    color: Brand.blue,
                    tint: Brand.blueTint,
                    change: o.obj('orders')['change'] as num?,
                    onTap: onOpenSales,
                  ),
                  StatCard(
                    label: "Today's sales",
                    value: f.rupees(d.numv('todaySales')),
                    sub: '${d.intv('todayInvoiceCount')} invoices',
                    icon: Icons.receipt_long_outlined,
                    color: Brand.ok,
                    tint: Brand.okTint,
                    onTap: sales ? () => push(context, const InvoicesList()) : null,
                  ),
                  StatCard(
                    label: 'Active customers',
                    value: '${o.obj('customers').intv('value')}',
                    sub: '${o.obj('customers').intv('newThisMonth')} new this month',
                    icon: Icons.groups_outlined,
                    color: Brand.graphite,
                    tint: Brand.line,
                  ),
                ]),
              ] else if (sales || production)
                _grid([
                  if (sales)
                  StatCard(
                    label: "Today's sales",
                    value: f.rupees(d.numv('todaySales')),
                    sub: '${d.intv('todayInvoiceCount')} invoices',
                    icon: Icons.receipt_long_outlined,
                    color: Brand.ok,
                    tint: Brand.okTint,
                    onTap: sales ? () => push(context, const InvoicesList()) : null,
                  ),
                  if (production)
                  StatCard(
                    label: "Today's production",
                    value: f.qty(d.numv('todayProductionQty')),
                    sub: '${d.intv('todayProductionCount')} batches',
                    icon: Icons.factory_outlined,
                    onTap: () => push(context, const ProductionBatchesList()),
                  ),
                ]),
              if (o != null || sales || production) const SizedBox(height: 14),

              // ---- Shortcuts
              if (shortcuts.isNotEmpty) ...[ActionGrid(shortcuts), const SizedBox(height: 14)],

              // ---- Limited staff: the sections open to them, like the web's start page
              if (u.isLimited) ...[
                _YourSections(user: u),
                const SizedBox(height: 14),
              ],

              // ---- Stock alerts
              if (stock)
              PanelCard(
                title: 'Stock alerts',
                padding: EdgeInsets.zero,
                action: TextButton(onPressed: () => onOpenInventory!(InventoryView.stock), child: const Text('Inventory')),
                child: Column(children: [
                  AlertRow(
                    icon: Icons.event_busy,
                    text: 'Expired, still in stock',
                    count: d.intv('expiredCount'),
                    color: Brand.danger,
                    tint: Brand.dangerTint,
                    onTap: () => onOpenInventory!(InventoryView.expiring),
                  ),
                  const Divider(height: 1),
                  AlertRow(
                    icon: Icons.schedule,
                    text: 'Expiring in 7 days',
                    count: expiring7.length,
                    color: Brand.warning,
                    tint: Brand.warningTint,
                    onTap: () => onOpenInventory!(InventoryView.expiring),
                  ),
                  const Divider(height: 1),
                  AlertRow(
                    icon: Icons.inventory_2_outlined,
                    text: 'Below reorder level',
                    count: low.length,
                    color: Brand.orange,
                    tint: Brand.orangeTint,
                    onTap: () => onOpenInventory!(InventoryView.lowStock),
                  ),
                ]),
              ),

              // ---- Sales trend
              if (o != null && o.list('months').isNotEmpty) ...[
                const SizedBox(height: 14),
                PanelCard(
                  title: 'Sales, last 12 months',
                  action: TextButton(onPressed: () => push(context, const ReportsScreen()), child: const Text('Reports')),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: _mini('This month', f.rupees(o.obj('sales').numv('month')))),
                      Expanded(child: _mini('Today', f.rupees(o.obj('sales').numv('today')))),
                      Expanded(child: _mini('All time', f.rupees(o.obj('sales').numv('total')))),
                    ]),
                    const SizedBox(height: 14),
                    MonthBars(
                      labels: [for (final m in o.list('months')) m.str('label')],
                      a: [for (final m in o.list('months')) m.numv('invoiced')],
                      b: [for (final m in o.list('months')) m.numv('collected')],
                    ),
                    const SizedBox(height: 8),
                    Row(children: [
                      _legend(Brand.graphite, 'Invoiced (incl. GST)'),
                      const SizedBox(width: 14),
                      _legend(Brand.orange, 'Collected'),
                    ]),
                  ]),
                ),
              ],

              // ---- Production
              if (production || o != null) ...[
              const SizedBox(height: 14),
              PanelCard(
                title: 'Production',
                action: production
                    ? TextButton(onPressed: () => push(context, const WorkOrdersList()), child: const Text('Work orders'))
                    : null,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: _mini('Made today', f.qty(d.numv('todayProductionQty')))),
                    Expanded(child: _mini('Batches today', '${d.intv('todayProductionCount')}')),
                  ]),
                  if (o != null) ...[
                    const SizedBox(height: 14),
                    const Text('Work orders, last month and this month', style: TextStyle(fontSize: 12.5, color: Brand.graphiteSoft)),
                    const SizedBox(height: 8),
                    SplitBar([
                      ('Completed', o.obj('production').intv('completed'), Brand.ok),
                      ('In progress', o.obj('production').intv('inProgress'), Brand.orange),
                      ('Planned', o.obj('production').intv('planned'), Brand.graphiteSoft),
                    ]),
                  ],
                ]),
              ),
              ],

              // ---- Top products and money
              if (o != null) ...[
                const SizedBox(height: 14),
                PanelCard(
                  title: 'Top products in ${o.str('monthLabel')}',
                  padding: const EdgeInsets.only(bottom: 6),
                  child: o.list('topProducts').isEmpty
                      ? const EmptyView('No sales yet this month')
                      : Column(children: [
                          for (final (i, p) in o.list('topProducts').indexed)
                            ListTile(
                              dense: true,
                              leading: CircleAvatar(
                                radius: 14,
                                backgroundColor: i == 0 ? Brand.orange : Brand.line,
                                child: Text('${i + 1}',
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: i == 0 ? Colors.white : Brand.graphite)),
                              ),
                              title: Text(p.obj('item').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
                              subtitle: Text(f.qty(p.numv('qty'), p.obj('item').str('unit'))),
                              trailing: Text(f.rupees(p.numv('value')), style: const TextStyle(fontWeight: FontWeight.w700)),
                            ),
                          if (o.obj('split').numv('manufacturing') + o.obj('split').numv('distribution') > 0)
                            Padding(
                              padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                const Text('Sales split this month (ex-GST)', style: TextStyle(fontSize: 12.5, color: Brand.graphiteSoft)),
                                const SizedBox(height: 8),
                                SplitBar([
                                  ('Manufacturing', o.obj('split').numv('manufacturing').round(), Brand.graphite),
                                  ('Distribution', o.obj('split').numv('distribution').round(), Brand.orange),
                                ], valueLabel: f.rupees),
                              ]),
                            ),
                        ]),
                ),
              ],
              if (k != null) ...[
                const SizedBox(height: 14),
                PanelCard(
                  title: 'Money to collect',
                  action: u.canView('money')
                      ? TextButton(onPressed: () => push(context, const PaymentsList()), child: const Text('Payments'))
                      : null,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: _mini('Receivables', f.rupees(k.numv('receivables')))),
                      Expanded(child: _mini('Overdue invoices', '${k.list('overdue').length}', color: k.list('overdue').isEmpty ? Brand.ok : Brand.danger)),
                    ]),
                    for (final i in k.list('overdue').take(3))
                      Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Row(children: [
                          Expanded(child: Text('${i.str('customer')} · ${i.str('number')}', overflow: TextOverflow.ellipsis)),
                          Text(f.rupees(i.numv('due')), style: const TextStyle(color: Brand.danger, fontWeight: FontWeight.w700)),
                        ]),
                      ),
                  ]),
                ),
              ],

              // ---- Expiring soon and low stock lists
              if (stock && (expiring7.isNotEmpty || low.isNotEmpty)) const SizedBox(height: 14),
              if (stock && low.isNotEmpty)
                PanelCard(
                  title: 'Low stock',
                  padding: const EdgeInsets.only(bottom: 6),
                  action: TextButton(onPressed: () => onOpenInventory!(InventoryView.lowStock), child: const Text('All')),
                  child: Column(children: [
                    for (final row in low.take(5))
                      ListTile(
                        dense: true,
                        title: Text(row.str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text('Reorder at ${f.qty(row.numv('reorderLevel'), row.str('unit'))}'),
                        trailing: Text(f.qty(row.numv('onHand'), row.str('unit')),
                            style: const TextStyle(color: Brand.danger, fontWeight: FontWeight.w800)),
                        onTap: () => push(context, StockItemScreen(itemId: row.str('itemId'), title: row.str('name'))),
                      ),
                  ]),
                ),
              if (stock && expiring7.isNotEmpty) ...[
                if (low.isNotEmpty) const SizedBox(height: 14),
                PanelCard(
                  title: 'Expiring this week',
                  padding: const EdgeInsets.only(bottom: 6),
                  action: TextButton(onPressed: () => onOpenInventory!(InventoryView.expiring), child: const Text('All')),
                  child: Column(children: [
                    for (final b in expiring7.take(5))
                      ListTile(
                        dense: true,
                        title: Text(b.str('itemName'), style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text('Lot ${b.str('lotNo')} · ${f.date(b.strOrNull('expiryDate'))}'),
                        trailing: Text(f.qty(b.numv('qty'), b.str('unit')), style: const TextStyle(fontWeight: FontWeight.w700)),
                      ),
                  ]),
                ),
              ],
            ]),
          );
        },
      ),
    );
  }

  Widget _grid(List<Widget> cards) => LayoutBuilder(builder: (context, c) {
        const gap = 10.0;
        final cols = c.maxWidth >= 640 ? 4 : 2;
        final w = (c.maxWidth - gap * (cols - 1)) / cols;
        return Wrap(spacing: gap, runSpacing: gap, children: [for (final card in cards) SizedBox(width: w, child: card)]);
      });

  Widget _mini(String label, String value, {Color color = Brand.graphite}) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
        const SizedBox(height: 2),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(value, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: color)),
        ),
      ]);

  Widget _legend(Color c, String text) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(3))),
        const SizedBox(width: 6),
        Text(text, style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
      ]);
}

/// The menu sections a limited staff member can open, as tiles.
class _YourSections extends StatelessWidget {
  const _YourSections({required this.user});
  final ErpUser user;

  @override
  Widget build(BuildContext context) {
    final groups = sectionsFor(user);
    return PanelCard(
      title: 'Open to you',
      child: groups.isEmpty
          ? const Text('No sections are open to you yet. Ask your Super Admin to open the ones you need.',
              style: TextStyle(color: Brand.graphiteSoft))
          : ActionGrid([
              for (final (group, entries) in groups)
                for (final e in entries) menuTile(context, e, group: group),
            ]),
    );
  }
}
