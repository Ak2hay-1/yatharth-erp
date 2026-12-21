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

  // Softer tints used by cards, chips and icons.
  static const line = Color(0xFFE7E8EB);
  static const orangeTint = Color(0xFFFFF1E9);
  static const sproutTint = Color(0xFFF1FEE3);
  static const dangerTint = Color(0xFFFDECEC);
  static const warningTint = Color(0xFFFFF5E0);
  static const okTint = Color(0xFFE9F6EA);
  static const blue = Color(0xFF2F6FDE);
  static const blueTint = Color(0xFFEAF1FD);

  static ThemeData theme() {
    final scheme = ColorScheme.fromSeed(
      seedColor: orange,
      primary: graphite,
      secondary: orange,
      surface: background,
    );
    const radius = BorderRadius.all(Radius.circular(18));
    return ThemeData(
      useMaterial3: true,
      fontFamily: 'Roboto',
      colorScheme: scheme,
      scaffoldBackgroundColor: background,
      visualDensity: VisualDensity.standard,
      textTheme: const TextTheme(
        headlineSmall: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: graphite, letterSpacing: -0.3),
        titleLarge: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: graphite),
        titleMedium: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: graphite),
        bodyLarge: TextStyle(fontSize: 15, color: graphite),
        bodyMedium: TextStyle(fontSize: 14, color: graphite),
        bodySmall: TextStyle(fontSize: 12.5, color: graphiteSoft),
        labelLarge: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: background,
        surfaceTintColor: Colors.transparent,
        foregroundColor: graphite,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        centerTitle: false,
        titleTextStyle: TextStyle(fontFamily: 'Roboto', color: graphite, fontSize: 21, fontWeight: FontWeight.w800, letterSpacing: -0.2),
      ),
      cardTheme: const CardThemeData(
        color: card,
        elevation: 0,
        margin: EdgeInsets.zero,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: radius, side: BorderSide(color: line)),
      ),
      listTileTheme: const ListTileThemeData(
        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 2),
        iconColor: graphiteSoft,
        subtitleTextStyle: TextStyle(fontFamily: 'Roboto', fontSize: 13, color: graphiteSoft),
        titleTextStyle: TextStyle(fontFamily: 'Roboto', fontSize: 15, color: graphite),
      ),
      dividerTheme: const DividerThemeData(color: line, space: 1, thickness: 1),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        indicatorColor: orangeTint,
        height: 68,
        labelTextStyle: WidgetStateProperty.resolveWith(
          (s) => TextStyle(fontFamily: 'Roboto', 
            fontSize: 12,
            fontWeight: s.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
            color: s.contains(WidgetState.selected) ? graphite : graphiteSoft,
          ),
        ),
        iconTheme: WidgetStateProperty.resolveWith(
          (s) => IconThemeData(color: s.contains(WidgetState.selected) ? orange : graphiteSoft),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: Colors.white,
        selectedColor: graphite,
        side: const BorderSide(color: line),
        labelStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 13, fontWeight: FontWeight.w600, color: graphite),
        secondaryLabelStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 13, fontWeight: FontWeight.w600, color: Colors.white),
        checkmarkColor: Colors.white,
        shape: const StadiumBorder(),
        padding: const EdgeInsets.symmetric(horizontal: 6),
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: orange),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: graphite,
        contentTextStyle: const TextStyle(fontFamily: 'Roboto', color: Colors.white, fontSize: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(14)), borderSide: BorderSide(color: line)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(14)), borderSide: BorderSide(color: line)),
        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(14)), borderSide: BorderSide(color: orange, width: 1.6)),
        labelStyle: TextStyle(fontFamily: 'Roboto', color: graphiteSoft),
      ),
      floatingActionButtonTheme: const FloatingActionButtonThemeData(
        backgroundColor: orange,
        foregroundColor: Colors.white,
        elevation: 2,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: graphite,
          foregroundColor: Colors.white,
          minimumSize: const Size(140, 50),
          shape: const StadiumBorder(),
          textStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 16, fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: graphite,
          side: const BorderSide(color: line),
          minimumSize: const Size(0, 46),
          shape: const StadiumBorder(),
          textStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: orange, textStyle: const TextStyle(fontFamily: 'Roboto', fontWeight: FontWeight.w700)),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          selectedBackgroundColor: graphite,
          selectedForegroundColor: Colors.white,
          side: const BorderSide(color: line),
        ),
      ),
    );
  }
}
