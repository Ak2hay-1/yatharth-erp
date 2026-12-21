import 'package:material_ui/material_ui.dart';

/// Yatharth Foods brand colours, the same ones the web ERP uses.
class Brand {
  static const graphite = Color(0xFF23262C);
  static const graphiteSoft = Color(0xFF5B616B);
  static const orange = Color(0xFFFE7733);
  static const sprout = Color(0xFFB1FA63);
  static const background = Color(0xFFF6F6F7);
  static const card = Colors.white;

  /// The live ERP the app shows. Every web ERP section, including new ones,
  /// appears in the app without an app update.
  static const erpHost = 'erp.yatharthafoods.in';
  static final erpHome = Uri.https(erpHost, '/dashboard');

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
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: orange),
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
