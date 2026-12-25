import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../widgets/common.dart';

/// The web forms' option lists (/meta), fetched once per app run.
class Meta {
  static Json? _cache;

  static Future<Json> load(BuildContext context) async {
    return _cache ??= await SessionScope.api(context).get('/meta');
  }

  static List<(String, String)> options(Json meta, String key) =>
      [for (final o in meta.list(key)) (o.str('value'), o.str('label'))];

  static String label(Json meta, String key, String value) {
    for (final o in meta.list(key)) {
      if (o.str('value') == value) return o.str('label');
    }
    return value;
  }
}

const docStatuses = [('DRAFT', 'Draft'), ('CONFIRMED', 'Confirmed'), ('COMPLETED', 'Completed'), ('CANCELLED', 'Cancelled')];
const paymentModes = [('CASH', 'Cash'), ('UPI', 'UPI'), ('NEFT', 'NEFT / bank'), ('CHEQUE', 'Cheque'), ('OTHER', 'Other')];
const channels = [('B2B', 'B2B'), ('B2C', 'B2C')];
const partyKinds = [('CUSTOMER', 'Customer'), ('SUPPLIER', 'Supplier'), ('BOTH', 'Customer and supplier')];
const roles = [('LIMITED', 'Limited staff'), ('STAFF', 'Staff'), ('ADMIN', 'Admin'), ('SUPER_ADMIN', 'Super Admin')];
