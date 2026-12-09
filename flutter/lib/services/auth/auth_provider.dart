import '../../models/app_user.dart';
import '../../models/auth_result.dart';

/// Provider boundary for the identity system.
///
/// Registration is intentionally delegated to one server-side operation
/// (`register-account`). A concrete provider must not create the Auth user,
/// profile, and device ownership as separate client-side operations.
abstract class AuthProvider {
  Future<AuthResult> register({
    required String email,
    required String username,
    required String password,
    required String displayName,
    required String avatarCharacter,
    required String deviceInstallId,
    required String platform,
    required String publicKey,
    required String idempotencyKey,
  });

  Future<AuthResult> login({
    required String email,
    required String password,
  });

  Future<AppUser?> getCurrentUser();

  /// Restores the provider SDK's persisted session, or returns null.
  Future<AuthResult?> restoreSession();

  /// Must not reveal whether an account exists for [email].
  Future<void> sendPasswordRecovery({required String email});

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  });

  Future<void> logout();

  /// The provider must release device ownership only after server-confirmed
  /// account deletion succeeds.
  Future<void> deleteAccount();
}
