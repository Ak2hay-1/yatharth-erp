import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api_client.dart';

/// Where the sign-in token is kept between app launches.
abstract class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();

  /// The last GET /me answer, so the right sections show when the app opens offline.
  Future<String?> readProfile();
  Future<void> writeProfile(String json);
}

/// Android Keystore-backed storage, so the token never sits in plain files.
class SecureTokenStore implements TokenStore {
  static const _key = 'erp_token';
  static const _profileKey = 'erp_profile';
  final _storage = const FlutterSecureStorage();
  @override
  Future<String?> read() => _storage.read(key: _key);
  @override
  Future<void> write(String token) => _storage.write(key: _key, value: token);
  @override
  Future<void> clear() async {
    await _storage.delete(key: _key);
    await _storage.delete(key: _profileKey);
  }

  @override
  Future<String?> readProfile() => _storage.read(key: _profileKey);
  @override
  Future<void> writeProfile(String json) => _storage.write(key: _profileKey, value: json);
}

class MemoryTokenStore implements TokenStore {
  String? value;
  String? profile;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String token) async => value = token;
  @override
  Future<void> clear() async {
    value = null;
    profile = null;
  }

  @override
  Future<String?> readProfile() async => profile;
  @override
  Future<void> writeProfile(String json) async => profile = json;
}

/// Role lists, the same as the ERP's src/lib/permissions.ts.
const kOps = ['SUPER_ADMIN', 'ADMIN', 'STAFF'];
const kFinance = ['SUPER_ADMIN', 'ADMIN'];
const kManagement = ['SUPER_ADMIN', 'ADMIN'];
const kAllRoles = kOps;
const kSuperAdminOnly = ['SUPER_ADMIN'];

/// Sections the Super Admin can open for a limited staff account, in the web's order.
const kAreas = <(String, String, String)>[
  ('sales', 'Sales', 'Sales orders, samples, counter sale, invoices'),
  ('purchase', 'Purchase', 'Purchase orders, goods receipts'),
  ('inventory', 'Inventory', 'Stock, batches, movements, adjustments'),
  ('production', 'Production', 'Work orders, production batches'),
  ('quality', 'Quality', 'Complaints, SOPs, documents'),
  ('masters', 'Items & parties', 'Items, customers, suppliers, product images'),
  ('recipes', 'Recipes', 'Recipes and ingredients'),
  ('catalog', 'Costing & catalog', 'Product costing, labels, website catalog'),
  ('money', 'Bills & payments', 'Supplier bills, receipts and payments'),
  ('reports', 'Reports', 'Business figures, brand pages, downloads'),
];

/// Roles that open each section, used when the ERP sends no section list (older server).
const _sectionRoles = <String, (List<String>, List<String>)>{
  'sales': (kOps, kOps),
  'purchase': (kOps, kOps),
  'inventory': (kOps, kOps),
  'production': (kOps, kOps),
  'quality': (kOps, kOps),
  'masters': (kAllRoles, kManagement),
  'recipes': (kManagement, kManagement),
  'catalog': (kManagement, kManagement),
  'money': (kFinance, kFinance),
  'reports': (kFinance, <String>[]),
};

