// Renders app screens with sample data to PNGs for a visual check (not part of CI).
// Run: flutter test tool/screens/render_test.dart --update-goldens
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:yatharth_erp/api/api_client.dart';
import 'package:yatharth_erp/api/session.dart';
import 'package:yatharth_erp/main.dart';

const _fonts = '/tmp/fl/flutter/bin/cache/artifacts/material_fonts';

Future<void> _loadFonts() async {
  final roboto = FontLoader('Roboto');
  for (final w in ['Regular', 'Medium', 'Bold', 'Black', 'Light']) {
    roboto.addFont(Future.value(ByteData.view(File('$_fonts/Roboto-$w.ttf').readAsBytesSync().buffer)));
  }
  await roboto.load();
  // Text styles without a font family use the test default font; give it Roboto too, as on a phone.
  final fallback = FontLoader('FlutterTest');
  for (final w in ['Regular', 'Medium', 'Bold', 'Black']) {
    fallback.addFont(Future.value(ByteData.view(File('$_fonts/Roboto-$w.ttf').readAsBytesSync().buffer)));
  }
  await fallback.load();
  final icons = FontLoader('MaterialIcons')
    ..addFont(Future.value(ByteData.view(File('$_fonts/MaterialIcons-Regular.otf').readAsBytesSync().buffer)));
  await icons.load();
}

http.Response _j(Object b) => http.Response(jsonEncode(b), 200, headers: {'content-type': 'application/json; charset=utf-8'});

String _d(int daysFromNow) => DateTime.now().toUtc().add(Duration(days: daysFromNow)).toIso8601String();

final _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// The signed-in account for the next shot; null is the Super Admin.
Object? _account;

/// Limited staff who take orders and complaints and may look at stock.
final _limited = {
  'user': {'id': 'u2', 'name': 'Ravi Shinde', 'email': 'ravi@yatharthafoods.in', 'role': 'LIMITED', 'roleLabel': 'Limited staff'},
  'can': {'cancel': false, 'delete': false},
  'sections': {'sales': 'edit', 'inventory': 'view', 'quality': 'edit'},
};

