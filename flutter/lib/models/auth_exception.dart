enum AuthErrorCode {
  invalidEmail,
  usernameAlreadyExists,
  invalidUsername,
  invalidPassword,
  invalidCredentials,
  emailAlreadyExists,
  emailNotVerified,
  deviceAlreadyRegistered,
  invalidCharacter,
  emailRateLimited,
  networkError,
  sessionExpired,
  accountNotFound,
  accountDeleteFailed,
  serverError,
  unknown,
}

class AuthException implements Exception {
  final AuthErrorCode code;
  final String message;

  const AuthException({required this.code, required this.message});

  @override
  String toString() => message;
}
