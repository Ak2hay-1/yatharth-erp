import 'package:material_ui/material_ui.dart';

import '../modules/sales.dart';
import 'dashboard_screen.dart';
import 'inventory_screen.dart';
import 'more_screen.dart';

/// Bottom navigation: Home, Sales, Inventory, Menu.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  final _inventory = ValueNotifier<InventoryView?>(null);

  /// Tabs are built the first time they are opened, so launch loads only Home.
  final _opened = <int>{0};

  void _go(int i) => setState(() {
        _index = i;
        _opened.add(i);
      });

  @override
  void dispose() {
    _inventory.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      DashboardScreen(
        onOpenSales: () => _go(1),
        onOpenInventory: (view) {
          _inventory.value = view;
          _go(2);
        },
      ),
      const SalesOrdersList(),
      InventoryScreen(request: _inventory),
      const MoreScreen(),
    ];
    return PopScope(
      canPop: _index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _go(0);
      },
      child: Scaffold(
        body: IndexedStack(
          index: _index,
          children: [for (var i = 0; i < pages.length; i++) _opened.contains(i) ? pages[i] : const SizedBox.shrink()],
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _index,
          onDestinationSelected: _go,
          destinations: const [
            NavigationDestination(icon: Icon(Icons.space_dashboard_outlined), selectedIcon: Icon(Icons.space_dashboard), label: 'Home'),
            NavigationDestination(icon: Icon(Icons.shopping_cart_outlined), selectedIcon: Icon(Icons.shopping_cart), label: 'Sales'),
            NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Inventory'),
            NavigationDestination(icon: Icon(Icons.apps_outlined), selectedIcon: Icon(Icons.apps), label: 'Menu'),
          ],
        ),
      ),
    );
  }
}
