import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import 'character_selection_screen.dart';
import 'core/app_services.dart';
import 'nakama_connection_test_screen.dart';
import 'profile_screen.dart';
import 'services/character_identity.dart';

class LoadingScreen extends StatefulWidget {
  const LoadingScreen({super.key});

  @override
  State<LoadingScreen> createState() => _LoadingScreenState();
}

class _LoadingScreenState extends State<LoadingScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final String _selectedImage;

  Timer? _navigationTimer;
  bool _openingConnectionTest = false;
  late final Future<void> _authInitialization;

  final List<String> _characters = [
    'assets/images/01_pedarfekr.webp',
    'assets/images/02_arthur.webp',
    'assets/images/03_woman_red.webp',
    'assets/images/04_man_panther.webp',
    'assets/images/05_woman_green.webp',
  ];

  @override
  void initState() {
    super.initState();

    _selectedImage =
        _characters[Random().nextInt(_characters.length)];

    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
    )..repeat();

    _authInitialization = _initializeAuthentication();
    _startNavigationTimer();
  }

  void _startNavigationTimer() {
    _navigationTimer?.cancel();

    _navigationTimer = Timer(
      const Duration(seconds: 3),
      () {
        if (!mounted || _openingConnectionTest) return;

        _continueAfterInitialization();
      },
    );
  }

  Future<void> _initializeAuthentication() async {
    final services = AppServices.instance;
    if (!services.isAuthConfigured) return;
    try {
      await services.initializeAuthentication();
    } catch (_) {
      // A failed restore must fail closed and return to the login flow.
    }
  }

  Future<void> _continueAfterInitialization() async {
    try {
      await _authInitialization.timeout(const Duration(seconds: 12));
    } on TimeoutException {
      // Do not leave the launch screen blocked by an unavailable auth service.
    }
    if (!mounted) return;

    final controller = AppServices.instance.configuredAuthController;
    final state = controller?.state;
    final user = state?.user;
    if (state?.isAuthenticated == true && user != null) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => ProfileScreen(
            selectedCharacter: CharacterIdentity.displayName(
              user.avatarCharacterId ?? user.appearanceCharacterId,
            ),
            username: user.username,
            userRole: 'user',
          ),
        ),
      );
      return;
    }
    _continueToCharacterSelection();
  }


  void _continueToCharacterSelection() {
    if (!mounted) return;
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(
        builder: (context) => const CharacterSelectionScreen(),
      ),
    );
  }

  Future<void> _openConnectionTest() async {
    if (_openingConnectionTest) return;

    _openingConnectionTest = true;
    _navigationTimer?.cancel();

    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => const NakamaConnectionTestScreen(),
      ),
    );

    if (!mounted) return;

    _continueToCharacterSelection();
  }

  @override
  void dispose() {
    _navigationTimer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF102B59),
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(
            _selectedImage,
            width: double.infinity,
            height: double.infinity,
            fit: BoxFit.cover,
            alignment: Alignment.center,
          ),

          Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Colors.black.withValues(alpha: 0.15),
                  Colors.black.withValues(alpha: 0.2),
                  const Color(0xFF080D18),
                ],
                stops: const [0.0, 0.45, 1.0],
              ),
            ),
          ),

          Positioned(
            left: 0,
            right: 0,
            bottom: 65,
            child: Column(
              children: [
                AnimatedBuilder(
                  animation: _controller,
                  builder: (context, child) {
                    return Transform.rotate(
                      angle: _controller.value * 2 * pi,
                      child: child,
                    );
                  },
                  child: const SizedBox(
                    width: 53,
                    height: 53,
                    child: Stack(
                      children: [
                        Align(
                          alignment: Alignment.topCenter,
                          child: _LoadingDot(
                            color: Color(0xFF2589FF),
                          ),
                        ),
                        Align(
                          alignment: Alignment.bottomLeft,
                          child: _LoadingDot(
                            color: Color(0xFFB36BFF),
                          ),
                        ),
                        Align(
                          alignment: Alignment.bottomRight,
                          child: _LoadingDot(
                            color: Color(0xFFFFC857),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                const SizedBox(height: 18),

                const Text(
                  'نسخه 1.0.0',
                  textDirection: TextDirection.rtl,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: Colors.white70,
                    letterSpacing: 1,
                  ),
                ),
              ],
            ),
          ),

          Positioned(
            left: 0,
            right: 0,
            bottom: 12,
            child: Center(
              child: TextButton.icon(
                onPressed: _openingConnectionTest
                    ? null
                    : _openConnectionTest,
                icon: const Icon(
                  Icons.wifi_tethering_rounded,
                  size: 15,
                  color: Colors.white54,
                ),
                label: const Text(
                  'آزمایش اتصال سرور',
                  style: TextStyle(
                    fontSize: 11,
                    color: Colors.white54,
                    fontWeight: FontWeight.w400,
                  ),
                ),
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 5,
                  ),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _LoadingDot extends StatelessWidget {
  final Color color;

  const _LoadingDot({required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 18,
      height: 18,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.7),
            blurRadius: 10,
            spreadRadius: 2,
          ),
        ],
      ),
    );
  }
}