class ErpUser {
  ErpUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.roleLabel,
    Map<String, String>? sections,
    bool? canCancel,
    bool? canDelete,
  })  : sections = sections ?? _sectionsFromRole(role),
        canCancel = canCancel ?? kOps.contains(role),
        canDelete = canDelete ?? role == 'SUPER_ADMIN';

  factory ErpUser.fromJson(Json j) => ErpUser(
        id: j.str('id'),
        name: j.str('name'),
        email: j.str('email'),
        role: j.str('role'),
        roleLabel: j.str('roleLabel'),
      );

  /// From GET /me: the user plus `sections` and `can`, which the ERP works out on every request.
  factory ErpUser.fromMe(Json me) {
    final u = me.obj('user');
    final can = me.obj('can');
    final raw = me['sections'];
    Map<String, String>? sections;
    if (raw is Map) {
      sections = {
        for (final e in raw.entries)
          if (e.value == 'view' || e.value == 'edit') e.key.toString(): e.value as String,
      };
    }
    return ErpUser(
      id: u.str('id'),
      name: u.str('name'),
      email: u.str('email'),
      role: u.str('role'),
      roleLabel: u.str('roleLabel'),
      sections: sections,
      canCancel: can['cancel'] is bool ? can['cancel'] as bool : null,
      canDelete: can['delete'] is bool ? can['delete'] as bool : null,
    );
  }

  final String id;
  final String name;
  final String email;
  final String role;
  final String roleLabel;

  /// Section key to "view" or "edit". A section that is missing is closed.
  final Map<String, String> sections;

  /// Cancel and reverse documents (Staff, Admin, Super Admin).
  final bool canCancel;

  /// Delete and void records (Super Admin only).
  final bool canDelete;

  bool get isLimited => role == 'LIMITED';
  bool get isFinance => role == 'SUPER_ADMIN' || role == 'ADMIN';
  bool get isSuperAdmin => role == 'SUPER_ADMIN';

  bool canView(String area) => sections[area] == 'view' || sections[area] == 'edit';
  bool canEdit(String area) => sections[area] == 'edit';

  /// The ERP's one permission rule: these roles, or for limited staff one of these sections at this level.
  bool allowed(List<String> roles, {List<String> view = const [], List<String> edit = const []}) {
    if (!isLimited) return roles.contains(role);
    return view.any(canView) || edit.any(canEdit);
  }

  static Map<String, String> _sectionsFromRole(String role) {
    if (role == 'LIMITED') return const {};
    return {
      for (final e in _sectionRoles.entries)
        if (e.value.$2.contains(role))
          e.key: 'edit'
        else if (e.value.$1.contains(role))
          e.key: 'view',
    };
  }
}

enum SessionState { loading, signedOut, signedIn }

/// The signed-in user and the API client that carries their token.
class Session extends ChangeNotifier {
  Session({ApiClient? api, TokenStore? store})
      : api = api ?? ApiClient(),
        _store = store ?? SecureTokenStore() {
    this.api.onUnauthorized = () {
      if (state == SessionState.signedIn) signOut(expired: true);
    };
  }

  final ApiClient api;
  final TokenStore _store;
  SessionState state = SessionState.loading;
  ErpUser? user;
  String? notice;

  Future<void> restore() async {
    final token = await _store.read();
    if (token == null) {
      state = SessionState.signedOut;
      notifyListeners();
      return;
    }
    api.token = token;
    try {
      user = await _loadMe();
      state = SessionState.signedIn;
    } on ApiException catch (e) {
      if (e.unauthorized) {
        await _store.clear();
        api.token = null;
        state = SessionState.signedOut;
      } else {
        // Offline at launch: keep the saved sign-in and let screens show the error.
        state = SessionState.signedIn;
        // Offline at launch: keep the saved sign-in and the sections from last time.
        user = await _savedMe() ?? ErpUser(id: '', name: '', email: '', role: 'LIMITED', roleLabel: '');
      }
    }
    notifyListeners();
  }

  Future<void> signIn(String email, String password) async {
    final res = await api.post('/auth/login', {'email': email.trim(), 'password': password});
    final token = res.str('token');
    if (token.isEmpty) throw ApiException('Sign-in failed. Please try again.');
    await _store.write(token);
    api.token = token;
    user = ErpUser.fromJson(res.obj('user'));
    try {
      // Sections and buttons come from /me, read again on every launch.
      user = await _loadMe();
    } on ApiException {
      // Keep the role from sign-in; the ERP still checks every request.
    }
    notice = null;
    state = SessionState.signedIn;
    notifyListeners();
  }

  Future<ErpUser> _loadMe() async {
    final me = await api.get('/me');
    await _store.writeProfile(jsonEncode(me));
    return ErpUser.fromMe(me);
  }

  Future<ErpUser?> _savedMe() async {
    try {
      final raw = await _store.readProfile();
      if (raw == null) return null;
      return ErpUser.fromMe(Map<String, dynamic>.from(jsonDecode(raw) as Map));
    } catch (_) {
      return null;
    }
  }

  /// Re-read sections and buttons, for example after the Super Admin changes them.
  Future<void> refreshAccess() async {
    try {
      user = await _loadMe();
      notifyListeners();
    } on ApiException {
      // Unchanged when offline.
    }
  }

  Future<void> signOut({bool expired = false}) async {
    await _store.clear();
    api.token = null;
    user = null;
    notice = expired ? 'Your sign-in has ended. Please sign in again.' : null;
    state = SessionState.signedOut;
    notifyListeners();
  }
}
