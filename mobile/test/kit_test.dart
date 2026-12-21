import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:yatharth_erp/api/api_client.dart';
import 'package:yatharth_erp/api/session.dart';
import 'package:yatharth_erp/brand.dart';
import 'package:yatharth_erp/kit/form.dart';
import 'package:yatharth_erp/modules/sales.dart';
import 'package:yatharth_erp/screens/inventory_screen.dart';
import 'package:yatharth_erp/screens/more_screen.dart';
import 'package:yatharth_erp/widgets/common.dart';

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json; charset=utf-8'});

Future<Session> _session(MockClient client, {String role = 'STAFF'}) async {
  final store = MemoryTokenStore()..value = 'tok';
  final s = Session(api: ApiClient(client: client), store: store);
  await s.restore();
  s.user = ErpUser(id: 'u1', name: 'Asha', email: 'a@x.in', role: role, roleLabel: role);
  return s;
}

Widget _app(Session s, Widget home) =>
    SessionScope(session: s, child: MaterialApp(theme: Brand.theme(), home: home));

void main() {
  testWidgets('invoice list loads pages from /r/invoices', (tester) async {
    final pages = <String>[];
    final client = MockClient((req) async {
      if (req.url.path.endsWith('/me')) return _json({'user': {'id': 'u1', 'name': 'Asha', 'role': 'STAFF'}});
      if (req.url.path.endsWith('/r/invoices')) {
        final page = req.url.queryParameters['page'] ?? '0';
        pages.add(page);
        return _json({
          'total': 31,
          'hasMore': page == '0',
          'rows': [
            {
              'id': 'i$page',
              'number': 'INV-00$page',
              'date': '2026-12-20T18:30:00.000Z',
              'status': 'CONFIRMED',
              'total': 1180,
              'paid': 0,
              'customer': {'name': 'Hotel Sunrise'},
            },
          ],
        });
      }
      return _json({'error': 'nope'}, 404);
    });
    final s = await _session(client);
    await tester.pumpWidget(_app(s, const InvoicesList()));
    await tester.pumpAndSettle();
    expect(find.text('Hotel Sunrise'), findsOneWidget);
    expect(find.textContaining('due ₹1,180'), findsOneWidget);
    await tester.tap(find.text('Load more'));
    await tester.pumpAndSettle();
    expect(pages, ['0', '1']);
    expect(find.text('Hotel Sunrise'), findsNWidgets(2));
  });

  testWidgets('menu hides finance and setup sections from staff', (tester) async {
    tester.view.physicalSize = const Size(1080, 6000);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final client = MockClient((req) async => _json({'user': {'id': 'u1'}}));
    final staff = await _session(client);
    await tester.pumpWidget(_app(staff, const MoreScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Invoices'), findsOneWidget);
    expect(find.text('Payments'), findsNothing);
    expect(find.text('Users'), findsNothing);

    final owner = await _session(client, role: 'SUPER_ADMIN');
    await tester.pumpWidget(_app(owner, const MoreScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Payments'), findsOneWidget);
    expect(find.text('Users'), findsOneWidget);
  });

  testWidgets('a form sends its values to the action', (tester) async {
    final client = MockClient((req) async => _json({'user': {'id': 'u1'}}));
    final s = await _session(client);
    Map<String, Object?>? sent;
    await tester.pumpWidget(_app(
      s,
      ErpForm(
        title: 'Test',
        fields: const [
          TextSpec('qty', 'Quantity', kind: TextKind.number, required: true),
          CheckSpec('freezerOk', 'Freezer checked', initial: true),
          CheckSpec('coatingOk', 'Coating OK', asString: true),
          SelectSpec('mode', 'Mode', options: [('CASH', 'Cash'), ('UPI', 'UPI')], initial: 'UPI'),
        ],
        onSubmit: (v) async {
          sent = v;
          return null;
        },
      ),
    ));
    await tester.tap(find.text('Save'));
    await tester.pump();
    expect(sent, isNull, reason: 'required quantity is empty');
    await tester.enterText(find.byType(TextField).first, '12.5');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(sent, {'qty': '12.5', 'freezerOk': true, 'coatingOk': 'false', 'mode': 'UPI'});
  });

  testWidgets('inventory shows stock health and switches to low stock', (tester) async {
    tester.view.physicalSize = const Size(1080, 3000);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final asked = <String>[];
    final client = MockClient((req) async {
      final path = req.url.path.replaceFirst('/api/mobile/v1', '');
      asked.add('$path?${req.url.query}');
      if (path == '/dashboard') return _json({'expiredCount': 1, 'expiringIn7': [{}, {}]});
      if (path == '/stock') {
        final low = req.url.queryParameters['low'] == '1';
        return _json({
          'items': [
            {'id': 'a', 'sku': 'RM1', 'name': 'Panko', 'type': 'RAW', 'unit': 'kg', 'reorderLevel': 50, 'onHand': 18, 'low': true},
            if (!low) {'id': 'b', 'sku': 'VP90', 'name': 'Veg patty', 'type': 'FINISHED', 'unit': 'pcs', 'reorderLevel': 0, 'onHand': 300, 'low': false},
          ],
        });
      }
      return _json({'total': 0, 'hasMore': false, 'rows': []});
    });
    final s = await _session(client);
    final request = ValueNotifier<InventoryView?>(null);
    await tester.pumpWidget(_app(s, InventoryScreen(request: request)));
    await tester.pumpAndSettle();
    expect(find.text('2/2'), findsOneWidget);
    expect(find.text('Veg patty'), findsOneWidget);
    request.value = InventoryView.lowStock;
    await tester.pumpAndSettle();
    expect(find.text('Veg patty'), findsNothing);
    expect(find.text('Panko'), findsOneWidget);
    expect(asked.any((a) => a.startsWith('/stock?') && a.contains('low=1')), isTrue);
  });
}
