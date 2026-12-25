import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:yatharth_erp/api/api_client.dart';
import 'package:yatharth_erp/api/session.dart';
import 'package:yatharth_erp/brand.dart';
import 'package:yatharth_erp/modules/masters.dart';
import 'package:yatharth_erp/modules/money.dart';
import 'package:yatharth_erp/modules/sales.dart';
import 'package:yatharth_erp/screens/home_shell.dart';
import 'package:yatharth_erp/screens/inventory_screen.dart';
import 'package:yatharth_erp/screens/more_screen.dart';
import 'package:yatharth_erp/widgets/common.dart';

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json; charset=utf-8'});

/// GET /me answers for the three kinds of account, shaped like the live ERP's.
Map<String, Object?> _me(String role, Map<String, String?> sections, {bool delete = false}) => {
      'user': {'id': 'u-$role', 'name': 'Asha Patil', 'email': 'asha@example.com', 'role': role, 'roleLabel': role},
      'can': {'ops': role != 'LIMITED', 'finance': false, 'management': false, 'cancel': role != 'LIMITED', 'delete': delete},
      'sections': sections,
    };

final _fullAdmin = _me('SUPER_ADMIN', {
  'sales': 'edit',
  'purchase': 'edit',
  'inventory': 'edit',
  'production': 'edit',
  'quality': 'edit',
  'masters': 'edit',
  'recipes': 'edit',
  'catalog': 'edit',
  'money': 'edit',
  'reports': 'view',
}, delete: true);

/// Limited staff who may look at sales and stock but change nothing.
final _viewOnly = _me('LIMITED', {
  'sales': 'view',
  'purchase': null,
  'inventory': 'view',
  'production': null,
  'quality': null,
  'masters': null,
  'recipes': null,
  'catalog': null,
  'money': null,
  'reports': null,
});

/// Limited staff who take sales orders and complaints, and may look at stock.
final _partEdit = _me('LIMITED', {
  'sales': 'edit',
  'inventory': 'view',
  'quality': 'edit',
});

final _overview = {
  'overview': {
    'monthLabel': 'Dec 2026',
    'revenue': {'value': 500000, 'change': 12},
    'orders': {'value': 40, 'change': -5},
    'customers': {'value': 25, 'newThisMonth': 3},
    'sales': {'month': 590000, 'today': 12000, 'total': 4000000},
    'months': <Object>[],
    'production': {'completed': 3, 'inProgress': 1, 'planned': 2},
    'topProducts': <Object>[],
    'split': {'manufacturing': 0, 'distribution': 0},
  },
  'kpis': {'receivables': 80000, 'overdue': <Object>[]},
};

final _order = {
  'id': 'so1',
  'number': 'SO-0001',
  'kind': 'COMMERCIAL',
  'channel': 'B2B',
  'status': 'DRAFT',
  'date': '2026-12-20T18:30:00.000Z',
  'customer': {'name': 'Hotel Sunrise', 'phone': '', 'city': 'Mumbai', 'gstin': ''},
  'lines': <Object>[],
  'invoices': <Object>[],
};

/// A fake ERP that answers like the live API, for the account in [me].
MockClient _erp(Map<String, Object?> me, {List<String>? asked}) => MockClient((req) async {
      final path = req.url.path.replaceFirst('/api/mobile/v1', '');
      asked?.add(path);
      if (path == '/me') return _json(me);
      if (path == '/dashboard') {
        return _json({
          'todaySales': 125000,
          'todayInvoiceCount': 3,
          'todayProductionQty': 0,
          'todayProductionCount': 0,
          'lowStock': [
            {'itemId': 'i1', 'name': 'Veg patty 90g', 'unit': 'pcs', 'onHand': 40, 'reorderLevel': 100},
          ],
          'expired': <Object>[],
          'expiredCount': 0,
          'expiringIn7': <Object>[],
          'expiringIn30': <Object>[],
        });
      }
      if (path == '/reports') return _json(_overview);
      if (path == '/stock') return _json({'items': <Object>[]});
      if (path == '/r/salesOrders/so1') return _json({'row': _order});
      if (path == '/r/payments/p1') {
        return _json({
          'row': {
            'id': 'p1',
            'number': 'PAY-0001',
            'direction': 'IN',
            'mode': 'UPI',
            'amount': 1000,
            'date': '2026-12-20T18:30:00.000Z',
            'party': {'name': 'Hotel Sunrise'},
            'allocations': <Object>[],
          },
        });
      }
      return _json({'total': 0, 'hasMore': false, 'rows': <Object>[]});
    });

