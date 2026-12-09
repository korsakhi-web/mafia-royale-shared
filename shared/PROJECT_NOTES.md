# Mafia Royale - Project Notes

## 1. Project Overview
- Project name: Mafia Royale
- Framework: Flutter
- Language: Dart
- Target platform: Android
- Development OS: Linux Mint XFCE 22.3
- Test device: Redmi Note 11
- Android version: 13

## 2. Development Environment
- Flutter: 3.47.9 stable
- Dart: 3.13.7
- Java: 17.0.21
- Android SDK: API 36.1.0
- Flutter SDK: ~/development/flutter
- Android SDK: ~/Android/Sdk

## 3. Project Location
~/Projects/mafia_game

## 4. Game Flow
1. Loading Screen
2. Character Selection
3. Login / Registration
4. Main Page / Profile
5. Enter Game Room
6. Select In-Game Avatar

## 5. Main Characters
1. Victor Black
2. Victoria Rossi
3. Don Carlo
4. Alexia Morgan
5. Arthur Graves

The selected character is the player's visual profile character.
The in-game avatar is selected separately.

## 6. Design Direction
- Royal blue and gold color palette
- Luxurious royal hall atmosphere
- MAFIA ROYALE logo
- Character portraits and names
- Custom blue and gold selection button

## 7. Important Files
- lib/main.dart
- lib/loading_screen.dart
- lib/character_selection_screen.dart
- assets/images/
- assets/images/characters/

## 8. Character Images
Character throne images are stored in:
assets/images/characters/

## 9. Background Images
- mafia_royale_background.png
- royal_hall_background.webp
- profile_background.webp

These are stored in assets/images/.

## 10. Flutter Assets
The pubspec.yaml currently includes:
- assets/images/
- assets/images/characters/

## 11. Running the App
Connect the Redmi Note 11 with USB debugging enabled.

Run:
cd ~/Projects/mafia_game && PUB_HOSTED_URL=https://pub.flutter-io.cn FLUTTER_STORAGE_BASE_URL=https://storage.flutter-io.cn flutter run -d bb8651ff

For downloading dependencies:
PUB_HOSTED_URL=https://pub.flutter-io.cn FLUTTER_STORAGE_BASE_URL=https://storage.flutter-io.cn flutter pub get

## 12. Important Development Notes
- Do not use Android Emulator. Test on the physical phone.
- Do not use Linux desktop or Chrome as the target platform.
- Keep Gradle memory settings at 2G unless there is a specific reason to change them.
- Make changes one step at a time and test on the phone.
- Do not replace the custom royal selection button without explicit approval.

## 13. Current Progress at Backup Time
- Flutter environment configured.
- Android device recognized.
- App successfully launched on the physical phone.
- Loading screen implemented.
- Character selection screen implemented.
- Character navigation arrows positioned and working.
- Horizontal swipe navigation implemented.
- Character animations implemented.
- Character selection screen analyzed with no serious errors.

## 14. Backup Information
Backup folder:
~/Backups

Main backup archive:
mafia_game_backup_2026-11-14_04-27.tar.gz

Additional backup files:
- mafia_game_pubspec.yaml
- mafia_game_pubspec.lock
- flutter_doctor.txt
- mafia_game_file_list.txt

The main archive passed the tar integrity listing test.

## 15. Next Development Goal
Continue development from the current project state.
Update this document whenever important screens, design decisions, or development settings change.
