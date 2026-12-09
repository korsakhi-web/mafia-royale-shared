import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Stores Supabase's serialized auth session in OS-backed secure storage rather
/// than the SDK's default SharedPreferences storage.
class SecureSupabaseLocalStorage extends LocalStorage {
  static const String _sessionKey = 'mafia_royale_supabase_auth_session';

  final FlutterSecureStorage _storage;

  const SecureSupabaseLocalStorage({
    this._storage = const FlutterSecureStorage(),
  });

  @override
  Future<void> initialize() async {}

  @override
  Future<String?> accessToken() => _storage.read(key: _sessionKey);

  @override
  Future<bool> hasAccessToken() => _storage.containsKey(key: _sessionKey);

  @override
  Future<void> persistSession(String persistSessionString) =>
      _storage.write(key: _sessionKey, value: persistSessionString);

  @override
  Future<void> removePersistedSession() => _storage.delete(key: _sessionKey);
}
