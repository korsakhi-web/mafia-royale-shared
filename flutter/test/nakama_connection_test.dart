import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mafia_game/services/nakama_service.dart';

void main() {
  test(
    'Nakama gRPC connection test',
    () async {
      final connected = await NakamaService.checkConnection();

      expect(connected, isTrue);
    },
    skip: Platform.environment['CI'] == 'true'
        ? 'Real Nakama server is not available in GitHub Actions.'
        : false,
  );
}
