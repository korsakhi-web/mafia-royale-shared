import '../models/auth_session.dart';

abstract class SessionService {
  Future<void> saveIdentitySession(AuthSession session);

  Future<AuthSession?> getIdentitySession();

  Future<void> clearIdentitySession();

  Future<bool> hasValidIdentitySession();
}