Future<Session> _signedIn(Map<String, Object?> me, {List<String>? asked}) async {
  final s = Session(api: ApiClient(client: _erp(me, asked: asked)), store: MemoryTokenStore()..value = 'tok');
  await s.restore();
  return s;
}

Widget _app(Session s, Widget home) => SessionScope(session: s, child: MaterialApp(theme: Brand.theme(), home: home));

void _tall(WidgetTester tester) {
  tester.view.physicalSize = const Size(1080, 7000);
  tester.view.devicePixelRatio = 2.5;
  addTearDown(tester.view.reset);
}

/// Labels of the bottom navigation, in order.
List<String> _tabs(WidgetTester tester) =>
    [for (final d in tester.widgetList<NavigationDestination>(find.byType(NavigationDestination))) d.label];

void main() {
  group('reading GET /me', () {
    test('sections, cancel and delete come from the ERP', () async {
      final admin = (await _signedIn(_fullAdmin)).user!;
      expect(admin.canEdit('money'), isTrue);
      expect(admin.canDelete, isTrue);
      expect(admin.allowed(kSuperAdminOnly), isTrue);

      final viewer = (await _signedIn(_viewOnly)).user!;
      expect(viewer.isLimited, isTrue);
      expect(viewer.canView('sales'), isTrue);
      expect(viewer.canEdit('sales'), isFalse);
      expect(viewer.canView('purchase'), isFalse);
      expect(viewer.canCancel, isFalse);
      expect(viewer.canDelete, isFalse);
      // The ERP's rule: limited staff pass on a section, never on a role list alone.
      expect(viewer.allowed(kOps), isFalse);
      expect(viewer.allowed(kOps, view: ['sales']), isTrue);
      expect(viewer.allowed(kOps, edit: ['sales']), isFalse);
    });

    test('an older ERP without sections falls back to the role', () {
      final staff = ErpUser.fromMe({
        'user': {'id': 'u1', 'name': 'A', 'email': 'a@x.in', 'role': 'STAFF', 'roleLabel': 'Staff'},
      });
      expect(staff.canEdit('sales'), isTrue);
      expect(staff.canView('masters'), isTrue);
      expect(staff.canEdit('masters'), isFalse);
      expect(staff.canView('money'), isFalse);
      expect(staff.canCancel, isTrue);
      expect(staff.canDelete, isFalse);
    });

    test('opening offline keeps the sections from last time', () async {
      final store = MemoryTokenStore()..value = 'tok';
      await Session(api: ApiClient(client: _erp(_partEdit)), store: store).restore();
      expect(store.profile, isNotNull);
      final offline = Session(
        api: ApiClient(client: MockClient((_) async => throw http.ClientException('offline'))),
        store: store,
      );
      await offline.restore();
      expect(offline.state, SessionState.signedIn);
      expect(offline.user!.canEdit('quality'), isTrue);
      expect(offline.user!.canView('money'), isFalse);
    });
  });

  group('full admin', () {
    testWidgets('sees every tab, shortcut and business figure', (tester) async {
      _tall(tester);
      final s = await _signedIn(_fullAdmin);
      await tester.pumpWidget(_app(s, const HomeShell()));
      await tester.pumpAndSettle();
      expect(_tabs(tester), ['Home', 'Sales', 'Inventory', 'Menu']);
      expect(find.textContaining('Revenue in Dec 2026'), findsOneWidget);
      for (final label in ['New order', 'Counter sale', 'Receive goods', 'Work order', 'Adjust stock', 'Payment', 'Complaint']) {
        expect(find.text(label), findsOneWidget, reason: label);
      }
      expect(find.text('Stock alerts'), findsOneWidget);
      expect(find.text('Open to you'), findsNothing);
      expect(find.byTooltip('Search'), findsOneWidget);
    });

    testWidgets('menu shows setup; order and payment show cancel and void', (tester) async {
      _tall(tester);
      final s = await _signedIn(_fullAdmin);
      await tester.pumpWidget(_app(s, const MoreScreen()));
      await tester.pumpAndSettle();
      for (final label in ['Payments', 'Reports', 'Recipes', 'Users', 'Adjust stock']) {
        expect(find.text(label), findsOneWidget, reason: label);
      }

      await tester.pumpWidget(_app(s, const SalesOrderDetail(id: 'so1')));
      await tester.pumpAndSettle();
      expect(find.text('Confirm order'), findsOneWidget);
      expect(find.text('Cancel order'), findsOneWidget);

      await tester.pumpWidget(_app(s, const PaymentDetail(id: 'p1')));
      await tester.pumpAndSettle();
      expect(find.text('Void payment'), findsOneWidget);
    });

    testWidgets('inventory offers stock actions', (tester) async {
      _tall(tester);
      final s = await _signedIn(_fullAdmin);
      await tester.pumpWidget(_app(s, InventoryScreen(request: ValueNotifier(null))));
      await tester.pumpAndSettle();
      expect(find.text('Adjust stock'), findsOneWidget);
      expect(find.text('Record waste'), findsOneWidget);
      expect(find.text('Receive goods'), findsOneWidget);
    });
  });

  group('view-only limited staff', () {
    testWidgets('Home shows their sections, no shortcuts and no business figures', (tester) async {
      _tall(tester);
      final asked = <String>[];
      final s = await _signedIn(_viewOnly, asked: asked);
      await tester.pumpWidget(_app(s, const HomeShell()));
      await tester.pumpAndSettle();
      expect(_tabs(tester), ['Home', 'Sales', 'Inventory', 'Menu']);
      expect(asked, isNot(contains('/reports')), reason: 'Reports are not open to them');
      for (final label in ['New order', 'Counter sale', 'Receive goods', 'Work order', 'Adjust stock', 'Payment', 'Complaint']) {
        expect(find.text(label), findsNothing, reason: label);
      }
      expect(find.text("Today's sales"), findsOneWidget);
      expect(find.text("Today's production"), findsNothing);
      expect(find.text('Stock alerts'), findsOneWidget);
      expect(find.text('Open to you'), findsOneWidget);
      expect(find.text('Sales orders'), findsOneWidget);
      expect(find.text('Batches'), findsOneWidget);
    });

    testWidgets('menu lists only sales and stock; no add, cancel or stock actions', (tester) async {
      _tall(tester);
      final s = await _signedIn(_viewOnly);
      await tester.pumpWidget(_app(s, const MoreScreen()));
      await tester.pumpAndSettle();
      expect(find.text('Invoices'), findsOneWidget);
      expect(find.text('Stock'), findsOneWidget);
      for (final label in ['Counter sale', 'Adjust stock', 'Purchase orders', 'Work orders', 'Payments', 'Complaints', 'Items', 'Users', 'Monthly focus']) {
        expect(find.text(label), findsNothing, reason: label);
      }

      await tester.pumpWidget(_app(s, const SalesOrdersList()));
      await tester.pumpAndSettle();
      expect(find.byType(FloatingActionButton), findsNothing);

      await tester.pumpWidget(_app(s, const SalesOrderDetail(id: 'so1')));
      await tester.pumpAndSettle();
      expect(find.text('Hotel Sunrise'), findsOneWidget);
      expect(find.text('Confirm order'), findsNothing);
      expect(find.text('Edit'), findsNothing);
      expect(find.text('Cancel order'), findsNothing);

      await tester.pumpWidget(_app(s, InventoryScreen(request: ValueNotifier(null))));
      await tester.pumpAndSettle();
      expect(find.text('Adjust stock'), findsNothing);
      expect(find.text('Record waste'), findsNothing);
      expect(find.text('Purchase orders'), findsNothing);
    });

    testWidgets('someone with no Inventory gets no Inventory tab', (tester) async {
      _tall(tester);
      final s = await _signedIn(_me('LIMITED', {'quality': 'view'}));
      await tester.pumpWidget(_app(s, const HomeShell()));
      await tester.pumpAndSettle();
      expect(_tabs(tester), ['Home', 'Menu']);
      expect(find.text('Stock alerts'), findsNothing);
      expect(find.byTooltip('Search'), findsNothing);
      expect(find.text('Complaints'), findsOneWidget);
    });
  });

  group('limited staff who edit some sections', () {
    testWidgets('get the shortcuts and buttons of those sections only', (tester) async {
      _tall(tester);
      final s = await _signedIn(_partEdit);
      await tester.pumpWidget(_app(s, const HomeShell()));
      await tester.pumpAndSettle();
      expect(_tabs(tester), ['Home', 'Sales', 'Inventory', 'Menu']);
      for (final label in ['New order', 'Complaint']) {
        expect(find.text(label), findsOneWidget, reason: label);
      }
      // A shortcut, and a tile under "Open to you".
      expect(find.text('Counter sale'), findsNWidgets(2));
      for (final label in ['Receive goods', 'Work order', 'Adjust stock', 'Payment']) {
        expect(find.text(label), findsNothing, reason: label);
      }

      await tester.pumpWidget(_app(s, const SalesOrdersList()));
      await tester.pumpAndSettle();
      expect(find.text('New order'), findsOneWidget);

      await tester.pumpWidget(_app(s, const SalesOrderDetail(id: 'so1')));
      await tester.pumpAndSettle();
      expect(find.text('Confirm order'), findsOneWidget);
      expect(find.text('Edit'), findsOneWidget);
      // Cancelling stays with Staff, Admin and Super Admin.
      expect(find.text('Cancel order'), findsNothing);
    });
  });

  testWidgets('user form asks for sections only for limited staff, and sends them', (tester) async {
    _tall(tester);
    final sent = <Map<String, dynamic>>[];
    final s = Session(
      api: ApiClient(client: MockClient((req) async {
        if (req.url.path.endsWith('/me')) return _json(_fullAdmin);
        if (req.url.path.endsWith('/actions/createUser')) {
          sent.add(jsonDecode(req.body) as Map<String, dynamic>);
          return _json({'ok': true});
        }
        return _json({'error': 'nope'}, 404);
      })),
      store: MemoryTokenStore()..value = 'tok',
    );
    await s.restore();
    await tester.pumpWidget(_app(s, const UserForm()));
    await tester.pumpAndSettle();
    expect(find.text('Bills & payments'), findsNothing);

    await tester.tap(find.text('Staff'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Limited staff').last);
    await tester.pumpAndSettle();
    expect(find.text('Bills & payments'), findsOneWidget);
    expect(find.text('Reports'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Name *'), 'Ravi');
    await tester.enterText(find.widgetWithText(TextField, 'Email *'), 'ravi@example.com');
    await tester.enterText(find.widgetWithText(TextField, 'Password *'), 'longpassword');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(sent, isEmpty, reason: 'at least one section is needed');
    expect(find.text('Choose at least one section this person can open.'), findsOneWidget);

    // Open Sales for editing.
    await tester.tap(find.text('No access').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add & edit').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    final fields = sent.single['fields'] as Map<String, dynamic>;
    expect(fields['role'], 'LIMITED');
    expect(fields['access.sales'], 'edit');
    expect(fields['access.money'], 'none');
    expect(fields.keys.where((k) => k.startsWith('access.')).length, kAreas.length);
  });
}
