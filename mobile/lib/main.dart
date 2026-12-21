import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import 'brand.dart';
import 'erp_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Brand.background,
    statusBarIconBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  ));
  runApp(const YatharthErpApp());
}

class YatharthErpApp extends StatelessWidget {
  const YatharthErpApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Yatharth ERP',
      debugShowCheckedModeBanner: false,
      theme: Brand.theme(),
      home: const ErpScreen(),
    );
  }
}
