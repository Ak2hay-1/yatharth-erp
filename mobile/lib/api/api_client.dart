import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../brand.dart';

/// A failed API call, with a message fit to show staff.
class ApiException implements Exception {
  ApiException(this.message, {this.status = 0});
  final String message;
  final int status;
  bool get unauthorized => status == 401;
  @override
  String toString() => message;
}

typedef Json = Map<String, dynamic>;

/// Talks to the ERP's JSON API (/api/mobile/v1) with the signed-in user's token.
class ApiClient {
  ApiClient({http.Client? client, Uri? base})
      : _client = client ?? http.Client(),
        _base = base ?? Brand.apiBase;

  final http.Client _client;
  final Uri _base;
  String? token;

  /// Called when the server says the token is no longer valid.
  void Function()? onUnauthorized;

  Uri _uri(String path, [Map<String, String?>? query]) {
    final q = <String, String>{};
    query?.forEach((k, v) {
      if (v != null && v.isNotEmpty) q[k] = v;
    });
    final basePath = _base.path.endsWith('/') ? _base.path.substring(0, _base.path.length - 1) : _base.path;
    return _base.replace(path: '$basePath$path', queryParameters: q.isEmpty ? null : q);
  }

  Map<String, String> get _headers => {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<Json> get(String path, {Map<String, String?>? query}) =>
      _send(() => _client.get(_uri(path, query), headers: _headers));

  Future<Json> post(String path, [Object? body]) =>
      _send(() => _client.post(_uri(path), headers: _headers, body: jsonEncode(body ?? const {})));

  /// Downloads a file; returns bytes with the server's file name and type.
  Future<({List<int> bytes, String name, String mime})> download(String path) async {
    final res = await _raw(() => _client.get(_uri(path), headers: _headers), timeout: 90);
    final disposition = res.headers['content-disposition'] ?? '';
    final m = RegExp(r'filename="?([^";]+)"?').firstMatch(disposition);
    return (
      bytes: res.bodyBytes,
      name: m?.group(1) ?? path.split('/').last,
      mime: (res.headers['content-type'] ?? 'application/octet-stream').split(';').first,
    );
  }

  /// Sends a form with files (multipart), e.g. complaint photos or documents.
  Future<Json> postMultipart(String path, Map<String, String> fields, List<http.MultipartFile> files) {
    return _send(() async {
      final req = http.MultipartRequest('POST', _uri(path))
        ..headers.addAll({'Accept': 'application/json', if (token != null) 'Authorization': 'Bearer $token'})
        ..fields.addAll(fields)
        ..files.addAll(files);
      return http.Response.fromStream(await _client.send(req));
    }, timeout: 120);
  }

  Future<http.Response> _raw(Future<http.Response> Function() request, {int timeout = 30}) async {
    http.Response res;
    try {
      res = await request().timeout(Duration(seconds: timeout));
    } on SocketException {
      throw ApiException('No internet connection. Check your network and try again.');
    } on TimeoutException {
      throw ApiException('The ERP is taking too long to answer. Please try again.');
    } on http.ClientException {
      throw ApiException('Could not reach the ERP. Please try again.');
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return res;
    String message = 'The ERP returned an error (${res.statusCode}).';
    try {
      final decoded = jsonDecode(res.body);
      if (decoded is Map && decoded['error'] is String) message = decoded['error'] as String;
    } on FormatException {
      if (res.statusCode == 404 && res.body.length < 120 && res.body.isNotEmpty) message = res.body;
    }
    if (res.statusCode == 401) onUnauthorized?.call();
    throw ApiException(message, status: res.statusCode);
  }

  Future<Json> _send(Future<http.Response> Function() request, {int timeout = 30}) async {
    http.Response res;
    try {
      res = await request().timeout(Duration(seconds: timeout));
    } on SocketException {
      throw ApiException('No internet connection. Check your network and try again.');
    } on TimeoutException {
      throw ApiException('The ERP is taking too long to answer. Please try again.');
    } on http.ClientException {
      throw ApiException('Could not reach the ERP. Please try again.');
    }
    Json body = const {};
    if (res.body.isNotEmpty) {
      try {
        final decoded = jsonDecode(res.body);
        if (decoded is Map<String, dynamic>) body = decoded;
      } on FormatException {
        // Not JSON (for example a proxy error page).
      }
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    final message = body['error'] is String ? body['error'] as String : 'The ERP returned an error (${res.statusCode}).';
    if (res.statusCode == 401) onUnauthorized?.call();
    throw ApiException(message, status: res.statusCode);
  }
}

/// Small helpers for reading loosely typed JSON safely.
extension JsonRead on Json {
  String str(String key) => this[key] is String ? this[key] as String : (this[key]?.toString() ?? '');
  String? strOrNull(String key) => this[key] is String ? this[key] as String : null;
  double numv(String key) => this[key] is num ? (this[key] as num).toDouble() : 0;
  int intv(String key) => this[key] is num ? (this[key] as num).toInt() : 0;
  bool boolv(String key) => this[key] == true;
  Json obj(String key) => this[key] is Map<String, dynamic> ? this[key] as Json : <String, dynamic>{};
  List<Json> list(String key) =>
      this[key] is List ? (this[key] as List).whereType<Map<String, dynamic>>().toList() : const <Json>[];
}
