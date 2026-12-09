import '../../models/app_user.dart';
import '../../models/auth_session.dart';

enum AuthStatus {
  uninitialized,
  unauthenticated,
  authenticating,
  authenticated,
  error,
}

class AuthState {
  final AuthStatus status;
  final AppUser? user;
  final AuthSession? session;
  final String? errorMessage;

  const AuthState({
    this.status = AuthStatus.uninitialized,
    this.user,
    this.session,
    this.errorMessage,
  });

  bool get isAuthenticated =>
      status == AuthStatus.authenticated &&
      user != null &&
      session != null &&
      !session!.isExpired;

  AuthState copyWith({
    AuthStatus? status,
    AppUser? user,
    AuthSession? session,
    String? errorMessage,
    bool clearUser = false,
    bool clearSession = false,
    bool clearError = false,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: clearUser ? null : user ?? this.user,
      session: clearSession ? null : session ?? this.session,
      errorMessage:
          clearError ? null : errorMessage ?? this.errorMessage,
    );
  }
}
