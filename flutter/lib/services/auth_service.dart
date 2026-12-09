import '../models/app_user.dart';
import '../models/auth_result.dart';
import 'auth/auth_repository.dart';

class AuthService {
  final AuthRepository repository;

  const AuthService({required this.repository});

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
  }) => repository.register(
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

  Future<AuthResult> login({
    required String email,
    required String password,
  }) => repository.login(email: email, password: password);

  Future<AuthResult?> restoreSession() => repository.restoreSession();

  Future<AppUser?> getCurrentUser() => repository.getCurrentUser();

  Future<void> sendPasswordRecovery({required String email}) =>
      repository.sendPasswordRecovery(email: email);

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) => repository.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );

  Future<void> logout() => repository.logout();

  Future<void> deleteAccount() => repository.deleteAccount();
}
