import 'package:flutter_test/flutter_test.dart';
import 'package:mafia_game/services/auth_validator.dart';

void main() {
  group('AuthValidator email', () {
    test('requires a valid email', () {
      expect(AuthValidator.validateEmail(''), isNotNull);
      expect(AuthValidator.validateEmail('not-an-email'), isNotNull);
      expect(AuthValidator.validateEmail('player@example.com'), isNull);
    });
  });

  group('AuthValidator password', () {
    test('requires eight characters, an English letter and a number', () {
      expect(AuthValidator.validatePassword('abc123'), isNotNull);
      expect(AuthValidator.validatePassword('abcdefgh'), isNotNull);
      expect(AuthValidator.validatePassword('12345678'), isNotNull);
      expect(AuthValidator.validatePassword('abc12345'), isNull);
    });
  });

  group('AuthValidator username and display name', () {
    test('username is required and restricted to English letters/numbers', () {
      expect(AuthValidator.validateUsername(''), isNotNull);
      expect(AuthValidator.validateUsername('نام'), isNotNull);
      expect(AuthValidator.validateUsername('mafia123'), isNull);
    });

    test('display name is required but may contain spaces and Persian text', () {
      expect(AuthValidator.validateDisplayName('  '), isNotNull);
      expect(AuthValidator.validateDisplayName('مافیا کینگ'), isNull);
    });
  });
}
