import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureSessionStorage {
  static const String _identitySessionKey =
      'mafia_royale_identity_session';

  final FlutterSecureStorage _storage;

  const SecureSessionStorage({
    this._storage = const FlutterSecureStorage(),
  });

  Future<void> saveIdentitySession(
    Map<String, dynamic> session,
  ) async {
    await _storage.write(
      key: _identitySessionKey,
      value: jsonEncode(session),
    );
  }

  Future<Map<String, dynamic>?> readIdentitySession() async {
    final value = await _storage.read(
      key: _identitySessionKey,
    );

    if (value == null || value.isEmpty) {
      return null;
    }

    final decoded = jsonDecode(value);

    if (decoded is! Map) {
      throw const FormatException(
        'Invalid stored identity session.',
      );
    }

    return Map<String, dynamic>.from(decoded);
  }

  Future<void> clearIdentitySession() async {
    await _storage.delete(
      key: _identitySessionKey,
    );
  }
}
