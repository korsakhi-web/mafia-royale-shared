import 'package:flutter_test/flutter_test.dart';
import 'package:mafia_game/models/app_user.dart';

void main() {
  test('AppUser parses the globally assigned referral code', () {
    final user = AppUser.fromJson({
      'id': 'user-uuid',
      'username': 'mafiaplayer',
      'display_name': 'Mafia King',
      'avatar_character': 'victor_black',
      'referral_code': '100',
      'created_at': '2026-12-04T00:00:00Z',
    });

    expect(user.referralCode, 100);
    expect(user.username, 'mafiaplayer');
  });

  test('AppUser tolerates missing referral code for legacy profiles', () {
    final user = AppUser.fromJson({
      'id': 'legacy-user',
      'username': 'legacy123',
      'display_name': 'Legacy Player',
    });

    expect(user.referralCode, isNull);
  });
}
