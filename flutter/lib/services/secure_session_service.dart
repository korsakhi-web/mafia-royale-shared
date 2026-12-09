import '../models/auth_session.dart';
import 'session_service.dart';
import 'storage/secure_session_storage.dart';

class SecureSessionService implements SessionService {
  final SecureSessionStorage storage;

  const SecureSessionService({
    required this.storage,
  });

  @override
  Future<void> saveIdentitySession(AuthSession session) {
    return storage.saveIdentitySession({
      'userId': session.userId,
      'expiresAt': session.expiresAt?.toIso8601String(),
      'refreshExpiresAt':
          session.refreshExpiresAt?.toIso8601String(),
    });
  }

  @override
  Future<AuthSession?> getIdentitySession() async {
    final data = await storage.readIdentitySession();

    if (data == null) {
      return null;
    }

    final userId = data['userId'];
    if (userId is! String || userId.isEmpty) {
      await clearIdentitySession();
      return null;
    }

    DateTime? parseDate(dynamic value) {
      if (value == null) return null;
      if (value is! String) {
        throw const FormatException('Invalid session date.');
      }
      return DateTime.parse(value);
    }

    try {
      return AuthSession(
        userId: userId,
        expiresAt: parseDate(data['expiresAt']),
        refreshExpiresAt: parseDate(data['refreshExpiresAt']),
      );
    } on FormatException {
      await clearIdentitySession();
      return null;
    }
  }

  @override
  Future<void> clearIdentitySession() {
    return storage.clearIdentitySession();
  }

  @override
  Future<bool> hasValidIdentitySession() async {
    final session = await getIdentitySession();
    return session != null && !session.isExpired;
  }
}
