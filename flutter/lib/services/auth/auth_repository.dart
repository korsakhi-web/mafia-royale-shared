import '../../models/app_user.dart';
import '../../models/auth_result.dart';
import 'auth_provider.dart';

class AuthRepository {
  final AuthProvider provider;

  const AuthRepository({required this.provider});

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
  }) {
    return provider.register(
      email: email,
      username: username,
      password: password,
      displayName: displayName,
      avatarCharacter: avatarCharacter,
      deviceInstallId: deviceInstallId,
      platform: platform,
      publicKey: publicKey,
      idempotencyKey: idempotencyKey,
    );
  }

  Future<AuthResult> login({
    required String email,
    required String password,
  }) => provider.login(email: email, password: password);

  Future<AuthResult?> restoreSession() => provider.restoreSession();

  Future<AppUser?> getCurrentUser() => provider.getCurrentUser();

  Future<void> sendPasswordRecovery({required String email}) =>
      provider.sendPasswordRecovery(email: email);

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) => provider.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );

  Future<void> logout() => provider.logout();

  Future<void> deleteAccount() => provider.deleteAccount();
}
