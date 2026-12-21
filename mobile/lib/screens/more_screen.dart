import 'package:material_ui/material_ui.dart';

import '../brand.dart';
import '../modules/general.dart';
import '../modules/inventory.dart';
import '../modules/masters.dart';
import '../modules/money.dart';
import '../modules/production.dart';
import '../modules/purchase.dart';
import '../modules/quality.dart';
import '../modules/sales.dart';
import '../native_channel.dart';
import '../widgets/common.dart';
import '../widgets/ui.dart';
import 'stock_screen.dart';

enum Access { all, ops, finance, management, superAdmin }

class _Entry {
  const _Entry(this.label, this.icon, this.screen, {this.access = Access.ops});
  final String label;
  final IconData icon;
  final Widget Function() screen;
  final Access access;
}

/// Every section of the web ERP, grouped like the web sidebar and filtered by role.
final List<(String, List<_Entry>)> erpSections = [
  ('Manufacturing', [
    _Entry('Brands', Icons.factory_outlined, () => const BrandsList(division: 'MANUFACTURING')),
    _Entry('Work orders', Icons.assignment_outlined, () => const WorkOrdersList()),
    _Entry('Production batches', Icons.layers_outlined, () => const ProductionBatchesList()),
    _Entry('Recipes', Icons.menu_book_outlined, () => const RecipesList(), access: Access.management),
  ]),
  ('Distribution', [
    _Entry('Brands', Icons.handshake_outlined, () => const BrandsList(division: 'DISTRIBUTION')),
  ]),
  ('Sales', [
    _Entry('Sales orders', Icons.shopping_cart_outlined, () => const SalesOrdersList()),
    _Entry('Samples & trials', Icons.science_outlined, () => const SalesOrdersList(samples: true)),
    _Entry('Counter sale', Icons.storefront_outlined, () => const CounterSaleForm()),
    _Entry('Invoices', Icons.receipt_long_outlined, () => const InvoicesList()),
  ]),
  ('Purchase', [
    _Entry('Purchase orders', Icons.local_shipping_outlined, () => const PurchaseOrdersList()),
    _Entry('Goods receipt', Icons.move_to_inbox_outlined, () => const GrnList()),
    _Entry('Supplier bills', Icons.request_quote_outlined, () => const SupplierBillsList(), access: Access.finance),
  ]),
  ('Inventory', [
    _Entry('Stock', Icons.inventory_2_outlined, () => const StockScreen()),
    _Entry('Batches', Icons.view_list_outlined, () => const BatchesList()),
    _Entry('Movements', Icons.swap_horiz, () => const StockMovesList()),
    _Entry('Adjust stock', Icons.tune, () => const AdjustStockScreen()),
  ]),
  ('Money', [
    _Entry('Payments', Icons.payments_outlined, () => const PaymentsList(), access: Access.finance),
    _Entry('Reports', Icons.bar_chart, () => const ReportsScreen(), access: Access.finance),
  ]),
  ('Quality', [
    _Entry('Complaints', Icons.report_problem_outlined, () => const ComplaintsList()),
    _Entry('SOPs', Icons.rule_folder_outlined, () => const DocumentsList(sops: true)),
    _Entry('Documents', Icons.folder_open_outlined, () => const DocumentsList(sops: false)),
    _Entry('Monthly focus', Icons.flag_outlined, () => const MonthlyReviewForm()),
  ]),
  ('Masters', [
    _Entry('Items', Icons.category_outlined, () => const ItemsList(), access: Access.all),
    _Entry('Parties', Icons.groups_outlined, () => const PartiesList(), access: Access.all),
    _Entry('Website catalog', Icons.language, () => const WebsiteCatalogList(), access: Access.management),
  ]),
  ('Setup', [
    _Entry('Company settings', Icons.business_outlined, () => const CompanySettingsScreen(), access: Access.superAdmin),
    _Entry('Costing markups', Icons.percent, () => const CostingDefaultsScreen(), access: Access.superAdmin),
    _Entry('Users', Icons.manage_accounts_outlined, () => const UsersList(), access: Access.superAdmin),
  ]),
];

