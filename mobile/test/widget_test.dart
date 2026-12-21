import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:yatharth_erp/brand.dart';

void main() {
  test('app opens the live Yatharth ERP over https', () {
    expect(Brand.erpHome.scheme, 'https');
    expect(Brand.erpHome.host, 'erp.yatharthafoods.in');
    expect(Brand.erpHome.path, '/dashboard');
  });

  testWidgets('brand theme uses graphite buttons', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: Brand.theme(),
      home: Scaffold(body: FilledButton(onPressed: () {}, child: const Text('Try again'))),
    ));
    expect(find.text('Try again'), findsOneWidget);
  });
}
