import '../../models/auth_result.dart';
import '../auth_service.dart';
import '../session_service.dart';
import 'auth_state.dart';

class AuthController {
  final AuthService authService;
  final SessionService sessionService;

  AuthState _state = const AuthState();

  AuthController({
    required this.authService,
    required this.sessionService,
  });

  AuthState get state => _state;

  Future<AuthState> initialize() async {
    try {
      final result = await authService.restoreSession();
      if (result == null || result.session.isExpired) {
        await sessionService.clearIdentitySession();
        _state = const AuthState(status: AuthStatus.unauthenticated);
        return _state;
      }
      await _saveResult(result);
      return _state;
    } catch (error) {
      _state = AuthState(
        status: AuthStatus.error,
        errorMessage: error.toString(),
      );
      return _state;
    }
  }

  Future<AuthState> login({
    required String email,
    required String password,
  }) async {
    _state = _state.copyWith(
      status: AuthStatus.authenticating,
      clearError: true,
    );
    try {
      final result = await authService.login(email: email, password: password);
      await _saveResult(result);
      return _state;
    } catch (error) {
      _state = AuthState(
        status: AuthStatus.error,
        errorMessage: error.toString(),
      );
      rethrow;
    }
  }

  Future<AuthState> register({
    required String email,
    required String username,
    required String password,
    required String displayName,
    required String avatarCharacter,
    required String deviceInstallId,
    required String platform,
    required String publicKey,
    required String idempotencyKey,
  }) async {
    _state = _state.copyWith(
      status: AuthStatus.authenticating,
      clearError: true,
    );
    try {
      final result = await authService.register(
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
      await _saveResult(result);
      return _state;
    } catch (error) {
      _state = AuthState(
        status: AuthStatus.error,
        errorMessage: error.toString(),
      );
      rethrow;
    }
  }

  Future<void> sendPasswordRecovery({required String email}) =>
      authService.sendPasswordRecovery(email: email);

  Future<void> deleteAccount() async {
    // Keep the local identity/session intact if server-side deletion fails.
    // The server must not release device ownership unless deletion succeeds.
    await authService.deleteAccount();
    await sessionService.clearIdentitySession();
    _state = const AuthState(status: AuthStatus.unauthenticated);
  }

  Future<void> logout() async {
    try {
      await authService.logout();
    } finally {
      await sessionService.clearIdentitySession();
      _state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<void> _saveResult(AuthResult result) async {
    await sessionService.saveIdentitySession(result.session);
    _state = AuthState(
      status: AuthStatus.authenticated,
      user: result.user,
      session: result.session,
    );
  }
}
