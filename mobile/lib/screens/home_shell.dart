import 'package:material_ui/material_ui.dart';

import 'dashboard_screen.dart';
import 'more_screen.dart';
import 'sales_orders_screen.dart';
import 'stock_screen.dart';

/// Bottom navigation: Home, Sales, Stock, More.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  /// Tabs are built the first time they are opened, so launch loads only Home.
  final _opened = <int>{0};

  void _go(int i) => setState(() {
        _index = i;
        _opened.add(i);
      });

  @override
  Widget build(BuildContext context) {
    final pages = [
      DashboardScreen(onOpenStock: () => _go(2), onOpenSales: () => _go(1)),
      const SalesOrdersScreen(),
      const StockScreen(),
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
            NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Home'),
            NavigationDestination(
                icon: Icon(Icons.shopping_cart_outlined), selectedIcon: Icon(Icons.shopping_cart), label: 'Sales'),
            NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Stock'),
            NavigationDestination(icon: Icon(Icons.menu), label: 'More'),
          ],
        ),
      ),
    );
  }
}
