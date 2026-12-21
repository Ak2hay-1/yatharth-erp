import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../brand.dart';

/// A round tinted icon, used on stat cards, action tiles and menu tiles.
class TintIcon extends StatelessWidget {
  const TintIcon(this.icon, {super.key, this.color = Brand.orange, this.tint = Brand.orangeTint, this.size = 40});
  final IconData icon;
  final Color color;
  final Color tint;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: tint, borderRadius: BorderRadius.circular(size * 0.32)),
        child: Icon(icon, color: color, size: size * 0.55),
      );
}

/// A figure card: icon, label, big value, and an optional change vs last month.
class StatCard extends StatelessWidget {
  const StatCard({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    this.sub,
    this.change,
    this.color = Brand.orange,
    this.tint = Brand.orangeTint,
    this.onTap,
  });
  final String label;
  final String value;
  final IconData icon;
  final String? sub;
  final num? change;
  final Color color;
  final Color tint;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              TintIcon(icon, color: color, tint: tint, size: 34),
              const Spacer(),
              if (change != null) ChangeBadge(change!),
            ]),
            const SizedBox(height: 12),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Brand.graphite, letterSpacing: -0.3)),
            ),
            const SizedBox(height: 2),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Brand.graphiteSoft, fontSize: 12.5)),
            if (sub != null)
              Text(sub!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Brand.graphiteSoft, fontSize: 11.5)),
          ]),
        ),
      ),
    );
  }
}

/// Up or down arrow with a percentage, green for up and red for down.
class ChangeBadge extends StatelessWidget {
  const ChangeBadge(this.pct, {super.key});
  final num pct;

  @override
  Widget build(BuildContext context) {
    final up = pct >= 0;
    final color = up ? Brand.ok : Brand.danger;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(color: up ? Brand.okTint : Brand.dangerTint, borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(up ? Icons.arrow_upward_rounded : Icons.arrow_downward_rounded, size: 12, color: color),
        const SizedBox(width: 2),
        Text('${pct.abs().toStringAsFixed(pct.abs() >= 10 ? 0 : 1)}%', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color)),
      ]),
    );
  }
}

/// A square shortcut tile with an icon and a short label.
class ActionTile extends StatelessWidget {
  const ActionTile({super.key, required this.label, required this.icon, required this.onTap, this.color = Brand.orange, this.tint = Brand.orangeTint});
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final Color color;
  final Color tint;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            TintIcon(icon, color: color, tint: tint, size: 38),
            const SizedBox(height: 8),
            Text(label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Brand.graphite, height: 1.2)),
          ]),
        ),
      ),
    );
  }
}

/// A grid of [ActionTile]s, three or four across depending on width.
class ActionGrid extends StatelessWidget {
  const ActionGrid(this.tiles, {super.key});
  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      final cols = c.maxWidth >= 520 ? 4 : 3;
      const gap = 10.0;
      final w = (c.maxWidth - gap * (cols - 1)) / cols;
      return Wrap(spacing: gap, runSpacing: gap, children: [for (final t in tiles) SizedBox(width: w, height: 104, child: t)]);
    });
  }
}

/// A small coloured alert row: icon, text and a count, tappable.
class AlertRow extends StatelessWidget {
  const AlertRow({super.key, required this.icon, required this.text, required this.count, required this.color, required this.tint, this.onTap});
  final IconData icon;
  final String text;
  final int count;
  final Color color;
  final Color tint;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(children: [
          TintIcon(icon, color: color, tint: tint, size: 34),
          const SizedBox(width: 12),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
            decoration: BoxDecoration(color: count == 0 ? Brand.okTint : tint, borderRadius: BorderRadius.circular(20)),
            child: Text('$count', style: TextStyle(fontWeight: FontWeight.w800, color: count == 0 ? Brand.ok : color)),
          ),
          const SizedBox(width: 4),
          const Icon(Icons.chevron_right, color: Brand.graphiteSoft),
        ]),
      ),
    );
  }
}

