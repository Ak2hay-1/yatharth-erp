import 'package:material_ui/material_ui.dart';

import '../modules/common.dart';
import '../modules/sales.dart';
import '../widgets/common.dart';
import 'dashboard_screen.dart';
import 'inventory_screen.dart';
import 'more_screen.dart';

enum _Tab { home, sales, inventory, menu }

/// Bottom navigation: Home, Sales, Inventory, Menu. Sales and Inventory show only for people who can open them.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> with WidgetsBindingObserver {
  _Tab _tab = _Tab.home;
  final _inventory = ValueNotifier<InventoryView?>(null);

  /// Tabs are built the first time they are opened, so launch loads only Home.
  final _opened = <_Tab>{_Tab.home};

  void _go(_Tab t) => setState(() {
        _tab = t;
        _opened.add(t);
      });

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // The Super Admin may have changed this person's sections while the app was in the background.
    if (state == AppLifecycleState.resumed) SessionScope.of(context).refreshAccess();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _inventory.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tabs = [
      _Tab.home,
      if (canView(context, 'sales')) _Tab.sales,
      if (canView(context, 'inventory')) _Tab.inventory,
      _Tab.menu,
    ];
    final current = tabs.contains(_tab) ? _tab : _Tab.home;
    Widget page(_Tab t) => switch (t) {
          _Tab.home => DashboardScreen(
              onOpenSales: tabs.contains(_Tab.sales) ? () => _go(_Tab.sales) : null,
              onOpenInventory: tabs.contains(_Tab.inventory)
                  ? (view) {
                      _inventory.value = view;
                      _go(_Tab.inventory);
                    }
                  : null,
            ),
          _Tab.sales => const SalesOrdersList(),
          _Tab.inventory => InventoryScreen(request: _inventory),
          _Tab.menu => const MoreScreen(),
        };
    const destinations = {
      _Tab.home: NavigationDestination(icon: Icon(Icons.space_dashboard_outlined), selectedIcon: Icon(Icons.space_dashboard), label: 'Home'),
      _Tab.sales: NavigationDestination(icon: Icon(Icons.shopping_cart_outlined), selectedIcon: Icon(Icons.shopping_cart), label: 'Sales'),
      _Tab.inventory: NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Inventory'),
      _Tab.menu: NavigationDestination(icon: Icon(Icons.apps_outlined), selectedIcon: Icon(Icons.apps), label: 'Menu'),
    };
    return PopScope(
      canPop: current == _Tab.home,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _go(_Tab.home);
      },
      child: Scaffold(
        body: IndexedStack(
          index: tabs.indexOf(current),
          children: [
            for (final t in tabs) KeyedSubtree(key: ValueKey(t), child: _opened.contains(t) ? page(t) : const SizedBox.shrink()),
          ],
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: tabs.indexOf(current),
          onDestinationSelected: (i) => _go(tabs[i]),
          destinations: [for (final t in tabs) destinations[t]!],
        ),
      ),
    );
  }
}
