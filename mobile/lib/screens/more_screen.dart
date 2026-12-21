import 'package:material_ui/material_ui.dart';

import '../brand.dart';
import '../native_channel.dart';
import '../widgets/common.dart';

/// Account, sign out, and a way to the web ERP for sections not in the app yet.
class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final session = SessionScope.of(context);
    final user = session.user;
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        Card(
          child: ListTile(
            leading: const CircleAvatar(backgroundColor: Brand.orange, child: Icon(Icons.person, color: Colors.white)),
            title: Text(user?.name ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: Text([user?.email ?? '', user?.roleLabel ?? ''].where((s) => s.isNotEmpty).join(' · ')),
          ),
        ),
        const SectionTitle('Coming next in the app'),
        const Card(
          child: Padding(
            padding: EdgeInsets.all(16),
            child: Text(
                'Counter sale, invoices, production, purchase, payments, customers and complaints. Until then, use the web ERP for these.',
                style: TextStyle(color: Brand.graphiteSoft)),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(children: [
            ListTile(
              leading: const Icon(Icons.open_in_browser),
              title: const Text('Open the web ERP'),
              onTap: () => NativeChannel.openExternal(Brand.erpWeb.toString()),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const Icon(Icons.logout, color: Brand.danger),
              title: const Text('Sign out', style: TextStyle(color: Brand.danger)),
              onTap: () => session.signOut(),
            ),
          ]),
        ),
      ]),
    );
  }
}