Object _route(String path, Map<String, String> q) {
  switch (path) {
    case '/me':
      return _account ??
          {'user': {'id': 'u1', 'name': 'Akshay Patil', 'email': 'owner@yatharthafoods.in', 'role': 'SUPER_ADMIN', 'roleLabel': 'Super Admin'}};
    case '/dashboard':
      return {
        'todaySales': 48250,
        'todayInvoiceCount': 6,
        'todayProductionQty': 1840,
        'todayProductionCount': 3,
        'lowStock': [
          {'itemId': 'i1', 'name': 'Breadcrumb (panko)', 'unit': 'kg', 'onHand': 18, 'reorderLevel': 50},
          {'itemId': 'i2', 'name': 'Patty box 12 pcs', 'unit': 'pcs', 'onHand': 140, 'reorderLevel': 500},
        ],
        'expired': [],
        'expiredCount': 1,
        'expiringIn7': [
          {'id': 'b1', 'lotNo': 'VP90-1203', 'qty': 240, 'unit': 'pcs', 'itemName': 'Veg patty 90 g', 'expiryDate': _d(4)},
          {'id': 'b2', 'lotNo': 'CP110-1201', 'qty': 96, 'unit': 'pcs', 'itemName': 'Chicken patty 110 g', 'expiryDate': _d(6)},
        ],
        'expiringIn30': [],
      };
    case '/reports':
      return {
        'overview': {
          'monthLabel': 'Dec',
          'revenue': {'value': 684300, 'change': 12.4},
          'orders': {'value': 58, 'change': -3.1},
          'customers': {'value': 41, 'newThisMonth': 5, 'change': 25},
          'sales': {'total': 5420000, 'month': 684300, 'today': 48250, 'change': 12.4},
          'months': [
            for (var i = 0; i < 12; i++)
              {'key': 'm$i', 'label': _months[i], 'invoiced': 300000 + i * 32000 + (i % 3) * 25000, 'collected': 260000 + i * 30000 + (i % 2) * 20000},
          ],
          'production': {'completed': 14, 'inProgress': 3, 'planned': 2},
          'topProducts': [
            {'item': {'name': 'Veg patty 90 g', 'unit': 'pcs'}, 'qty': 4200, 'value': 210000},
            {'item': {'name': 'Chicken patty 110 g', 'unit': 'pcs'}, 'qty': 2100, 'value': 168000},
            {'item': {'name': 'Paneer cheese patty 80 g', 'unit': 'pcs'}, 'qty': 1800, 'value': 99000},
          ],
          'split': {'manufacturing': 477000, 'distribution': 207300},
        },
        'kpis': {
          'monthKey': '2026-12',
          'receivables': 182500,
          'overdue': [
            {'id': 'v1', 'number': 'INV-0412', 'customer': 'Hotel Sunrise', 'due': 38500, 'dueDate': _d(-9)},
            {'id': 'v2', 'number': 'INV-0398', 'customer': 'Cafe Brew', 'due': 12200, 'dueDate': _d(-4)},
          ],
          'topContribution': [],
          'discontinue': [],
          'noReorder': [],
        },
      };
    case '/stock':
      return {
        'items': [
          {'id': 'i3', 'sku': 'VP90', 'name': 'Veg patty 90 g', 'type': 'FINISHED', 'unit': 'pcs', 'reorderLevel': 1000, 'onHand': 3240, 'nearestExpiry': _d(4), 'low': false},
          {'id': 'i4', 'sku': 'CP110', 'name': 'Chicken patty 110 g', 'type': 'FINISHED', 'unit': 'pcs', 'reorderLevel': 800, 'onHand': 960, 'nearestExpiry': _d(6), 'low': false},
          {'id': 'i1', 'sku': 'RM-PANKO', 'name': 'Breadcrumb (panko)', 'type': 'RAW', 'unit': 'kg', 'reorderLevel': 50, 'onHand': 18, 'nearestExpiry': _d(60), 'low': true},
          {'id': 'i5', 'sku': 'RM-POT', 'name': 'Potato', 'type': 'RAW', 'unit': 'kg', 'reorderLevel': 200, 'onHand': 640, 'nearestExpiry': _d(12), 'low': false},
          {'id': 'i2', 'sku': 'PK-BOX12', 'name': 'Patty box 12 pcs', 'type': 'PACKING', 'unit': 'pcs', 'reorderLevel': 500, 'onHand': 140, 'nearestExpiry': null, 'low': true},
          {'id': 'i6', 'sku': 'TR-FRIES', 'name': 'Frozen fries 2.5 kg', 'type': 'TRADED', 'unit': 'pack', 'reorderLevel': 40, 'onHand': 72, 'nearestExpiry': _d(120), 'low': false},
        ],
      };
    case '/r/salesOrders':
      return {
        'total': 3,
        'hasMore': false,
        'rows': [
          {'id': 's1', 'number': 'SO-0241', 'kind': 'COMMERCIAL', 'status': 'CONFIRMED', 'date': _d(0), 'customer': {'name': 'Hotel Sunrise'}, 'lines': [{'qty': 400, 'rate': 52}]},
          {'id': 's2', 'number': 'SO-0240', 'kind': 'SAMPLE', 'status': 'DRAFT', 'date': _d(-1), 'customer': {'name': 'Burger Junction'}, 'lines': [{'qty': 24, 'rate': 0}]},
          {'id': 's3', 'number': 'SO-0238', 'kind': 'COMMERCIAL', 'status': 'COMPLETED', 'date': _d(-2), 'customer': {'name': 'Cafe Brew'}, 'lines': [{'qty': 240, 'rate': 61}]},
        ],
      };
    default:
      return {'total': 0, 'hasMore': false, 'rows': []};
  }
}

Future<void> _shot(WidgetTester tester, String name, {double height = 873, Future<void> Function()? before}) async {
  debugDisableShadows = false; // draw real shadows, as on a phone
  tester.view.devicePixelRatio = 2.75;
  tester.view.physicalSize = Size(393 * 2.75, height * 2.75);
  final client = MockClient((req) async => _j(_route(req.url.path.replaceFirst('/api/mobile/v1', ''), req.url.queryParameters)));
  final session = Session(api: ApiClient(client: client), store: MemoryTokenStore()..value = 'tok');
  await session.restore();
  await tester.pumpWidget(YatharthErpApp(session: session));
  await tester.pumpAndSettle();
  if (before != null) await before();
  await tester.pumpAndSettle();
  await expectLater(find.byType(MaterialApp), matchesGoldenFile('out/$name.png'));
  tester.view.reset();
  debugDisableShadows = true;
}

void main() {
  setUpAll(_loadFonts);
  testWidgets('home', (t) => _shot(t, '1-home'));
  testWidgets('home-full', (t) => _shot(t, '2-home-full', height: 2300));
  testWidgets('sales', (t) => _shot(t, '3-sales', before: () async => t.tap(find.text('Sales'))));
  testWidgets('inventory', (t) => _shot(t, '4-inventory', before: () async => t.tap(find.text('Inventory').last)));
  testWidgets('menu', (t) => _shot(t, '5-menu', height: 1500, before: () async => t.tap(find.text('Menu'))));
  group('limited staff', () {
    setUp(() => _account = _limited);
    tearDown(() => _account = null);
    testWidgets('home', (t) => _shot(t, '6-limited-home', height: 1500));
    testWidgets('menu', (t) => _shot(t, '7-limited-menu', before: () async => t.tap(find.text('Menu'))));
  });
}
