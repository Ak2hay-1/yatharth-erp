/// Formatting for money, quantities and dates, Indian style, without extra packages.
library;

String _group(String digits) {
  // Indian grouping: last three digits, then pairs. 1234567 -> 12,34,567
  if (digits.length <= 3) return digits;
  final last3 = digits.substring(digits.length - 3);
  var rest = digits.substring(0, digits.length - 3);
  final parts = <String>[];
  while (rest.length > 2) {
    parts.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) parts.insert(0, rest);
  return '${parts.join(',')},$last3';
}

String rupees(num value, {bool paise = false}) {
  final negative = value < 0;
  final fixed = value.abs().toStringAsFixed(paise ? 2 : 0);
  final dot = fixed.indexOf('.');
  final whole = dot == -1 ? fixed : fixed.substring(0, dot);
  final frac = dot == -1 ? '' : fixed.substring(dot);
  return '${negative ? '-' : ''}₹${_group(whole)}$frac';
}

String qty(num value, [String unit = '']) {
  var s = value.toStringAsFixed(3);
  s = s.replaceFirst(RegExp(r'\.?0+$'), '');
  if (s == '-0') s = '0';
  return unit.isEmpty ? s : '$s $unit';
}

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// The ERP stores calendar dates as UTC instants; show them in India time.
DateTime? toIst(String? iso) {
  if (iso == null || iso.isEmpty) return null;
  final d = DateTime.tryParse(iso);
  if (d == null) return null;
  return d.toUtc().add(const Duration(hours: 5, minutes: 30));
}

String date(String? iso) {
  final d = toIst(iso);
  if (d == null) return '—';
  return '${d.day.toString().padLeft(2, '0')} ${_months[d.month - 1]} ${d.year}';
}

/// yyyy-mm-dd in India time, as the ERP's date fields expect.
String inputDate(DateTime d) {
  final ist = d.toUtc().add(const Duration(hours: 5, minutes: 30));
  return '${ist.year.toString().padLeft(4, '0')}-${ist.month.toString().padLeft(2, '0')}-${ist.day.toString().padLeft(2, '0')}';
}

/// Days from today (India time) to the date; negative when it has passed.
int? daysUntil(String? iso, {DateTime? now}) {
  final d = toIst(iso);
  if (d == null) return null;
  final today = toIst((now ?? DateTime.now()).toUtc().toIso8601String())!;
  final a = DateTime.utc(today.year, today.month, today.day);
  final b = DateTime.utc(d.year, d.month, d.day);
  return b.difference(a).inDays;
}

String titleCase(String enumValue) {
  if (enumValue.isEmpty) return enumValue;
  final s = enumValue.replaceAll('_', ' ').toLowerCase();
  return s[0].toUpperCase() + s.substring(1);
}
