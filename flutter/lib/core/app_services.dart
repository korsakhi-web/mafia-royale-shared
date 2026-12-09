import '../services/auth/auth_controller.dart';
import '../services/auth_service.dart';
import '../services/auth/auth_repository.dart';
import '../services/auth/auth_provider.dart';
import '../services/secure_session_service.dart';
import '../services/session_service.dart';
import '../services/storage/secure_session_storage.dart';

class AppServices {
  AppServices._() {
    secureSessionStorage = const SecureSessionStorage();

    sessionService = SecureSessionService(
      storage: secureSessionStorage,
    );
  }

  static final AppServices instance = AppServices._();

  late final SecureSessionStorage secureSessionStorage;
  late final SessionService sessionService;

  AuthController? _authController;

  AuthController get authController {
    final controller = _authController;

    if (controller == null) {
      throw StateError(
        'AuthProvider has not been configured yet.',
      );
    }

    return controller;
  }

  void configureAuthProvider(AuthProvider provider) {
    if (_authController != null) {
      throw StateError('Authentication is already configured.');
    }

    final repository = AuthRepository(provider: provider);
    final authService = AuthService(repository: repository);

    _authController = AuthController(
      authService: authService,
      sessionService: sessionService,
    );
  }


  bool get isAuthConfigured => _authController != null;

  AuthController? get configuredAuthController => _authController;

  Future<void> initializeAuthentication() async {
    final controller = _authController;

    if (controller == null) {
      throw StateError(
        'Authentication is not configured. No AuthProvider is available.',
      );
    }

    await controller.initialize();
  }

}
