import '../../models/auth_session.dart';
import 'package:nakama/nakama.dart';

abstract class NakamaAuthBridge {
  Future<Session> establishSession({
    required AuthSession identitySession,
  });

  Future<Session> refreshSession({
    required Session session,
  });

  Future<void> logout({
    required Session session,
  });
}
