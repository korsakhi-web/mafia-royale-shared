import 'app_user.dart';
import 'auth_session.dart';

class AuthResult {
  final AppUser user;
  final AuthSession session;

  const AuthResult({
    required this.user,
    required this.session,
  });
}
