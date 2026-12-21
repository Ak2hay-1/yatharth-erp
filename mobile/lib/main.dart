import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import 'api/session.dart';
import 'brand.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'widgets/common.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Brand.background,
    statusBarIconBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  ));
  runApp(YatharthErpApp(session: Session()..restore()));
}

class YatharthErpApp extends StatelessWidget {
  const YatharthErpApp({super.key, required this.session});
  final Session session;

  @override
  Widget build(BuildContext context) {
    return SessionScope(
      session: session,
      child: MaterialApp(
        title: 'Yatharth ERP',
        debugShowCheckedModeBanner: false,
        theme: Brand.theme(),
        home: const _Gate(),
      ),
    );
  }
}

/// Shows sign-in or the app depending on whether a valid token is saved.
class _Gate extends StatelessWidget {
  const _Gate();

  @override
  Widget build(BuildContext context) {
    final session = SessionScope.of(context);
    return switch (session.state) {
      SessionState.loading => const Scaffold(body: Center(child: CircularProgressIndicator())),
      SessionState.signedOut => const LoginScreen(),
      SessionState.signedIn => const HomeShell(),
    };
  }
}
