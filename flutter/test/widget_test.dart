import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mafia_game/main.dart';

void main() {
  testWidgets('Mafia Royale app starts successfully', (WidgetTester tester) async {
    await tester.pumpWidget(const MafiaApp());

    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
