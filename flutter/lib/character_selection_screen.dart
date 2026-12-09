
import 'package:flutter/material.dart';
import 'login_screen.dart';

class CharacterSelectionScreen extends StatefulWidget {
  const CharacterSelectionScreen({super.key});

  @override
  State<CharacterSelectionScreen> createState() =>
      _CharacterSelectionScreenState();
}

class _CharacterSelectionScreenState
    extends State<CharacterSelectionScreen>
    with SingleTickerProviderStateMixin {

  int selectedIndex = 0;

  late final AnimationController _zoomController;
  late final Animation<double> _zoomAnimation;

  final List<Map<String, String>> characters = [
    {
      'name': 'VICTOR BLACK',
      'image': 'assets/images/characters/victor_black_throne.webp',
    },
    {
      'name': 'VICTORIA ROSSI',
      'image': 'assets/images/characters/victoria_rossi_throne.webp',
    },
    {
      'name': 'DON CARLO',
      'image': 'assets/images/characters/don_carlo_throne.webp',
    },
    {
      'name': 'ALEXIA MORGAN',
      'image': 'assets/images/characters/alexia_morgan_new.webp',
    },
    {
      'name': 'ARTHUR GRAVES',
      'image': 'assets/images/characters/arthur_graves_throne.webp',
    },
  ];

  @override
  void initState() {
    super.initState();

    _zoomController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 3000),
    );

    _zoomAnimation = TweenSequence<double>([
      TweenSequenceItem(
        tween: Tween(begin: 1.0, end: 1.06).chain(
          CurveTween(curve: Curves.easeInOut),
        ),
        weight: 35,
      ),
      TweenSequenceItem(
        tween: ConstantTween(1.06),
        weight: 15,
      ),
      TweenSequenceItem(
        tween: Tween(begin: 1.06, end: 1.0).chain(
          CurveTween(curve: Curves.easeInOut),
        ),
        weight: 35,
      ),
      TweenSequenceItem(
        tween: ConstantTween(1.0),
        weight: 15,
      ),
    ]).animate(_zoomController);

    _zoomController.repeat();
  }

  @override
  void dispose() {
    _zoomController.dispose();
    super.dispose();
  }

  void nextCharacter() {
    setState(() {
      selectedIndex = (selectedIndex + 1) % characters.length;
    });
  }

  void previousCharacter() {
    setState(() {
      selectedIndex =
          (selectedIndex - 1 + characters.length) % characters.length;
    });
  }

  void selectCharacter() {
    final selectedName = characters[selectedIndex]['name']!
        .split(' ')
        .map((word) =>
            '${word[0]}${word.substring(1).toLowerCase()}')
        .join(' ');

    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => LoginScreen(
          selectedCharacter: selectedName,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final screenWidth = MediaQuery.of(context).size.width;

    return Scaffold(
      backgroundColor: const Color(0xFF050A14),
      body: SafeArea(
        child: Directionality(
          textDirection: TextDirection.rtl,
          child: Stack(
            children: [
              Positioned.fill(
                child: Image.asset(
                  'assets/images/mafia_royale_background.png',
                  fit: BoxFit.cover,
                  alignment: Alignment.center,
                ),
              ),
              Positioned.fill(
                child: Container(color: Colors.transparent),
              ),
              Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: RadialGradient(
                      center: const Alignment(0, -0.15),
                      radius: 1.15,
                      colors: [
                        const Color(0xFF142E4B).withValues(alpha: 0.18),
                        const Color(0xFF091525).withValues(alpha: 0.12),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
              Positioned(
                top: 80,
                left: -100,
                child: _glow(const Color(0xFF1267B5), 230),
              ),
              Positioned(
                top: 150,
                right: -100,
                child: _glow(const Color(0xFFFFC857), 190),
              ),
              Positioned(
                bottom: 80,
                left: screenWidth * 0.25,
                child: _glow(const Color(0xFF174C86), 230),
              ),
              Column(
                children: [
                  const SizedBox(height: 12),
                  Expanded(
                    child: GestureDetector(
                      onHorizontalDragEnd: (details) {
                        final velocity =
                            details.primaryVelocity ?? 0;

                        if (velocity < -50) {
                          nextCharacter();
                        } else if (velocity > 50) {
                          previousCharacter();
                        }
                      },
                      child: LayoutBuilder(
                        builder: (context, constraints) {
                          const offsets = [-1, 1, 0];

                          return Stack(
                            alignment: Alignment.center,
                            clipBehavior: Clip.none,
                            children: [
                              ...List.generate(3, (position) {
                                final offset = offsets[position];
                                final index =
                                    (selectedIndex + offset + 5) % 5;
                                final isSelected = offset == 0;

                                final imageWidth = isSelected
                                    ? constraints.maxWidth * 0.60
                                    : constraints.maxWidth * 0.50;

                                final imageHeight = isSelected
                                    ? constraints.maxHeight * 0.88
                                    : constraints.maxHeight * 0.66;

                                double left;

                                if (offset == -1) {
                                  left = -imageWidth * 0.30;
                                } else if (offset == 1) {
                                  left = constraints.maxWidth -
                                      imageWidth * 0.70;
                                } else {
                                  left =
                                      (constraints.maxWidth - imageWidth) / 2;
                                }

                                return AnimatedPositioned(
                                  key: ValueKey(
                                    characters[index]['name'],
                                  ),
                                  duration:
                                      const Duration(milliseconds: 400),
                                  curve: Curves.easeInOutCubicEmphasized,
                                  left: left,
                                  top: (isSelected
                                          ? 0
                                          : constraints.maxHeight * 0.18) +
                                      140,
                                  width: imageWidth,
                                  height: imageHeight,
                                  child: GestureDetector(
                                    onTap: () {
                                      setState(() {
                                        selectedIndex = index;
                                      });
                                    },
                                    child: AnimatedOpacity(
                                      duration:
                                          const Duration(milliseconds: 550),
                                      opacity: isSelected ? 1 : 0.78,
                                      child: AnimatedBuilder(
                                        animation: _zoomAnimation,
                                        child: AnimatedContainer(
                                          duration: const Duration(
                                            milliseconds: 650,
                                          ),
                                          decoration: BoxDecoration(
                                            boxShadow: [
                                              if (isSelected)
                                                BoxShadow(
                                                  color: const Color(
                                                    0xFFFFC857,
                                                  ).withValues(alpha: 0.30),
                                                  blurRadius: 42,
                                                  spreadRadius: 3,
                                                ),
                                            ],
                                          ),
                                          child: Image.asset(
                                            characters[index]['image']!,
                                            fit: BoxFit.contain,
                                            errorBuilder: (
                                              context,
                                              error,
                                              stackTrace,
                                            ) {
                                              return const Icon(
                                                Icons.person,
                                                color: Colors.white,
                                                size: 60,
                                              );
                                            },
                                          ),
                                        ),
                                        builder: (context, child) {
                                          return Transform.scale(
                                            scale: isSelected
                                                ? _zoomAnimation.value
                                                : 0.91,
                                            child: child,
                                          );
                                        },
                                      ),
                                    ),
                                  ),
                                );
                              }),

                              Positioned(
                                left: 0,
                                top: constraints.maxHeight * 0.62,
                                child: IconButton(
                                  onPressed: previousCharacter,
                                  icon: const Directionality(
                                    textDirection: TextDirection.ltr,
                                    child: Icon(
                                      Icons.chevron_left,
                                      color: Color(0xFFFFC857),
                                      size: 48,
                                    ),
                                  ),
                                ),
                              ),

                              Positioned(
                                right: 0,
                                top: constraints.maxHeight * 0.62,
                                child: IconButton(
                                  onPressed: nextCharacter,
                                  icon: const Directionality(
                                    textDirection: TextDirection.ltr,
                                    child: Icon(
                                      Icons.chevron_right,
                                      color: Color(0xFFFFC857),
                                      size: 48,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ),

                  Transform.translate(
                    offset: const Offset(0, -75),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const SizedBox(height: 8),

                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 400),
                          switchInCurve: Curves.easeOutCubic,
                          switchOutCurve: Curves.easeInCubic,
                          transitionBuilder: (child, animation) {
                            return FadeTransition(
                              opacity: animation,
                              child: SlideTransition(
                                position: Tween<Offset>(
                                  begin: const Offset(0, 0.18),
                                  end: Offset.zero,
                                ).animate(animation),
                                child: child,
                              ),
                            );
                          },
                          child: Transform.translate(
                            offset: const Offset(0, 15),
                            child: Directionality(
                              key: ValueKey(
                                characters[selectedIndex]['name'],
                              ),
                              textDirection: TextDirection.ltr,
                              child: Text(
                                characters[selectedIndex]['name']!,
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontFamily: 'serif',
                                  fontSize: 23,
                                  fontWeight: FontWeight.w900,
                                  color: Color(0xFFFFD477),
                                  letterSpacing: 2,
                                  shadows: [
                                    Shadow(
                                      color: Color(0xFFFFB52E),
                                      blurRadius: 16,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),

                        const SizedBox(height: 15),

                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(5, (index) {
                            final active = index == selectedIndex;

                            return AnimatedContainer(
                              duration:
                                  const Duration(milliseconds: 350),
                              margin: const EdgeInsets.symmetric(
                                horizontal: 5,
                              ),
                              width: active ? 25 : 7,
                              height: 7,
                              decoration: BoxDecoration(
                                color: active
                                    ? const Color(0xFFFFC857)
                                    : Colors.white24,
                                borderRadius: BorderRadius.circular(10),
                                boxShadow: active
                                    ? [
                                        BoxShadow(
                                          color: const Color(0xFFFFC857)
                                              .withValues(alpha: 0.5),
                                          blurRadius: 9,
                                        ),
                                      ]
                                    : [],
                              ),
                            );
                          }),
                        ),

                        const SizedBox(height: 25),

                        Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 32,
                          ),
                          child: _RoyalButton(
                            onPressed: selectCharacter,
                          ),
                        ),

                        const SizedBox(height: 22),
                      ],
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _glow(Color color, double size) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(
            colors: [
              color.withValues(alpha: 0.20),
              color.withValues(alpha: 0.05),
              Colors.transparent,
            ],
          ),
        ),
      ),
    );
  }
}

class _RoyalButton extends StatefulWidget {
  final VoidCallback onPressed;

  const _RoyalButton({
    required this.onPressed,
  });

  @override
  State<_RoyalButton> createState() => _RoyalButtonState();
}

class _RoyalButtonState extends State<_RoyalButton> {
  bool _hovered = false;
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _hovered = true),
      onExit: (_) => setState(() => _hovered = false),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _pressed = true),
        onTapUp: (_) => setState(() => _pressed = false),
        onTapCancel: () => setState(() => _pressed = false),
        onTap: widget.onPressed,
        child: AnimatedScale(
          scale: _pressed ? 0.96 : (_hovered ? 1.025 : 1.0),
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutBack,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            width: double.infinity,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFFFFC857)
                      .withValues(alpha: _pressed ? 0.65 : 0.25),
                  blurRadius: _pressed ? 24 : 12,
                  spreadRadius: _pressed ? 2 : 0,
                ),
              ],
            ),
            child: AspectRatio(
              aspectRatio: 2050 / 623,
              child: Image.asset(
                'assets/images/royal_select_button.png',
                fit: BoxFit.contain,
                errorBuilder: (context, error, stackTrace) {
                  return const Center(
                    child: Text(
                      'تصویر دکمه پیدا نشد',
                      style: TextStyle(color: Colors.red),
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}
