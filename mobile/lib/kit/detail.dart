import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../widgets/common.dart';

/// Loads /r/{resource}/{id} and builds the page; call reload() after an action.
class RecordScreen extends StatefulWidget {
  const RecordScreen({super.key, required this.title, required this.resource, required this.id, required this.builder});
  final String title;
  final String resource;
  final String id;
  final List<Widget> Function(BuildContext context, Json row, VoidCallback reload) builder;

  @override
  State<RecordScreen> createState() => _RecordScreenState();
}

class _RecordScreenState extends State<RecordScreen> {
  int _version = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: Loader<Json>(
        key: ValueKey(_version),
        load: () => SessionScope.api(context).get('/r/${widget.resource}/${Uri.encodeComponent(widget.id)}'),
        builder: (context, data, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
            children: widget.builder(context, data.obj('row'), () => setState(() => _version++)),
          ),
        ),
      ),
    );
  }
}

/// A header card: big title, status pill, and a few lines under it.
class HeaderCard extends StatelessWidget {
  const HeaderCard({super.key, required this.title, this.status, this.lines = const [], this.children = const []});
  final String title;
  final String? status;
  final List<String> lines;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
              child: Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Brand.graphite)),
            ),
            if (status != null && status!.isNotEmpty) StatusPill(status!),
          ]),
          for (final l in lines.where((l) => l.trim().isNotEmpty))
            Padding(padding: const EdgeInsets.only(top: 4), child: Text(l, style: const TextStyle(color: Brand.graphiteSoft))),
          ...children,
        ]),
      ),
    );
  }
}

/// Label and value pairs in a card. Empty values are skipped.
class InfoCard extends StatelessWidget {
  const InfoCard({super.key, this.title, required this.rows});
  final String? title;
  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) {
    final shown = rows.where((r) => r.$2.trim().isNotEmpty && r.$2 != '—').toList();
    if (shown.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (title != null) SectionTitle(title!),
      Card(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Column(children: [
            for (final r in shown)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 130, child: Text(r.$1, style: const TextStyle(color: Brand.graphiteSoft))),
                  Expanded(child: Text(r.$2, style: const TextStyle(color: Brand.graphite))),
                ]),
              ),
          ]),
        ),
      ),
    ]);
  }
}

/// A titled card of list tiles; shows [empty] when there are none.
class ListCard extends StatelessWidget {
  const ListCard({super.key, required this.title, required this.children, this.empty, this.trailing});
  final String title;
  final List<Widget> children;
  final String? empty;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    if (children.isEmpty && empty == null) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(title, trailing: trailing),
      Card(
        clipBehavior: Clip.antiAlias,
        child: children.isEmpty ? EmptyView(empty!) : Column(children: children),
      ),
    ]);
  }
}

/// A row of buttons for record actions (confirm, cancel, edit, ...).
class ActionButtons extends StatelessWidget {
  const ActionButtons(this.buttons, {super.key});
  final List<Widget> buttons;

  @override
  Widget build(BuildContext context) {
    if (buttons.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: Wrap(spacing: 10, runSpacing: 10, children: buttons),
    );
  }
}

Widget primaryButton(String label, IconData icon, VoidCallback? onPressed) =>
    FilledButton.icon(onPressed: onPressed, icon: Icon(icon), label: Text(label));

Widget secondaryButton(String label, IconData icon, VoidCallback? onPressed, {bool danger = false}) => OutlinedButton.icon(
      onPressed: onPressed,
      icon: Icon(icon, color: danger ? Brand.danger : null),
      label: Text(label, style: TextStyle(color: danger ? Brand.danger : null)),
      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48), shape: const StadiumBorder()),
    );
