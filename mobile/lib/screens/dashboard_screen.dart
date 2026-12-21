import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import '../kit/form.dart';
import '../modules/general.dart';
import '../modules/money.dart';
import '../modules/production.dart';
import '../modules/purchase.dart';
import '../modules/quality.dart';
import '../modules/sales.dart';
import 'stock_item_screen.dart';

/// Today at a glance: sales, production, low stock and expiring lots.
class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key, required this.onOpenStock, required this.onOpenSales});
  final VoidCallback onOpenStock;
  final VoidCallback onOpenSales;

  @override
  Widget build(BuildContext context) {
    final session = SessionScope.of(context);
    final first = (session.user?.name ?? '').split(' ').first;
    return Scaffold(
      appBar: AppBar(
        title: Text(first.isEmpty ? 'Today' : 'Hello, $first'),
        actions: [
          IconButton(
            tooltip: 'Search',
            icon: const Icon(Icons.search),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SearchScreen())),
          ),
          PopupMenuButton<Widget Function()>(
            tooltip: 'Create new',
            icon: const Icon(Icons.add_circle_outline),
            onSelected: (make) => openForm(context, make()),
            itemBuilder: (context) => [
              PopupMenuItem(value: () => const SalesOrderForm(), child: const Text('Sales order')),
              PopupMenuItem(value: () => const CounterSaleForm(), child: const Text('Counter sale')),
              PopupMenuItem(value: () => const PurchaseOrderForm(), child: const Text('Purchase order')),
              PopupMenuItem(value: () => const WorkOrderForm(), child: const Text('Work order')),
              if (session.user?.isFinance ?? false) PopupMenuItem(value: () => const PaymentForm(), child: const Text('Payment')),
              PopupMenuItem(value: () => const ComplaintForm(), child: const Text('Complaint')),
            ],
          ),
        ],
      ),
      body: Loader<Json>(
        load: () => SessionScope.api(context).get('/dashboard'),
        builder: (context, d, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            children: [
              Row(children: [
                Expanded(
                  child: _StatCard(
                    label: "Today's sales",
                    value: f.rupees(d.numv('todaySales')),
                    sub: '${d.intv('todayInvoiceCount')} invoices',
                    icon: Icons.receipt_long,
                    onTap: onOpenSales,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _StatCard(
                    label: "Today's production",
                    value: f.qty(d.numv('todayProductionQty')),
                    sub: '${d.intv('todayProductionCount')} batches',
                    icon: Icons.factory_outlined,
                  ),
                ),
              ]),
              _LotSection(
                title: 'Expired, still in stock',
                countLabel: d.intv('expiredCount') > 0 ? '${d.intv('expiredCount')}' : null,
                lots: d.list('expired'),
                color: Brand.danger,
                empty: 'No expired stock',
              ),
              _LotSection(
                title: 'Expiring in 7 days',
                lots: d.list('expiringIn7'),
                color: Brand.warning,
                empty: 'Nothing expires this week',
              ),
              SectionTitle('Low stock', trailing: TextButton(onPressed: onOpenStock, child: const Text('All stock'))),
              _card(d.list('lowStock').isEmpty
                  ? const EmptyView('Every item is above its reorder level', icon: Icons.check_circle_outline)
                  : Column(children: [
                      for (final r in d.list('lowStock'))
                        ListTile(
                          title: Text(r.str('name')),
                          subtitle: Text('Reorder at ${f.qty(r.numv('reorderLevel'), r.str('unit'))}'),
                          trailing: Text(f.qty(r.numv('onHand'), r.str('unit')),
                              style: const TextStyle(color: Brand.danger, fontWeight: FontWeight.w700)),
                          onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                            builder: (_) => StockItemScreen(itemId: r.str('itemId'), title: r.str('name')),
                          )),
                        ),
                    ])),
              _LotSection(
                title: 'Expiring in 8 to 30 days',
                lots: d.list('expiringIn30'),
                color: Brand.graphiteSoft,
                empty: 'Nothing else expires this month',
              ),
            ],
          ),
        ),
      ),
    );
  }
}

Widget _card(Widget child) => Card(clipBehavior: Clip.antiAlias, child: child);

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value, required this.sub, required this.icon, this.onTap});
  final String label;
  final String value;
  final String sub;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, color: Brand.orange),
            const SizedBox(height: 10),
            Text(label, style: const TextStyle(color: Brand.graphiteSoft, fontSize: 13)),
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Brand.graphite)),
            ),
            Text(sub, style: const TextStyle(color: Brand.graphiteSoft, fontSize: 12)),
          ]),
        ),
      ),
    );
  }
}

class _LotSection extends StatelessWidget {
  const _LotSection({required this.title, required this.lots, required this.color, required this.empty, this.countLabel});
  final String title;
  final List<Json> lots;
  final Color color;
  final String empty;
  final String? countLabel;

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(title,
          trailing: countLabel == null
              ? null
              : Text(countLabel!, style: TextStyle(color: color, fontWeight: FontWeight.w700))),
      _card(lots.isEmpty
          ? EmptyView(empty, icon: Icons.check_circle_outline)
          : Column(children: [
              for (final b in lots)
                ListTile(
                  leading: Icon(Icons.event_busy, color: color),
                  title: Text(b.str('itemName')),
                  subtitle: Text('Lot ${b.str('lotNo')} · expires ${f.date(b.strOrNull('expiryDate'))}'),
                  trailing: Text(f.qty(b.numv('qty'), b.str('unit')), style: const TextStyle(fontWeight: FontWeight.w600)),
                ),
            ])),
    ]);
  }
}
