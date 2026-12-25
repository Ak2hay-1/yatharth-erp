import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';

/// Field descriptions for [ErpForm]. Values are sent the way the web forms send them.
sealed class FieldSpec {
  const FieldSpec(this.key, this.label, {this.required = false, this.help, this.showWhen});
  final String key;
  final String label;
  final bool required;
  final String? help;

  /// Show (and send) this field only while another select field has this value: (key, value).
  final (String, String)? showWhen;
}

enum TextKind { text, number, multiline, email, phone, password }

class TextSpec extends FieldSpec {
  const TextSpec(super.key, super.label, {this.kind = TextKind.text, this.initial = '', super.required, super.help});
  final TextKind kind;
  final String initial;
}

class DateSpec extends FieldSpec {
  const DateSpec(super.key, super.label, {this.initial, this.withTime = false, this.allowEmpty = false, super.required, super.help});

  /// ISO string or yyyy-mm-dd; null means today (unless [allowEmpty]).
  final String? initial;
  final bool withTime;
  final bool allowEmpty;
}

class SelectSpec extends FieldSpec {
  const SelectSpec(super.key, super.label, {required this.options, this.initial, super.required, super.help, super.showWhen});
  final List<(String, String)> options;
  final String? initial;
}

/// A checkbox. [asString] sends "true"/"false" instead of the web checkbox "on".
class CheckSpec extends FieldSpec {
  const CheckSpec(super.key, super.label, {this.initial = false, this.asString = false, super.help});
  final bool initial;
  final bool asString;
}

/// Pick one record from /r/{resource} (or a custom path).
class PickSpec extends FieldSpec {
  const PickSpec(
    super.key,
    super.label, {
    required this.resource,
    this.filter = '',
    this.status = '',
    this.path,
    this.listKey = 'rows',
    this.titleOf,
    this.subtitleOf,
    this.initialId,
    this.initialLabel,
    this.onPicked,
    super.required,
    super.help,
  });
  final String resource;
  final String filter;
  final String status;
  final String? path;
  final String listKey;
  final String Function(Json row)? titleOf;
  final String Function(Json row)? subtitleOf;
  final String? initialId;
  final String? initialLabel;

  /// Lets a form fill other fields from the picked record (e.g. lines from a PO).
  final void Function(Json row, FormController form)? onPicked;
}

enum LineMode { sale, purchase, receipt, recipe }

/// Item lines, sent as JSON: [{itemId, qty, rate, lotNo?, mfgDate?, expiryDate?}].
class LinesSpec extends FieldSpec {
  const LinesSpec(super.key, super.label, {required this.mode, this.initial = const [], super.required = true, super.help});
  final LineMode mode;

  /// Each: {item: {id,name,unit}, qty, rate, lotNo, mfgDate, expiryDate}.
  final List<Json> initial;
}

class _Line {
  _Line(this.item, {num qty = 1, num rate = 0, String lot = '', this.mfg, this.expiry})
      : qty = TextEditingController(text: f.qty(qty)),
        rate = TextEditingController(text: f.qty(rate)),
        lot = TextEditingController(text: lot);
  final Json item;
  final TextEditingController qty;
  final TextEditingController rate;
  final TextEditingController lot;
  String? mfg;
  String? expiry;
  void dispose() {
    qty.dispose();
    rate.dispose();
    lot.dispose();
  }
}

/// Holds a form's values; fields read and write through it.
class FormController extends ChangeNotifier {
  final values = <String, Object?>{};
  final texts = <String, TextEditingController>{};
  final picked = <String, Json?>{};
  final lines = <String, List<_Line>>{};

  void setText(String key, String value) {
    texts[key]?.text = value;
    notifyListeners();
  }

  /// Replace a lines field, e.g. with the open lines of a purchase order.
  void setLines(String key, List<Json> rows) {
    for (final l in lines[key] ?? <_Line>[]) {
      l.dispose();
    }
    lines[key] = [for (final r in rows) _lineFrom(r)];
    notifyListeners();
  }

