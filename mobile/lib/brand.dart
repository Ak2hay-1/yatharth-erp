import 'package:material_ui/material_ui.dart';

/// Yatharth Foods brand colours, the same ones the web ERP uses.
class Brand {
  static const graphite = Color(0xFF23262C);
  static const graphiteSoft = Color(0xFF5B616B);
  static const orange = Color(0xFFFE7733);
  static const sprout = Color(0xFFB1FA63);
  static const background = Color(0xFFF6F6F7);
  static const card = Colors.white;
  static const danger = Color(0xFFC62828);
  static const warning = Color(0xFFB26A00);
  static const ok = Color(0xFF2E7D32);

  /// The live ERP. The app talks to its JSON API at /api/mobile/v1.
  static const erpHost = 'erp.yatharthafoods.in';
  static final erpWeb = Uri.https(erpHost, '/dashboard');

  /// API base URL. Override for testing with
  /// `flutter run --dart-define=ERP_API=https://preview-url/api/mobile/v1`.
  static final apiBase = Uri.parse(const String.fromEnvironment(
    'ERP_API',
    defaultValue: 'https://$erpHost/api/mobile/v1',
  ));

  static ThemeData theme() {
    final scheme = ColorScheme.fromSeed(
      seedColor: orange,
      primary: graphite,
      secondary: orange,
      surface: background,
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: background,
      appBarTheme: const AppBarTheme(
        backgroundColor: background,
        foregroundColor: graphite,
        elevation: 0,
        scrolledUnderElevation: 1,
        centerTitle: false,
        titleTextStyle: TextStyle(color: graphite, fontSize: 20, fontWeight: FontWeight.w700),
      ),
      cardTheme: const CardThemeData(
        color: card,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(16))),
      ),
      navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: Colors.white,
        indicatorColor: Color(0x33FE7733),
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: orange),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(12))),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: graphite,
          foregroundColor: Colors.white,
          minimumSize: const Size(160, 48),
          shape: const StadiumBorder(),
          textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}
