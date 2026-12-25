import 'package:material_ui/material_ui.dart';

import '../api/session.dart';
import '../brand.dart';
import '../modules/common.dart';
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

typedef MenuRule = bool Function(ErpUser u);

class MenuEntry {
  const MenuEntry(this.label, this.icon, this.screen, this.rule);
  final String label;
  final IconData icon;
  final Widget Function() screen;

  /// Same rule as the web menu (src/components/nav-items.ts): roles, or a section for limited staff.
  final MenuRule rule;
}

bool _view(ErpUser u, List<String> roles, String area) => u.allowed(roles, view: [area]);
bool _edit(ErpUser u, List<String> roles, String area) => u.allowed(roles, edit: [area]);

/// Every section of the web ERP, grouped like the web sidebar and filtered by each person's access.
final List<(String, List<MenuEntry>)> erpSections = [
  ('Manufacturing', [
    MenuEntry('Brands', Icons.factory_outlined, () => const BrandsList(division: 'MANUFACTURING'), (u) => _view(u, kOps, 'reports')),
    MenuEntry('Work orders', Icons.assignment_outlined, () => const WorkOrdersList(), (u) => _view(u, kOps, 'production')),
    MenuEntry('Production batches', Icons.layers_outlined, () => const ProductionBatchesList(), (u) => _view(u, kOps, 'production')),
    MenuEntry('Recipes', Icons.menu_book_outlined, () => const RecipesList(), (u) => _view(u, kManagement, 'recipes')),
  ]),
  ('Distribution', [
    MenuEntry('Brands', Icons.handshake_outlined, () => const BrandsList(division: 'DISTRIBUTION'), (u) => _view(u, kOps, 'reports')),
  ]),
  ('Sales', [
    MenuEntry('Sales orders', Icons.shopping_cart_outlined, () => const SalesOrdersList(), (u) => _view(u, kOps, 'sales')),
    MenuEntry('Samples & trials', Icons.science_outlined, () => const SalesOrdersList(samples: true), (u) => _view(u, kOps, 'sales')),
    MenuEntry('Counter sale', Icons.storefront_outlined, () => const CounterSaleForm(), (u) => _edit(u, kOps, 'sales')),
    MenuEntry('Invoices', Icons.receipt_long_outlined, () => const InvoicesList(), (u) => _view(u, kOps, 'sales')),
  ]),
  ('Purchase', [
    MenuEntry('Purchase orders', Icons.local_shipping_outlined, () => const PurchaseOrdersList(), (u) => _view(u, kOps, 'purchase')),
    MenuEntry('Goods receipt', Icons.move_to_inbox_outlined, () => const GrnList(), (u) => _view(u, kOps, 'purchase')),
    MenuEntry('Supplier bills', Icons.request_quote_outlined, () => const SupplierBillsList(), (u) => _view(u, kFinance, 'money')),
  ]),
  ('Inventory', [
    MenuEntry('Stock', Icons.inventory_2_outlined, () => const StockScreen(), (u) => _view(u, kOps, 'inventory')),
    MenuEntry('Batches', Icons.view_list_outlined, () => const BatchesList(), (u) => _view(u, kOps, 'inventory')),
    MenuEntry('Movements', Icons.swap_horiz, () => const StockMovesList(), (u) => _view(u, kOps, 'inventory')),
    MenuEntry('Adjust stock', Icons.tune, () => const AdjustStockScreen(), (u) => _edit(u, kOps, 'inventory')),
  ]),
  ('Money', [
    MenuEntry('Payments', Icons.payments_outlined, () => const PaymentsList(), (u) => _view(u, kFinance, 'money')),
    MenuEntry('Reports', Icons.bar_chart, () => const ReportsScreen(), (u) => _view(u, kFinance, 'reports')),
  ]),
  ('Quality', [
    MenuEntry('Complaints', Icons.report_problem_outlined, () => const ComplaintsList(), (u) => _view(u, kOps, 'quality')),
    MenuEntry('SOPs', Icons.rule_folder_outlined, () => const DocumentsList(sops: true), (u) => _view(u, kOps, 'quality')),
    MenuEntry('Documents', Icons.folder_open_outlined, () => const DocumentsList(sops: false), (u) => _view(u, kOps, 'quality')),
    // Saved by an action open to Staff and above only.
    MenuEntry('Monthly focus', Icons.flag_outlined, () => const MonthlyReviewForm(), (u) => u.allowed(kOps)),
  ]),
  ('Masters', [
    MenuEntry('Items', Icons.category_outlined, () => const ItemsList(), (u) => _view(u, kAllRoles, 'masters')),
    MenuEntry('Parties', Icons.groups_outlined, () => const PartiesList(), (u) => _view(u, kAllRoles, 'masters')),
    // The app reads the catalog through the item list, so limited staff also need Items & parties.
    MenuEntry('Website catalog', Icons.language, () => const WebsiteCatalogList(),
        (u) => _view(u, kManagement, 'catalog') && (!u.isLimited || u.canView('masters'))),
  ]),
  ('Setup', [
    MenuEntry('Company settings', Icons.business_outlined, () => const CompanySettingsScreen(), (u) => u.isSuperAdmin),
    MenuEntry('Costing markups', Icons.percent, () => const CostingDefaultsScreen(), (u) => u.isSuperAdmin),
    MenuEntry('Users', Icons.manage_accounts_outlined, () => const UsersList(), (u) => u.isSuperAdmin),
  ]),
];

/// One menu entry as a tile that opens its screen.
Widget menuTile(BuildContext context, MenuEntry e, {required String group}) {
  final colors = _groupColors[group] ?? (Brand.orange, Brand.orangeTint);
  return ActionTile(
    label: e.label,
    icon: e.icon,
    color: colors.$1,
    tint: colors.$2,
    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => e.screen())),
  );
}

/// Menu groups this person can open, each with its entries.
List<(String, List<MenuEntry>)> sectionsFor(ErpUser u) => [
      for (final (group, entries) in erpSections)
        if (entries.any((e) => e.rule(u))) (group, entries.where((e) => e.rule(u)).toList()),
    ];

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
    final groups = sectionsFor(me(context));
    void open(Widget Function() screen) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen()));
    final initial = (user?.name ?? '').trim().isEmpty ? '?' : user!.name.trim()[0].toUpperCase();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Menu'),
        actions: [
          if (canView(context, 'sales') || canView(context, 'masters'))
          IconButton(tooltip: 'Search', icon: const Icon(Icons.search), onPressed: () => open(() => const SearchScreen())),
          const SizedBox(width: 4),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: session.refreshAccess,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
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
        if (groups.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(20),
              child: Text('No sections are open to you yet. Ask your Super Admin to open the ones you need.',
                  textAlign: TextAlign.center, style: TextStyle(color: Brand.graphiteSoft)),
            ),
          ),
        for (final (group, entries) in groups) ...[
          SectionTitle(group),
          ActionGrid([for (final e in entries) menuTile(context, e, group: group)]),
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
      ),
    );
  }
}