  @override
  void dispose() {
    for (final c in texts.values) {
      c.dispose();
    }
    for (final ls in lines.values) {
      for (final l in ls) {
        l.dispose();
      }
    }
    super.dispose();
  }
}

_Line _lineFrom(Json r) => _Line(
      r.obj('item'),
      qty: r.numv('qty') == 0 ? 1 : r.numv('qty'),
      rate: r.numv('rate'),
      lot: r.str('lotNo'),
      mfg: r.strOrNull('mfgDate'),
      expiry: r.strOrNull('expiryDate'),
    );

/// A full-screen form. [onSubmit] gets the values and returns what to pop with (null keeps the form open).
class ErpForm extends StatefulWidget {
  const ErpForm({super.key, required this.title, required this.fields, required this.onSubmit, this.submitLabel = 'Save', this.intro});
  final String title;
  final List<FieldSpec> fields;
  final Future<Object?> Function(Map<String, Object?> values) onSubmit;
  final String submitLabel;
  final String? intro;

  @override
  State<ErpForm> createState() => _ErpFormState();
}

class _ErpFormState extends State<ErpForm> {
  final _c = FormController();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    for (final s in widget.fields) {
      switch (s) {
        case TextSpec():
          _c.texts[s.key] = TextEditingController(text: s.initial);
        case DateSpec():
          _c.values[s.key] = s.allowEmpty && s.initial == null ? null : _dateValue(s.initial, s.withTime);
        case SelectSpec():
          _c.values[s.key] = s.initial ?? (s.options.isEmpty ? null : s.options.first.$1);
        case CheckSpec():
          _c.values[s.key] = s.initial;
        case PickSpec():
          _c.values[s.key] = s.initialId;
          _c.picked[s.key] = s.initialId == null ? null : {'id': s.initialId, 'name': s.initialLabel ?? ''};
        case LinesSpec():
          _c.lines[s.key] = [for (final r in s.initial) _lineFrom(r)];
      }
    }
    _c.addListener(_changed);
  }

  void _changed() => setState(() {});

  @override
  void dispose() {
    _c.removeListener(_changed);
    _c.dispose();
    super.dispose();
  }

  static String _dateValue(String? initial, bool withTime) {
    final base = initial == null ? DateTime.now() : (DateTime.tryParse(initial) ?? DateTime.now());
    final ist = initial != null && initial.length == 10 ? base : base.toUtc().add(const Duration(hours: 5, minutes: 30));
    final d = '${ist.year.toString().padLeft(4, '0')}-${ist.month.toString().padLeft(2, '0')}-${ist.day.toString().padLeft(2, '0')}';
    if (!withTime) return d;
    return '${d}T${ist.hour.toString().padLeft(2, '0')}:${ist.minute.toString().padLeft(2, '0')}';
  }

  Map<String, Object?>? _collect() {
    final out = <String, Object?>{};
    for (final s in widget.fields.where(_shown)) {
      switch (s) {
        case TextSpec():
          final v = _c.texts[s.key]!.text.trim();
          if (s.required && v.isEmpty) return _fail('Enter ${s.label.toLowerCase()}');
          out[s.key] = s.kind == TextKind.password ? _c.texts[s.key]!.text : v;
        case DateSpec():
          final v = _c.values[s.key] as String?;
          if (s.required && (v == null || v.isEmpty)) return _fail('Choose ${s.label.toLowerCase()}');
          out[s.key] = v ?? '';
        case SelectSpec():
          out[s.key] = _c.values[s.key] ?? '';
        case CheckSpec():
          final v = _c.values[s.key] == true;
          out[s.key] = s.asString ? (v ? 'true' : 'false') : v;
        case PickSpec():
          final v = _c.values[s.key] as String?;
          if (s.required && (v == null || v.isEmpty)) return _fail('Choose ${s.label.toLowerCase()}');
          out[s.key] = v ?? '';
        case LinesSpec():
          final ls = _c.lines[s.key]!;
          if (s.required && ls.isEmpty) return _fail('Add at least one item');
          final rows = <Map<String, Object?>>[];
          for (final l in ls) {
            final qty = double.tryParse(l.qty.text) ?? 0;
            if (qty <= 0) return _fail('Enter a quantity for ${l.item.str('name')}');
            if (s.mode == LineMode.receipt && l.lot.text.trim().isEmpty) {
              return _fail('Enter a lot number for ${l.item.str('name')}');
            }
            rows.add({
              'itemId': l.item.str('id'),
              'qty': qty,
              if (s.mode != LineMode.recipe) 'rate': double.tryParse(l.rate.text) ?? 0,
              if (s.mode == LineMode.receipt) ...{
                'lotNo': l.lot.text.trim(),
                'mfgDate': l.mfg ?? '',
                'expiryDate': l.expiry ?? '',
              },
            });
          }
          out[s.key] = rows;
      }
    }
    return out;
  }

  bool _shown(FieldSpec s) {
    final w = s.showWhen;
    return w == null || _c.values[w.$1] == w.$2;
  }

  Map<String, Object?>? _fail(String message) {
    showMessage(context, message);
    return null;
  }

  Future<void> _submit() async {
    final values = _collect();
    if (values == null) return;
    setState(() => _busy = true);
    try {
      final res = await widget.onSubmit(values);
      if (res != null && mounted) Navigator.of(context).pop(res);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? 'Saving…' : widget.submitLabel)),
        ),
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        if (widget.intro != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(widget.intro!, style: const TextStyle(color: Brand.graphiteSoft)),
          ),
        for (final s in widget.fields.where(_shown)) Padding(padding: const EdgeInsets.only(bottom: 14), child: _field(s)),
      ]),
    );
  }

  Widget _help(FieldSpec s, Widget child) => s.help == null
      ? child
      : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          child,
          Padding(
            padding: const EdgeInsets.only(top: 4, left: 4),
            child: Text(s.help!, style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
          ),
        ]);

  Widget _field(FieldSpec s) {
    switch (s) {
      case TextSpec():
        return _help(
          s,
          TextField(
            controller: _c.texts[s.key],
            obscureText: s.kind == TextKind.password,
            maxLines: s.kind == TextKind.multiline ? 4 : 1,
            minLines: s.kind == TextKind.multiline ? 2 : 1,
            keyboardType: switch (s.kind) {
              TextKind.number => const TextInputType.numberWithOptions(decimal: true, signed: true),
              TextKind.email => TextInputType.emailAddress,
              TextKind.phone => TextInputType.phone,
              TextKind.multiline => TextInputType.multiline,
              _ => TextInputType.text,
            },
            decoration: InputDecoration(labelText: s.required ? '${s.label} *' : s.label),
          ),
        );
      case DateSpec():
        final v = _c.values[s.key] as String?;
        return _help(
          s,
          InkWell(
            onTap: () => _pickDate(s),
            child: InputDecorator(
              decoration: InputDecoration(
                labelText: s.required ? '${s.label} *' : s.label,
                suffixIcon: v != null && s.allowEmpty
                    ? IconButton(icon: const Icon(Icons.clear), onPressed: () => setState(() => _c.values[s.key] = null))
                    : const Icon(Icons.event),
              ),
              child: Text(v == null || v.isEmpty ? 'Not set' : _showDate(v)),
            ),
          ),
        );
      case SelectSpec():
        return _help(
          s,
          DropdownButtonFormField<String>(
            initialValue: _c.values[s.key] as String?,
            isExpanded: true,
            decoration: InputDecoration(labelText: s.label),
            items: [for (final o in s.options) DropdownMenuItem(value: o.$1, child: Text(o.$2, overflow: TextOverflow.ellipsis))],
            onChanged: (v) => setState(() => _c.values[s.key] = v),
          ),
        );
      case CheckSpec():
        return _help(
          s,
          Card(
            child: SwitchListTile(
              title: Text(s.label),
              value: _c.values[s.key] == true,
              onChanged: (v) => setState(() => _c.values[s.key] = v),
            ),
          ),
        );
      case PickSpec():
        final p = _c.picked[s.key];
        return _help(
          s,
          Card(
            clipBehavior: Clip.antiAlias,
            child: ListTile(
              title: Text(s.required ? '${s.label} *' : s.label, style: const TextStyle(fontSize: 12, color: Brand.graphiteSoft)),
              subtitle: Text(
                p == null ? 'Choose' : (s.titleOf?.call(p) ?? (p.str('name').isNotEmpty ? p.str('name') : p.str('number'))),
                style: TextStyle(fontSize: 16, color: p == null ? Brand.graphiteSoft : Brand.graphite, fontWeight: FontWeight.w600),
              ),
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                if (p != null && !s.required)
                  IconButton(
                    icon: const Icon(Icons.clear),
                    onPressed: () => setState(() {
                      _c.picked[s.key] = null;
                      _c.values[s.key] = null;
                    }),
                  ),
                const Icon(Icons.chevron_right),
              ]),
              onTap: () async {
                final row = await Navigator.of(context).push<Json>(MaterialPageRoute(
                  builder: (_) => RecordPicker(
                    title: s.label,
                    path: s.path ?? '/r/${s.resource}',
                    listKey: s.listKey,
                    filter: s.filter,
                    status: s.status,
                    titleOf: s.titleOf,
                    subtitleOf: s.subtitleOf,
                  ),
                ));
                if (row == null) return;
                setState(() {
                  _c.picked[s.key] = row;
                  _c.values[s.key] = row.str('id');
                });
                s.onPicked?.call(row, _c);
              },
            ),
          ),
        );
      case LinesSpec():
        return _linesField(s);
    }
  }

  String _showDate(String v) {
    final day = f.date('${v.substring(0, 10)}T00:00:00+05:30');
    return v.length >= 16 ? '$day ${v.substring(11, 16)}' : day;
  }

  Future<void> _pickDate(DateSpec s) async {
    final cur = DateTime.tryParse((_c.values[s.key] as String?)?.substring(0, 10) ?? '') ?? DateTime.now();
    final d = await showDatePicker(context: context, initialDate: cur, firstDate: DateTime(2020), lastDate: DateTime(2040));
    if (d == null || !mounted) return;
    var v = '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
    if (s.withTime) {
      final t = await showTimePicker(context: context, initialTime: TimeOfDay.now());
      if (!mounted) return;
      final tt = t ?? TimeOfDay.now();
      v = '${v}T${tt.hour.toString().padLeft(2, '0')}:${tt.minute.toString().padLeft(2, '0')}';
    }
    setState(() => _c.values[s.key] = v);
  }

  Widget _linesField(LinesSpec s) {
    final ls = _c.lines[s.key]!;
    final withRate = s.mode != LineMode.recipe;
    final total = ls.fold<double>(0, (t, l) => t + (double.tryParse(l.qty.text) ?? 0) * (double.tryParse(l.rate.text) ?? 0));
    Future<void> add() async {
      final sale = s.mode == LineMode.sale;
      final row = await Navigator.of(context).push<Json>(MaterialPageRoute(
        builder: (_) => RecordPicker(
          title: 'Add item',
          path: sale ? '/items' : '/r/items',
          listKey: sale ? 'items' : 'rows',
          subtitleOf: (r) => sale
              ? '${r.str('sku')} · in stock ${f.qty(r.numv('onHand'), r.str('unit'))}'
              : '${r.str('sku')} · ${f.titleCase(r.str('type'))}',
        ),
      ));
      if (row == null) return;
      final rate = switch (s.mode) {
        LineMode.sale => row.numv('sellingPrice'),
        LineMode.purchase || LineMode.receipt => row.numv('purchasePrice'),
        LineMode.recipe => 0,
      };
      setState(() => ls.add(_Line(row, rate: rate)));
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(s.label, trailing: TextButton.icon(onPressed: add, icon: const Icon(Icons.add), label: const Text('Add item'))),
      if (ls.isEmpty)
        Card(child: InkWell(onTap: add, child: const EmptyView('No items yet. Tap to add one.', icon: Icons.add_shopping_cart))),
      for (final l in ls)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 8, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(l.item.str('name'), style: const TextStyle(fontWeight: FontWeight.w600))),
                  IconButton(
                    tooltip: 'Remove',
                    icon: const Icon(Icons.close),
                    onPressed: () => setState(() {
                      ls.remove(l);
                      l.dispose();
                    }),
                  ),
                ]),
                Row(children: [
                  Expanded(
                    child: TextField(
                      controller: l.qty,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(labelText: 'Qty (${l.item.str('unit')})', isDense: true),
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  if (withRate) ...[
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: l.rate,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: const InputDecoration(labelText: 'Rate ₹', isDense: true),
                        onChanged: (_) => setState(() {}),
                      ),
                    ),
                  ],
                  const SizedBox(width: 8),
                ]),
                if (s.mode == LineMode.receipt) ...[
                  const SizedBox(height: 8),
                  TextField(controller: l.lot, decoration: const InputDecoration(labelText: 'Lot no *', isDense: true)),
                  const SizedBox(height: 4),
                  Row(children: [
                    Expanded(child: _lineDate('Mfg', l.mfg, (v) => setState(() => l.mfg = v))),
                    Expanded(child: _lineDate('Expiry', l.expiry, (v) => setState(() => l.expiry = v))),
                  ]),
                ],
              ]),
            ),
          ),
        ),
      if (withRate && ls.isNotEmpty)
        Align(
          alignment: Alignment.centerRight,
          child: Text('Before GST ${f.rupees(total, paise: true)}', style: const TextStyle(fontWeight: FontWeight.w700)),
        ),
    ]);
  }

  Widget _lineDate(String label, String? value, ValueChanged<String?> set) => TextButton.icon(
        onPressed: () async {
          final d = await showDatePicker(
            context: context,
            initialDate: DateTime.tryParse(value ?? '') ?? DateTime.now(),
            firstDate: DateTime(2020),
            lastDate: DateTime(2040),
          );
          if (d != null) {
            set('${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}');
          }
        },
        icon: const Icon(Icons.event, size: 18),
        label: Text(value == null || value.isEmpty ? '$label: not set' : '$label: ${f.date('${value.substring(0, 10)}T00:00:00+05:30')}'),
      );
}