bool _allowed(Access a, String role) => switch (a) {
      Access.all || Access.ops => true,
      Access.finance || Access.management => role == 'SUPER_ADMIN' || role == 'ADMIN',
      Access.superAdmin => role == 'SUPER_ADMIN',
    };

const _groupColors = <String, (Color, Color)>{
  'Manufacturing': (Brand.graphite, Brand.line),
  'Distribution': (Brand.blue, Brand.blueTint),
  'Sales': (Brand.orange, Brand.orangeTint),
  'Purchase': (Brand.blue, Brand.blueTint),
  'Inventory': (Brand.ok, Brand.okTint),
  'Money': (Brand.ok, Brand.okTint),
  'Quality': (Brand.danger, Brand.dangerTint),
  'Masters': (Brand.warning, Brand.warningTint),
  'Setup': (Brand.graphite, Brand.line),
};

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final session = SessionScope.of(context);
    final user = session.user;
    final role = user?.role ?? 'STAFF';
    void open(Widget Function() screen) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen()));
    final initial = (user?.name ?? '').trim().isEmpty ? '?' : user!.name.trim()[0].toUpperCase();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Menu'),
        actions: [
          IconButton(tooltip: 'Search', icon: const Icon(Icons.search), onPressed: () => open(() => const SearchScreen())),
          const SizedBox(width: 4),
        ],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              CircleAvatar(
                radius: 24,
                backgroundColor: Brand.orange,
                child: Text(initial, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(user?.name ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                  Text(user?.email ?? '', style: const TextStyle(color: Brand.graphiteSoft, fontSize: 13)),
                ]),
              ),
              if ((user?.roleLabel ?? '').isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(color: Brand.orangeTint, borderRadius: BorderRadius.circular(20)),
                  child: Text(user!.roleLabel, style: const TextStyle(color: Brand.orange, fontWeight: FontWeight.w700, fontSize: 12)),
                ),
            ]),
          ),
        ),
        for (final (group, entries) in erpSections)
          if (entries.any((e) => _allowed(e.access, role))) ...[
            SectionTitle(group),
            ActionGrid([
              for (final e in entries.where((e) => _allowed(e.access, role)))
                ActionTile(
                  label: e.label,
                  icon: e.icon,
                  color: (_groupColors[group] ?? (Brand.orange, Brand.orangeTint)).$1,
                  tint: (_groupColors[group] ?? (Brand.orange, Brand.orangeTint)).$2,
                  onTap: () => open(e.screen),
                ),
            ]),
          ],
        const SectionTitle('App'),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(children: [
            ListTile(
              leading: const TintIcon(Icons.help_outline, size: 36),
              title: const Text('Help'),
              subtitle: const Text('The user manual, step by step'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => open(() => const HelpScreen()),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const TintIcon(Icons.open_in_browser, color: Brand.blue, tint: Brand.blueTint, size: 36),
              title: const Text('Open the web ERP'),
              subtitle: const Text('Product images and translations are edited there'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => NativeChannel.openExternal(Brand.erpWeb.toString()),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const TintIcon(Icons.logout, color: Brand.danger, tint: Brand.dangerTint, size: 36),
              title: const Text('Sign out', style: TextStyle(color: Brand.danger, fontWeight: FontWeight.w600)),
              onTap: () async {
                final ok = await showDialog<bool>(
                  context: context,
                  builder: (context) => AlertDialog(
                    title: const Text('Sign out?'),
                    content: const Text('You will need your email and password to sign in again.'),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Stay')),
                      FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Sign out')),
                    ],
                  ),
                );
                if (ok == true) session.signOut();
              },
            ),
          ]),
        ),
        const SizedBox(height: 12),
        const Center(child: Text('Yatharth ERP · Android', style: TextStyle(color: Brand.graphiteSoft, fontSize: 12))),
      ]),
    );
  }
}
