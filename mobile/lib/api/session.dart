import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api_client.dart';

/// Where the sign-in token is kept between app launches.
abstract class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}

/// Android Keystore-backed storage, so the token never sits in plain files.
class SecureTokenStore implements TokenStore {
  static const _key = 'erp_token';
  final _storage = const FlutterSecureStorage();
  @override
  Future<String?> read() => _storage.read(key: _key);
  @override
  Future<void> write(String token) => _storage.write(key: _key, value: token);
  @override
  Future<void> clear() => _storage.delete(key: _key);
}

class MemoryTokenStore implements TokenStore {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String token) async => value = token;
  @override
  Future<void> clear() async => value = null;
}

class ErpUser {
  ErpUser({required this.id, required this.name, required this.email, required this.role, required this.roleLabel});
  factory ErpUser.fromJson(Json j) => ErpUser(
        id: j.str('id'),
        name: j.str('name'),
        email: j.str('email'),
        role: j.str('role'),
        roleLabel: j.str('roleLabel'),
      );
  final String id;
  final String name;
  final String email;
  final String role;
  final String roleLabel;

  bool get isFinance => role == 'SUPER_ADMIN' || role == 'ADMIN';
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
      final me = await api.get('/me');
      user = ErpUser.fromJson(me.obj('user'));
      state = SessionState.signedIn;
    } on ApiException catch (e) {
      if (e.unauthorized) {
        await _store.clear();
        api.token = null;
        state = SessionState.signedOut;
      } else {
        // Offline at launch: keep the saved sign-in and let screens show the error.
        state = SessionState.signedIn;
        user = ErpUser(id: '', name: '', email: '', role: 'STAFF', roleLabel: '');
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
    notice = null;
    state = SessionState.signedIn;
    notifyListeners();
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