/// Searchable list that pops with the chosen row.
class RecordPicker extends StatefulWidget {
  const RecordPicker({
    super.key,
    required this.title,
    required this.path,
    this.listKey = 'rows',
    this.filter = '',
    this.status = '',
    this.titleOf,
    this.subtitleOf,
  });
  final String title;
  final String path;
  final String listKey;
  final String filter;
  final String status;
  final String Function(Json row)? titleOf;
  final String Function(Json row)? subtitleOf;

  @override
  State<RecordPicker> createState() => _RecordPickerState();
}

class _RecordPickerState extends State<RecordPicker> {
  String _q = '';
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SearchField(
            hint: 'Search',
            onChanged: (v) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 300), () => setState(() => _q = v.trim()));
            },
          ),
        ),
        Expanded(
          child: Loader<Json>(
            key: ValueKey(_q),
            load: () => SessionScope.api(context)
                .get(widget.path, query: {'q': _q, 'filter': widget.filter, 'status': widget.status}),
            builder: (context, data, _) {
              final rows = data.list(widget.listKey);
              if (rows.isEmpty) return const EmptyView('Nothing matches');
              return ListView.separated(
                itemCount: rows.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (context, i) {
                  final r = rows[i];
                  final title = widget.titleOf?.call(r) ?? (r.str('name').isNotEmpty ? r.str('name') : r.str('number'));
                  final sub = widget.subtitleOf?.call(r) ??
                      [r.str('sku'), r.str('city'), r.str('phone')].where((s) => s.isNotEmpty).join(' · ');
                  return ListTile(
                    title: Text(title),
                    subtitle: sub.isEmpty ? null : Text(sub),
                    onTap: () => Navigator.of(context).pop(r),
                  );
                },
              );
            },
          ),
        ),
      ]),
    );
  }
}

/// Push a form and return what it popped with.
Future<Object?> openForm(BuildContext context, Widget form) =>
    Navigator.of(context).push<Object?>(MaterialPageRoute(builder: (_) => form));