/// Twelve months of two series side by side (invoiced vs collected), drawn natively.
class MonthBars extends StatelessWidget {
  const MonthBars({super.key, required this.labels, required this.a, required this.b, this.aColor = Brand.graphite, this.bColor = Brand.orange});
  final List<String> labels;
  final List<double> a;
  final List<double> b;
  final Color aColor;
  final Color bColor;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 170,
        child: CustomPaint(painter: _BarsPainter(labels, a, b, aColor, bColor), size: Size.infinite),
      );
}

class _BarsPainter extends CustomPainter {
  _BarsPainter(this.labels, this.a, this.b, this.aColor, this.bColor);
  final List<String> labels;
  final List<double> a;
  final List<double> b;
  final Color aColor;
  final Color bColor;

  @override
  void paint(Canvas canvas, Size size) {
    const labelH = 18.0;
    final chartH = size.height - labelH;
    final maxV = [...a, ...b, 1.0].reduce(math.max);
    final n = labels.length;
    if (n == 0) return;
    final slot = size.width / n;
    final barW = math.max(2.0, slot * 0.28);
    final grid = Paint()
      ..color = Brand.line
      ..strokeWidth = 1;
    for (var i = 0; i <= 3; i++) {
      final y = chartH * i / 3;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }
    final pa = Paint()..color = aColor;
    final pb = Paint()..color = bColor;
    for (var i = 0; i < n; i++) {
      final x = slot * i + slot / 2;
      final ha = chartH * (i < a.length ? a[i] : 0) / maxV;
      final hb = chartH * (i < b.length ? b[i] : 0) / maxV;
      canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTWH(x - barW - 1, chartH - ha, barW, ha), const Radius.circular(3)), pa);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x + 1, chartH - hb, barW, hb), const Radius.circular(3)), pb);
      final tp = TextPainter(
        text: TextSpan(
          text: labels[i],
          style: TextStyle(fontFamily: 'Roboto', fontSize: 10, color: i == n - 1 ? Brand.graphite : Brand.graphiteSoft, fontWeight: i == n - 1 ? FontWeight.w700 : FontWeight.w400),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(x - tp.width / 2, chartH + 4));
    }
  }

  @override
  bool shouldRepaint(covariant _BarsPainter old) => old.a != a || old.b != b;
}

/// A slim segmented bar for parts of a whole (e.g. production completed / in progress / planned).
class SplitBar extends StatelessWidget {
  const SplitBar(this.parts, {super.key, this.valueLabel});
  final List<(String, num, Color)> parts;
  final String Function(num value)? valueLabel;

  @override
  Widget build(BuildContext context) {
    final total = parts.fold<num>(0, (s, p) => s + p.$2);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: SizedBox(
          height: 12,
          child: total == 0
              ? Container(color: Brand.line)
              : Row(children: [
                  for (final p in parts)
                    if (p.$2 > 0) Expanded(flex: (p.$2 * 1000 / total).round().clamp(1, 1000), child: Container(color: p.$3)),
                ]),
        ),
      ),
      const SizedBox(height: 10),
      Wrap(spacing: 14, runSpacing: 6, children: [
        for (final p in parts)
          Row(mainAxisSize: MainAxisSize.min, children: [
            Container(width: 10, height: 10, decoration: BoxDecoration(color: p.$3, borderRadius: BorderRadius.circular(3))),
            const SizedBox(width: 6),
            Text('${p.$1} ${valueLabel?.call(p.$2) ?? p.$2}', style: const TextStyle(fontSize: 13, color: Brand.graphite)),
          ]),
      ]),
    ]);
  }
}

/// A card with a title row (and optional action) above its content.
class PanelCard extends StatelessWidget {
  const PanelCard({super.key, required this.title, required this.child, this.action, this.padding = const EdgeInsets.fromLTRB(16, 0, 16, 16)});
  final String title;
  final Widget child;
  final Widget? action;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
          child: Row(children: [
            Expanded(child: Text(title, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: Brand.graphite))),
            ?action,
          ]),
        ),
        Padding(padding: padding, child: child),
      ]),
    );
  }
}
