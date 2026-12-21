import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:yatharth_erp/api/api_client.dart';
import 'package:yatharth_erp/api/session.dart';
import 'package:yatharth_erp/brand.dart';
import 'package:yatharth_erp/main.dart';
import 'package:yatharth_erp/util/format.dart' as f;

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json; charset=utf-8'});

/// A fake ERP API for widget tests.
MockClient fakeErp({List<http.Request>? seen}) => MockClient((req) async {
      seen?.add(req);
      final path = req.url.path.replaceFirst('/api/mobile/v1', '');
      if (path == '/auth/login') {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        if (body['password'] != 'right') return _json({'error': 'Wrong email or password'}, 401);
        return _json({
          'token': 'tok123',
          'user': {'id': 'u1', 'name': 'Asha Patil', 'email': 'asha@example.com', 'role': 'STAFF', 'roleLabel': 'Staff'},
        });
      }
      if (req.headers['Authorization'] != 'Bearer tok123') return _json({'error': 'Please sign in again'}, 401);
      if (path == '/dashboard') {
        return _json({
          'todaySales': 125000.5,
          'todayInvoiceCount': 3,
          'todayProductionQty': 420,
          'todayProductionCount': 2,
          'lowStock': [
            {'itemId': 'i1', 'name': 'Veg patty 90g', 'unit': 'pcs', 'onHand': 40, 'reorderLevel': 100},
          ],
          'expired': <Object>[],
          'expiredCount': 0,
          'expiringIn7': <Object>[],
          'expiringIn30': <Object>[],
        });
      }
      return _json({'error': 'Not found'}, 404);
    });

void main() {
  group('format', () {
    test('rupees use Indian grouping', () {
      expect(f.rupees(1234567), '₹12,34,567');
      expect(f.rupees(999), '₹999');
      expect(f.rupees(1500.5, paise: true), '₹1,500.50');
      expect(f.rupees(-2500), '-₹2,500');
    });

    test('quantities drop trailing zeros', () {
      expect(f.qty(12.5, 'kg'), '12.5 kg');
      expect(f.qty(3), '3');
      expect(f.qty(0.125), '0.125');
    });

    test('dates show in India time', () {
      // 18:30 UTC is midnight the next day in India.
      expect(f.date('2026-12-20T18:30:00.000Z'), '21 Dec 2026');
      expect(f.inputDate(DateTime.utc(2026, 12, 20, 19)), '2026-12-21');
      expect(f.date(null), '—');
    });

    test('days until counts calendar days', () {
      final now = DateTime.utc(2026, 12, 21, 6);
      expect(f.daysUntil('2026-12-27T18:30:00.000Z', now: now), 7);
      expect(f.daysUntil('2026-12-19T18:30:00.000Z', now: now), -1);
    });
  });

  test('API base is the live ERP over https', () {
    expect(Brand.apiBase.scheme, 'https');
    expect(Brand.apiBase.host, 'erp.yatharthafoods.in');
    expect(Brand.apiBase.path, '/api/mobile/v1');
  });

  test('API client sends the token and surfaces server errors', () async {
    final seen = <http.Request>[];
    final api = ApiClient(client: fakeErp(seen: seen))..token = 'tok123';
    final d = await api.get('/dashboard');
    expect(d.numv('todaySales'), 125000.5);
    expect(seen.single.headers['Authorization'], 'Bearer tok123');
    expect(seen.single.url.toString(), 'https://erp.yatharthafoods.in/api/mobile/v1/dashboard');

    var expired = false;
    api
      ..token = 'old'
      ..onUnauthorized = () => expired = true;
    await expectLater(api.get('/dashboard'), throwsA(isA<ApiException>().having((e) => e.status, 'status', 401)));
    expect(expired, isTrue);
  });

  testWidgets('wrong password shows the error, right password opens Home', (tester) async {
    tester.view.physicalSize = const Size(1080, 4000);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final store = MemoryTokenStore();
    final session = Session(api: ApiClient(client: fakeErp()), store: store);
    await session.restore();
    await tester.pumpWidget(YatharthErpApp(session: session));
    await tester.pumpAndSettle();
    expect(find.text('Sign in'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField).at(0), 'asha@example.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'wrong');
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Wrong email or password'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField).at(1), 'right');
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(store.value, 'tok123');
    expect(find.textContaining(', Asha'), findsOneWidget);
    expect(find.text('₹1,25,001'), findsOneWidget);
    expect(find.text('Veg patty 90g'), findsOneWidget);
  });

  testWidgets('a saved token skips sign-in', (tester) async {
    final store = MemoryTokenStore()..value = 'tok123';
    final session = Session(api: ApiClient(client: MockClient((req) async {
      if (req.url.path.endsWith('/me')) {
        return _json({
          'user': {'id': 'u1', 'name': 'Asha Patil', 'email': 'asha@example.com', 'role': 'ADMIN', 'roleLabel': 'Admin'},
        });
      }
      return fakeErp().send(req).then(http.Response.fromStream);
    })), store: store);
    await session.restore();
    expect(session.state, SessionState.signedIn);
    expect(session.user!.isFinance, isTrue);
  });
}
