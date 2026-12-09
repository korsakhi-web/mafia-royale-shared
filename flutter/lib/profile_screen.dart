import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'account_page.dart';
import 'sound_image_page.dart';
import 'package:shared_preferences/shared_preferences.dart';
class ProfileScreen extends StatefulWidget {
  final String selectedCharacter;
  final String username;
  final String userRole;
  final String? profileImage;

  const ProfileScreen({
    super.key,
    required this.selectedCharacter,
    this.username = 'مافیا کینگ',
    this.userRole = 'user',
    this.profileImage,
  });

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen>
    with TickerProviderStateMixin {
  late AnimationController _effectController;
  late AnimationController _zoomController;
  late Animation<double> _zoomAnimation;

  int selectedTab = 1;

  final Color gold = const Color(0xFFFFD36A);

  final List<IconData> navIcons = [
    Icons.settings,
    Icons.sports_esports,
    Icons.person_rounded,
    Icons.history,
    Icons.live_tv,
    Icons.storefront,
  ];

  final List<String> navLabels = [
    'تنظیمات',
    'بازی',
    'پروفایل',
    'تاریخچه بازی',
    'تماشای بازی',
    'فروشگاه',
  ];

  String get characterImage {
    switch (widget.selectedCharacter) {
      case 'Victor Black':
        return 'assets/images/characters/victor_black_throne.webp';
      case 'Victoria Rossi':
        return 'assets/images/characters/victoria_rossi_throne.webp';
      case 'Don Carlo':
        return 'assets/images/characters/don_carlo_throne.webp';
      case 'Alexia Morgan':
        return 'assets/images/characters/alexia_morgan_new.webp';
      case 'Arthur Graves':
        return 'assets/images/characters/arthur_graves_throne.webp';
      default:
        return 'assets/images/characters/victor_black_throne.webp';
    }
  }

  int get effectType {
    switch (widget.selectedCharacter) {
      case 'Victor Black':
        return 0;
      case 'Victoria Rossi':
        return 1;
      case 'Don Carlo':
        return 2;
      case 'Alexia Morgan':
        return 3;
      case 'Arthur Graves':
        return 4;
      default:
        return 0;
    }
  }

  Color get effectColor {
    switch (effectType) {
      case 0:
        return const Color(0xFFD6B56D);
      case 1:
        return const Color(0xFFFF4055);
      case 2:
        return const Color(0xFFFF9D32);
      case 3:
        return const Color(0xFFAA68FF);
      case 4:
        return const Color(0xFFB9D5E8);
      default:
        return gold;
    }
  }

  String? get roleLabel {
    switch (widget.userRole.trim().toLowerCase()) {
      case 'vip':
        return 'VIP';
      case 'leader':
        return 'رهبر';
      case 'moderator':
        return 'ناظر';
      case 'admin':
        return 'مدیر';
      case 'owner':
        return 'مالک';
      case 'supporter':
        return 'حامی';
      case 'developer':
        return 'توسعه‌دهنده';
      default:
        return null;
    }
  }

  IconData get roleIcon {
    switch (widget.userRole.trim().toLowerCase()) {
      case 'vip':
        return Icons.workspace_premium;
      case 'leader':
        return Icons.military_tech;
      case 'moderator':
        return Icons.shield;
      case 'admin':
      case 'owner':
        return Icons.verified_user;
      case 'supporter':
        return Icons.stars;
      case 'developer':
        return Icons.code;
      default:
        return Icons.star;
    }
  }

  @override
  void initState() {
    super.initState();

    _effectController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 6),
    )..repeat();

    _zoomController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 6),
    )..repeat();

    _zoomAnimation = TweenSequence<double>([
      TweenSequenceItem(
        tween: Tween<double>(
          begin: 1.0,
          end: 1.02,
        ).chain(CurveTween(curve: Curves.easeInOutSine)),
        weight: 35,
      ),
      TweenSequenceItem(tween: ConstantTween<double>(1.02), weight: 15),
      TweenSequenceItem(
        tween: Tween<double>(
          begin: 1.02,
          end: 1.0,
        ).chain(CurveTween(curve: Curves.easeInOutSine)),
        weight: 35,
      ),
      TweenSequenceItem(tween: ConstantTween<double>(1.0), weight: 15),
    ]).animate(_zoomController);
  }

  @override
  void dispose() {
    _effectController.dispose();
    _zoomController.dispose();
    super.dispose();
  }

    void _openSection(int index) {
    if (index == 0) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => SettingsPage(
            icons: navIcons,
            labels: navLabels,
            gold: gold,
          ),
        ),
      );
      return;
    }

    if (index == 1) {
      return;
    }

    if (index == 2) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => HomeDashboardPage(
            icons: navIcons,
            labels: navLabels,
            gold: gold,
          ),
        ),
      );
      return;
    }

    if (index == 5) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => ShopPage(
            icons: navIcons,
            labels: navLabels,
            gold: gold,
          ),
        ),
      );
      return;
    }

    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => ProfileSectionPage(
          title: navLabels[index],
          selectedIndex: index,
          icons: navIcons,
          labels: navLabels,
          gold: gold,
        ),
      ),
    );
  }



  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(
            'assets/images/profile_background.webp',
            fit: BoxFit.cover,
          ),
          Container(color: Colors.black.withValues(alpha: 0.10)),
          SafeArea(
            child: Column(
              children: [
                Expanded(
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      Positioned(
                        bottom: 100,
                        left: 0,
                        right: 0,
                        child: Center(
                          child: AnimatedBuilder(
                            animation: _effectController,
                            builder: (context, child) {
                              final pulse =
                                  1 +
                                  math.sin(
                                        _effectController.value * math.pi * 2,
                                      ) *
                                      0.08;

                              return Transform.scale(
                                scale: pulse,
                                child: Opacity(
                                  opacity: 0.65,
                                  child: Container(
                                    width: 300,
                                    height: 300,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      gradient: RadialGradient(
                                        colors: [
                                          effectColor.withValues(alpha: 0.28),
                                          effectColor.withValues(alpha: 0.10),
                                          Colors.transparent,
                                        ],
                                        stops: const [0.0, 0.55, 1.0],
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                      ),
                      AnimatedBuilder(
                        animation: _effectController,
                        builder: (context, child) {
                          return CustomPaint(
                            painter: CharacterEffectPainter(
                              progress: _effectController.value,
                              effectType: effectType,
                              color: effectColor,
                            ),
                            child: const SizedBox.expand(),
                          );
                        },
                      ),
                      Align(
                        alignment: Alignment.bottomCenter,
                        child: Transform.translate(
                          offset: const Offset(0, -120),
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: AnimatedBuilder(
                              animation: _zoomAnimation,
                              child: Image.asset(
                                characterImage,
                                fit: BoxFit.contain,
                                alignment: Alignment.bottomCenter,
                                errorBuilder: (context, error, stackTrace) {
                                  return const Icon(
                                    Icons.sports_esports,
                                    size: 150,
                                    color: Colors.white,
                                  );
                                },
                              ),
                              builder: (context, child) {
                                return Transform.scale(
                                  scale: _zoomAnimation.value,
                                  alignment: Alignment.bottomCenter,
                                  child: child,
                                );
                              },
                            ),
                          ),
                        ),
                      ),
                      AnimatedBuilder(
                        animation: _effectController,
                        builder: (context, child) {
                          return CustomPaint(
                            painter: CharacterFrontEffectPainter(
                              progress: _effectController.value,
                              effectType: effectType,
                              color: effectColor,
                            ),
                            child: const SizedBox.expand(),
                          );
                        },
                      ),
                      Positioned(
                        bottom: -12,
                        left: 20,
                        right: 20,
                        child: _buildStartButton(),
                      ),
                    ],
                  ),
                ),
                _buildBottomNavigation(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStartButton() {
    return GestureDetector(
      onTap: () {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => const PublicRoomsPage(),
          ),
        );
      },
      child: SizedBox(
        height: 150,
        width: double.infinity,
        child: Image.asset(
          'assets/images/start_game_button.webp',
          width: double.infinity,
          height: 150,
          fit: BoxFit.fill,
          errorBuilder: (context, error, stackTrace) {
            return Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(15),
                gradient: const LinearGradient(
                  colors: [Color(0xFF174B91), Color(0xFF071A38)],
                ),
                border: Border.all(color: gold, width: 2),
              ),
              child: Text(
                'شروع بازی',
                style: TextStyle(
                  color: gold,
                  fontSize: 25,
                  fontWeight: FontWeight.bold,
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildBottomNavigation() {
    return Container(
      height: 75,
      decoration: BoxDecoration(
        color: const Color(0xFF06152D).withValues(alpha: 0.94),
        border: Border(
          top: BorderSide(color: gold.withValues(alpha: 0.7), width: 1),
        ),
      ),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: List.generate(navIcons.length, (index) {
            final isSelected = index == selectedTab;

            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => _openSection(index),
              child: SizedBox(
                width: MediaQuery.of(context).size.width / 6 - 10,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      navIcons[index],
                      color: isSelected ? gold : Colors.white70,
                      size: 25,
                    ),
                    const SizedBox(height: 5),
                    Text(
                      navLabels[index],
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      style: TextStyle(
                        color: isSelected ? gold : Colors.white70,
                        fontSize: 10,
                        fontWeight: isSelected
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

class HomeMenuItem {
  final String title;
  final IconData icon;

  const HomeMenuItem(this.title, this.icon);
}

class HomeDashboardPage extends StatefulWidget {
  final List<IconData> icons;
  final List<String> labels;
  final Color gold;

  const HomeDashboardPage({
    super.key,
    required this.icons,
    required this.labels,
    required this.gold,
  });

  @override
  State<HomeDashboardPage> createState() => _HomeDashboardPageState();
}

class _HomeDashboardPageState extends State<HomeDashboardPage> {
  int? selectedButton;
  int unreadNotificationCount = 3;

  static const Color deepNavy = Color(0xFF041126);

  final List<HomeMenuItem> menuItems = const [
    HomeMenuItem('پروفایل من', Icons.person_rounded),
    HomeMenuItem('تاریخچه پروفایل', Icons.manage_history_rounded),
    HomeMenuItem('گروه من', Icons.groups_rounded),
    HomeMenuItem('مشاهده گروه‌ها', Icons.travel_explore_rounded),
    HomeMenuItem('ارسال هدیه', Icons.card_giftcard_rounded),
    HomeMenuItem('تاریخچه انتقال', Icons.swap_horiz_rounded),
    HomeMenuItem('اعلان‌ها', Icons.notifications_active_rounded),
    HomeMenuItem('قوانین', Icons.gavel_rounded),
    HomeMenuItem('دعوت کردن', Icons.person_add_alt_1_rounded),
    HomeMenuItem('سناریوها', Icons.theater_comedy_rounded),
    HomeMenuItem('اتاق‌های عمومی', Icons.meeting_room_rounded),
    HomeMenuItem('ورود به اتاق خصوصی', Icons.lock_open_rounded),
  ];

  Future<void> _openMenuItem(int index) async {
    if (selectedButton != null) return;
    setState(() => selectedButton = index);
    await Future.delayed(const Duration(milliseconds: 170));
    if (!mounted) return;

        if (index == 10) {
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => const PublicRoomsPage(),
        ),
      );
      if (mounted) setState(() => selectedButton = null);
      return;
    }

    if (index == 11) {
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => const JoinPrivateRoomPage(),
        ),
      );
      if (mounted) setState(() => selectedButton = null);
      return;
    }
    final result = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (context) => HomeFeaturePage(
          item: menuItems[index],
          gold: widget.gold,
          isNotifications: index == 6,
          unreadCount: unreadNotificationCount,
        ),
      ),
    );

    if (!mounted) return;
    setState(() {
      selectedButton = null;
      if (index == 6 && result == true) {
        unreadNotificationCount = 0;
      }
    });
  }

  void _openBottomSection(int index) {
    if (index == 2) return;
    if (index == 1) {
      Navigator.pop(context);
      return;
    }

    if (index == 5) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => ShopPage(
            icons: widget.icons,
            labels: widget.labels,
            gold: widget.gold,
          ),
        ),
      );
      return;
    }

    Navigator.pushReplacement(
      context,
      MaterialPageRoute(
        builder: (context) => ProfileSectionPage(
          title: widget.labels[index],
          selectedIndex: index,
          icons: widget.icons,
          labels: widget.labels,
          gold: widget.gold,
        ),
      ),
    );
  }

  Widget _buildMenuButton(int index) {
    const imagePaths = [
      'assets/images/home_buttons/01_my_profile.webp',
      'assets/images/home_buttons/02_profile_history.webp',
      'assets/images/home_buttons/03_my_group.webp',
      'assets/images/home_buttons/04_browse_groups.webp',
      'assets/images/home_buttons/05_send_gift.webp',
      'assets/images/home_buttons/06_transfer_history.webp',
      'assets/images/home_buttons/07_notifications.webp',
      'assets/images/home_buttons/08_rules.webp',
      'assets/images/home_buttons/09_invite_friends.webp',
      'assets/images/home_buttons/10_scenarios.webp',
    ];

    final isSelected = selectedButton == index;

    if (index >= imagePaths.length) {
      return Expanded(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
          child: Material(
            color: const Color(0xFF17120A),
            borderRadius: BorderRadius.circular(14),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => _openMenuItem(index),
              child: AspectRatio(
                aspectRatio: 2.5,
                child: Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFD4AF62)),
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        menuItems[index].icon,
                        color: const Color(0xFFFFD778),
                        size: 27,
                      ),
                      const SizedBox(height: 5),
                      Text(
                        menuItems[index].title,
                        style: const TextStyle(
                          color: Color(0xFFFFE6A0),
                          fontWeight: FontWeight.bold,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Expanded(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
        child: AnimatedScale(
          scale: isSelected ? 0.96 : 1.0,
          duration: const Duration(milliseconds: 150),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => _openMenuItem(index),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: AspectRatio(
                  aspectRatio: 2.5,
                  child: Image.asset(
                    imagePaths[index],
                    fit: BoxFit.fill,
                    errorBuilder: (context, error, stackTrace) {
                      return Container(
                        alignment: Alignment.center,
                        color: const Color(0xFF17120A),
                        child: Text(
                          menuItems[index].title,
                          style: const TextStyle(
                            color: Color(0xFFFFE6A0),
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildBottomNavigation() {
    return Container(
      height: 75,
      decoration: BoxDecoration(
        color: deepNavy.withValues(alpha: 0.97),
        border: Border(
          top: BorderSide(color: widget.gold.withValues(alpha: 0.7)),
        ),
      ),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: List.generate(widget.icons.length, (index) {
            final isSelected = index == 2;
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => _openBottomSection(index),
              child: SizedBox(
                width: MediaQuery.of(context).size.width / 6,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      widget.icons[index],
                      color: isSelected ? widget.gold : Colors.white70,
                      size: 25,
                    ),
                    const SizedBox(height: 5),
                    Text(
                      widget.labels[index],
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      style: TextStyle(
                        color: isSelected ? widget.gold : Colors.white70,
                        fontSize: 10,
                        fontWeight: isSelected
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: deepNavy,
      appBar: AppBar(
        backgroundColor: deepNavy,
        foregroundColor: widget.gold,
        centerTitle: true,
        title: const SizedBox.shrink(),
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFF171513), Color(0xFF050505), Color(0xFF100D08)],
          ),
        ),
        child: SafeArea(
          top: false,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(10, 25, 10, 20),
            child: Column(
              children: [
                Directionality(
                  textDirection: TextDirection.rtl,
                  child: Column(
                    children: List.generate(5, (row) {
                      return Row(
                        children: [
                          _buildMenuButton(row * 2),
                          _buildMenuButton(row * 2 + 1),
                        ],
                      );
                    }),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: _buildBottomNavigation(),
    );
  }
}

class HomeFeaturePage extends StatefulWidget {
  final HomeMenuItem item;
  final Color gold;
  final bool isNotifications;
  final int unreadCount;

  const HomeFeaturePage({
    super.key,
    required this.item,
    required this.gold,
    this.isNotifications = false,
    this.unreadCount = 0,
  });

  @override
  State<HomeFeaturePage> createState() => _HomeFeaturePageState();
}

class _HomeFeaturePageState extends State<HomeFeaturePage> {
  bool allRead = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF07152B),
      appBar: AppBar(
        backgroundColor: const Color(0xFF06152D),
        foregroundColor: widget.gold,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => Navigator.pop(context, allRead),
        ),
        title: Text(widget.item.title),
        centerTitle: true,
      ),
      body: widget.isNotifications
          ? _buildNotifications()
          : _buildPlaceholder(),
    );
  }

  Widget _buildPlaceholder() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(widget.item.icon, color: widget.gold, size: 68),
            const SizedBox(height: 18),
            Text(
              widget.item.title,
              style: TextStyle(
                color: widget.gold,
                fontSize: 23,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'این بخش ساخته شده و طراحی و امکانات اختصاصی آن را در مراحل بعدی اضافه می‌کنیم.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Colors.white70,
                height: 1.7,
                fontSize: 14,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildNotifications() {
    final samples = [
      'به مافیای رویال خوش آمدی! ماجراجویی تو از اینجا شروع می‌شود.',
      'به‌زودی می‌توانی دوستانت را به بازی دعوت کنی.',
      'بخش اعلان‌ها آماده است تا خبرهای جدید بازی را نمایش دهد.',
    ];

    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Row(
          children: [
            Icon(
              Icons.notifications_active_rounded,
              color: widget.gold,
              size: 28,
            ),
            const SizedBox(width: 9),
            Text(
              'اعلان‌های شما',
              style: TextStyle(
                color: widget.gold,
                fontSize: 19,
                fontWeight: FontWeight.bold,
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        ...List.generate(widget.unreadCount, (index) {
          return Container(
            margin: const EdgeInsets.only(bottom: 11),
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: const Color(0xFF102B4D),
              borderRadius: BorderRadius.circular(13),
              border: Border.all(color: widget.gold.withValues(alpha: 0.45)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.mail_rounded, color: widget.gold),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    samples[index % samples.length],
                    style: const TextStyle(color: Colors.white, height: 1.6),
                  ),
                ),
              ],
            ),
          );
        }),
        if (widget.unreadCount == 0 || allRead)
          const Padding(
            padding: EdgeInsets.only(top: 45),
            child: Center(
              child: Text(
                'اعلان خوانده‌نشده‌ای وجود ندارد.',
                style: TextStyle(color: Colors.white70),
              ),
            ),
          ),
        if (widget.unreadCount > 0 && !allRead) ...[
          const SizedBox(height: 10),
          FilledButton.icon(
            onPressed: () => setState(() => allRead = true),
            icon: const Icon(Icons.done_all_rounded),
            label: const Text('همه را خواندم'),
            style: FilledButton.styleFrom(
              backgroundColor: widget.gold,
              foregroundColor: const Color(0xFF33220A),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () => Navigator.pop(context, true),
            style: OutlinedButton.styleFrom(
              foregroundColor: widget.gold,
              side: BorderSide(color: widget.gold),
            ),
            child: const Text('بازگشت به صفحه اصلی'),
          ),
        ],
        if (allRead)
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            style: FilledButton.styleFrom(
              backgroundColor: widget.gold,
              foregroundColor: const Color(0xFF33220A),
            ),
            child: const Text('بازگشت به صفحه اصلی'),
          ),
      ],
    );
  }
}

class ProfileSectionPage extends StatelessWidget {
  final String title;
  final int selectedIndex;
  final List<IconData> icons;
  final List<String> labels;
  final Color gold;

  const ProfileSectionPage({
    super.key,
    required this.title,
    required this.selectedIndex,
    required this.icons,
    required this.labels,
    required this.gold,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF07152B),
      appBar: AppBar(
        backgroundColor: const Color(0xFF06152D),
        foregroundColor: gold,
        title: Text(title),
        centerTitle: true,
      ),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icons[selectedIndex], color: gold, size: 65),
            const SizedBox(height: 16),
            Text(
              'صفحه $title',
              style: TextStyle(
                color: gold,
                fontSize: 22,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'محتوای این بخش را بعداً طراحی می‌کنیم.',
              style: TextStyle(color: Colors.white70, fontSize: 14),
            ),
          ],
        ),
      ),
      bottomNavigationBar: Container(
        height: 75,
        decoration: BoxDecoration(
          color: const Color(0xFF06152D),
          border: Border(
            top: BorderSide(color: gold.withValues(alpha: 0.7), width: 1),
          ),
        ),
        child: Directionality(
          textDirection: TextDirection.ltr,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: List.generate(icons.length, (index) {
              final isCurrentPage = index == selectedIndex;

              return GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () {
                                                       if (index == 1) {
                    Navigator.pop(context);
                    return;
                  }
if (index == 5) {
  Navigator.pushReplacement(
    context,
    MaterialPageRoute(
      builder: (context) => ShopPage(
        icons: icons,
        labels: labels,
        gold: gold,
      ),
    ),
  );
  return;
}
                  if (index == selectedIndex) return;
                  if (index == 2) {
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (context) => HomeDashboardPage(
                          icons: icons,
                          labels: labels,
                          gold: gold,
                        ),
                      ),
                    );
                    return;
                  }
                  Navigator.pushReplacement(
                    context,
                    MaterialPageRoute(
                      builder: (context) => ProfileSectionPage(
                        title: labels[index],
                        selectedIndex: index,
                        icons: icons,
                        labels: labels,
                        gold: gold,
                      ),
                    ),
                  );
                },
                child: SizedBox(
                  width: MediaQuery.of(context).size.width / 6,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        icons[index],
                        color: isCurrentPage ? gold : Colors.white70,
                        size: 25,
                      ),
                      const SizedBox(height: 5),
                      Text(
                        labels[index],
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        style: TextStyle(
                          color: isCurrentPage ? gold : Colors.white70,
                          fontSize: 10,
                          fontWeight: isCurrentPage
                              ? FontWeight.bold
                              : FontWeight.normal,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}

class ShopPage extends StatefulWidget {
  final List<IconData> icons;
  final List<String> labels;
  final Color gold;

  const ShopPage({
    super.key,
    required this.icons,
    required this.labels,
    required this.gold,
  });

  @override
  State<ShopPage> createState() => _ShopPageState();
}
class _ShopPageState extends State<ShopPage> {
    int coins = 10000;
    int diamonds = 0;
  @override
  void initState() {
    super.initState();
    _loadCoins();
  }

  Future<void> _loadCoins() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;

    setState(() {
      coins = prefs.getInt('shop_coins') ?? 10000;
diamonds = prefs.getInt('shop_diamonds') ?? 0;
    });
  }
  final List<Map<String, dynamic>> shopItems = [
  {
    'title': 'خرید سکه',
    'image': 'assets/images/shop/buy_coins.webp',
    'color': Color(0xFFFFD36A),
    'description': 'بسته‌های مختلف سکه',
  },
  {
    'title': 'خرید الماس',
    'image': 'assets/images/shop/buy_diamonds.webp',
    'color': Color(0xFF64DFFF),
    'description': 'الماس‌های ارزشمند',
  },
  {
    'title': 'خرید آواتار',
    'image': 'assets/images/shop/buy_avatars.webp',
    'color': Color(0xFFC7A5FF),
    'description': 'آواتارهای اختصاصی',
  },
  {
    'title': 'خرید دور قاب',
    'image': 'assets/images/shop/buy_frames.webp',
    'color': Color(0xFFFFB76B),
    'description': 'قاب‌های خاص پروفایل',
  },
  {
    'title': 'اشتراک ویژه',
    'image': 'assets/images/shop/vip_membership.webp',
    'color': Color(0xFFFFD36A),
    'description': 'امکانات ویژه VIP',
  },
  {
    'title': 'خریدهای من',
    'image': 'assets/images/shop/my_purchases.webp',
    'color': Color(0xFF8DE0B2),
    'description': 'مشاهده خریدهای قبلی',
  },
];

    Future<void> _openShopItem(String title) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => ShopItemPage(title: title),
      ),
    );
    await _loadCoins();
  }

    Widget _buildShopCard(Map<String, dynamic> item) {
    final color = item['color'] as Color;

    return InkWell(
      onTap: () => _openShopItem(item['title'] as String),
      borderRadius: BorderRadius.circular(18),
      child: Container(
        margin: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: const Color(0xFFFFD36A),
            width: 1.5,
          ),
          boxShadow: [
            BoxShadow(
              color: color.withValues(alpha: 0.25),
              blurRadius: 12,
              spreadRadius: 1,
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Image.asset(
            item['image'] as String,
            width: double.infinity,
            height: double.infinity,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) {
              return const Center(
                child: Icon(
                  Icons.broken_image,
                  color: Colors.white,
                  size: 40,
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _buildBottomNavigation() {
    return Container(
      height: 75,
      decoration: BoxDecoration(
        color: const Color(0xFF06152D),
        border: Border(
          top: BorderSide(color: widget.gold.withValues(alpha: 0.7), width: 1),
        ),
      ),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: List.generate(widget.icons.length, (index) {
            final selected = index == 5;

            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                if (index == 5) return;

                if (index == 1) {
                  Navigator.pop(context);
                  return;
                }

                if (index == 2) {
                  Navigator.pushReplacement(
                    context,
                    MaterialPageRoute(
                      builder: (_) => HomeDashboardPage(
                        icons: widget.icons,
                        labels: widget.labels,
                        gold: widget.gold,
                      ),
                    ),
                  );
                  return;
                }

                Navigator.pushReplacement(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ProfileSectionPage(
                      title: widget.labels[index],
                      selectedIndex: index,
                      icons: widget.icons,
                      labels: widget.labels,
                      gold: widget.gold,
                    ),
                  ),
                );
              },
              child: SizedBox(
                width: MediaQuery.of(context).size.width / 6 - 10,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      widget.icons[index],
                      color: selected ? widget.gold : Colors.white70,
                      size: 25,
                    ),
                    const SizedBox(height: 5),
                    Text(
                      widget.labels[index],
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      style: TextStyle(
                        color: selected ? widget.gold : Colors.white70,
                        fontSize: 10,
                        fontWeight: selected
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF080D16),
      appBar: AppBar(
        backgroundColor: const Color(0xFF06152D),
        foregroundColor: widget.gold,
        centerTitle: true,
        title: const Text(
          'فروشگاه مافیا رویال',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFF171513), Color(0xFF050505), Color(0xFF100D08)],
          ),
        ),
        child: SafeArea(
          top: false,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(10, 16, 10, 20),
            child: Directionality(
              textDirection: TextDirection.rtl,
              child: Column(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 18,
                      vertical: 14,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF142238),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFFFD36A)),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        Row(
                          children: [
                            Icon(
                              Icons.monetization_on,
                              color: Color(0xFFFFD36A),
                            ),
                            SizedBox(width: 7),
                            Text(
     '$coins سکه',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                        Row(
                          children: [
                            Icon(Icons.diamond, color: Color(0xFF64DFFF)),
                            SizedBox(width: 7),
                            Text(
'$diamonds الماس',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: shopItems.length,
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          childAspectRatio: 1.05,
                        ),
                    itemBuilder: (context, index) {
                      return _buildShopCard(shopItems[index]);
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
      bottomNavigationBar: _buildBottomNavigation(),
    );
  }
}


class ShopItemPage extends StatefulWidget {
  final String title;

  const ShopItemPage({
    super.key,
    required this.title,
  });
@override
State<ShopItemPage> createState() => _ShopItemPageState();
}

class _ShopItemPageState extends State<ShopItemPage> {
  static const Color gold = Color(0xFFFFD36A);
  static const Color navy = Color(0xFF06152D);
  static const int initialCoins = 10000;
  int coins = initialCoins;
  int diamonds = 0;
Set<String> ownedAvatars = {};
final List<Map<String, dynamic>> avatars = const [
  {
    'name': 'ویکتور بلک',
    'image': 'assets/images/characters/victor_black.webp',
    'price': '۵۰۰۰',
  },
  {
    'name': 'ویکتوریا روسی',
    'image': 'assets/images/characters/victoria_rossi.webp',
    'price': '۵۰۰۰',
  },
  {
    'name': 'الکسیا مورگان',
    'image': 'assets/images/characters/alexia_morgan_new.webp',
    'price': '۵۰۰۰',
  },
  {
    'name': 'آرتور گریوز',
    'image': 'assets/images/characters/arthur_graves.webp',
    'price': '۵۰۰۰',
  },
  {
    'name': 'دون کارلو',
    'image': 'assets/images/characters/don_carlo.webp',
    'price': '۵۰۰۰',
  },
];
  final List<Map<String, dynamic>> coinPackages = const [
    {
      'coins': '۱٬۰۰۰',
      'bonus': 'بدون جایزه',
      'icon': Icons.monetization_on,
    },
    {
      'coins': '۵٬۰۰۰',
      'bonus': '۵۰۰ سکه هدیه',
      'icon': Icons.workspace_premium,
    },
    {
      'coins': '۱۲٬۰۰۰',
      'bonus': '۲٬۰۰۰ سکه هدیه',
      'icon': Icons.stars,
    },
    {
      'coins': '۳۰٬۰۰۰',
      'bonus': '۶٬۰۰۰ سکه هدیه',
      'icon': Icons.diamond,
    },
  ];
  final List<Map<String, dynamic>> diamondPackages = const [
    {
      'diamonds': '۱۰۰',
      'bonus': 'بدون جایزه',
      'icon': Icons.diamond,
    },
    {
      'diamonds': '۵۰۰',
      'bonus': '۵۰ الماس هدیه',
      'icon': Icons.stars,
    },
    {
      'diamonds': '۱٬۲۰۰',
      'bonus': '۲۰۰ الماس هدیه',
      'icon': Icons.workspace_premium,

    },
    {
      'diamonds': '۳٬۰۰۰',
      'bonus': '۶۰۰ الماس هدیه',
      'icon': Icons.auto_awesome,
    },
  ];
  Widget _buildCoinCard(Map<String, dynamic> item) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(17),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF19375A),
            Color(0xFF09172D),
          ],
        ),
        border: Border.all(
          color: gold.withValues(alpha: 0.8),
          width: 1.4,
        ),
        boxShadow: [
          BoxShadow(
            color: gold.withValues(alpha: 0.13),
            blurRadius: 12,
            spreadRadius: 1,
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              item['icon'] as IconData,
              color: gold,
              size: 42,
            ),
            const SizedBox(height: 10),
            Text(
              '${item['coins']} سکه',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 19,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 7),
            Text(
              item['bonus'] as String,
              style: const TextStyle(
                color: Color(0xFFFFD36A),
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 13),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: null,
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: gold),
                ),
                child: const Text('به‌زودی'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDiamondCard(Map<String, dynamic> item) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(17),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF19375A),
            Color(0xFF09172D),
          ],
        ),
        border: Border.all(
          color: const Color(0xFF64DFFF),
          width: 1.4,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF64DFFF).withValues(alpha: 0.13),
            blurRadius: 12,
            spreadRadius: 1,
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              item['icon'] as IconData,
              color: const Color(0xFF64DFFF),
              size: 42,
            ),
            const SizedBox(height: 10),
            Text(
              '${item['diamonds']} الماس',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 19,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 7),
            Text(
              item['bonus'] as String,
              style: const TextStyle(
                color: Color(0xFF64DFFF),
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 13),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: null,
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(
                    color: Color(0xFF64DFFF),
                  ),
                ),
                child: const Text('به‌زودی'),
              ),
            ),
          ],
        ),
      ),
    );
  }
  Future<void> _saveShopData() async {
  final prefs = await SharedPreferences.getInstance();

  await prefs.setInt('shop_coins', coins);
  await prefs.setInt('shop_diamonds', diamonds);
  await prefs.setStringList(
    'owned_avatars',
    ownedAvatars.toList(),
  );
}
  Future<void> _buyAvatar(Map<String, dynamic> item) async {
  final String name = item['name'] as String;
  const int price = 5000;

  if (ownedAvatars.contains(name)) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('این آواتار را قبلاً خریده‌اید')),
    );
    return;
  }

  if (coins < price) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('سکه کافی ندارید')),
    );
    return;
  }

  setState(() {
    coins -= price;
    ownedAvatars.add(name);
  });

  await _saveShopData();

  if (!mounted) return;

  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('$name با موفقیت خریداری شد')),
  );
}
  Widget _buildAvatarCard(Map<String, dynamic> item) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(17),
        gradient: const LinearGradient(
          colors: [
            Color(0xFF19375A),
            Color(0xFF09172D),
          ],
        ),
        border: Border.all(color: gold, width: 1.5),
        boxShadow: [
          BoxShadow(
            color: gold.withValues(alpha: 0.18),
            blurRadius: 12,
            spreadRadius: 1,
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(9),
        child: Column(
          children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Image.asset(
                  item['image'] as String,
                  width: double.infinity,
                  fit: BoxFit.contain,
                ),
              ),
            ),
            const SizedBox(height: 9),
            Text(
              item['name'] as String,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 15,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 5),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(
                  Icons.monetization_on,
                  color: gold,
                  size: 19,
                ),
                const SizedBox(width: 5),
                Text(
                  '${item['price']} سکه',
                  style: const TextStyle(
                    color: gold,
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 7),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: () => _buyAvatar(item),
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: gold),
                ),
                child: const Text('خرید آواتار'),
              ),
            ),
          ],
        ),
      ),
    );
  }
  @override
void initState() {
  super.initState();
  _loadShopData();
}

Future<void> _loadShopData() async {
  final prefs = await SharedPreferences.getInstance();

  if (!mounted) return;

 setState(() {
  coins = prefs.getInt('shop_coins') ?? initialCoins;
  diamonds = prefs.getInt('shop_diamonds') ?? 0;
  ownedAvatars =
      (prefs.getStringList('owned_avatars') ?? []).toSet();
});
 }
  @override
  Widget build(BuildContext context) {
    final isCoins = widget.title == 'خرید سکه';
    final isDiamonds = widget.title == 'خرید الماس';
    final isAvatars = widget.title == 'خرید آواتار';
    return Scaffold(
      backgroundColor: const Color(0xFF080D16),
      appBar: AppBar(
        backgroundColor: navy,
        foregroundColor: gold,
        centerTitle: true,
        title: Text(
        widget.title,
          style: const TextStyle(
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
      body: SafeArea(
        child: isCoins
            ? Directionality(
                textDirection: TextDirection.rtl,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [

                      const SizedBox(height: 24),
                      const Text(
                        'بسته موردنظر خود را انتخاب کنید',
                        style: TextStyle(
                          color: gold,
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 18),
                      GridView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemCount: coinPackages.length,
                        gridDelegate:
                            const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          childAspectRatio: 0.82,
                          crossAxisSpacing: 12,
                          mainAxisSpacing: 12,
                        ),
                        itemBuilder: (context, index) {
                          return _buildCoinCard(coinPackages[index]);
                        },
                      ),
                    ],
                  ),
                ),
              )
                                        : isDiamonds
                ? Directionality(
                    textDirection: TextDirection.rtl,
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          const Text(
                            'بسته موردنظر خود را انتخاب کنید',
                            style: TextStyle(
                              color: Color(0xFF64DFFF),
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 18),
                          GridView.builder(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            itemCount: diamondPackages.length,
                            gridDelegate:
                                const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 2,
                              childAspectRatio: 0.82,
                              crossAxisSpacing: 12,
                              mainAxisSpacing: 12,
                            ),
                            itemBuilder: (context, index) {
                              return _buildDiamondCard(
                                diamondPackages[index],
                              );
                            },
                          ),
                        ],
                      ),
                    ),
                  )
                    : isAvatars
                      ? Directionality(
                          textDirection: TextDirection.rtl,
                          child: SingleChildScrollView(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              children: [
                                const Text(
                                  'شخصیت موردعلاقه خود را انتخاب کنید',
                                  style: TextStyle(
                                    color: gold,
                                    fontSize: 18,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                const SizedBox(height: 18),
                                GridView.builder(
                                  shrinkWrap: true,
                                  physics:
                                      const NeverScrollableScrollPhysics(),
                                  itemCount: avatars.length,
                                  gridDelegate:
                                      const SliverGridDelegateWithFixedCrossAxisCount(
                                    crossAxisCount: 2,
                                    childAspectRatio: 0.62,
                                    crossAxisSpacing: 12,
                                    mainAxisSpacing: 12,
                                  ),
                                  itemBuilder: (context, index) {
                                    return _buildAvatarCard(avatars[index]);
                                  },
                                ),
                              ],
                            ),
                          ),
                        )
                      : Center(
                          child: Text(
'بخش ${widget.title} به‌زودی آماده می‌شود',
                            style: const TextStyle(
                              color: gold,
                              fontSize: 20,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
      ),
    );
  }
}

class CharacterEffectPainter extends CustomPainter {
  final double progress;
  final int effectType;
  final Color color;

  CharacterEffectPainter({
    required this.progress,
    required this.effectType,
    required this.color,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final random = math.Random(25);

    for (int i = 0; i < 55; i++) {
      final side = i % 3;

      double baseX;

      if (side == 0) {
        baseX = size.width * (0.02 + random.nextDouble() * 0.22);
      } else if (side == 1) {
        baseX = size.width * (0.76 + random.nextDouble() * 0.22);
      } else {
        baseX = size.width * (0.25 + random.nextDouble() * 0.50);
      }

      final baseY = random.nextDouble() * size.height;
      final phase = (progress + i * 0.031) % 1.0;

      final x = baseX + math.sin(phase * math.pi * 2 + i) * 13;

      final y = size.height - ((baseY + phase * size.height) % size.height);

      final opacity = (0.25 + math.sin(phase * math.pi) * 0.50)
          .clamp(0.0, 0.80)
          .toDouble();

      final radius = 2.0 + random.nextDouble() * 3.5;

      final paint = Paint()
        ..color = color.withValues(alpha: opacity)
        ..maskFilter = MaskFilter.blur(
          BlurStyle.normal,
          effectType == 4 ? 12 : 5,
        );

      if (effectType == 1) {
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate(phase * math.pi * 2);

        canvas.drawOval(
          Rect.fromCenter(
            center: Offset.zero,
            width: radius * 4,
            height: radius * 2,
          ),
          paint,
        );

        canvas.restore();
      } else if (effectType == 2) {
        canvas.drawLine(
          Offset(x, y + radius * 2),
          Offset(x + 2, y - radius * 2),
          Paint()
            ..color = color.withValues(alpha: opacity)
            ..strokeWidth = 2.5
            ..strokeCap = StrokeCap.round
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
        );

        canvas.drawCircle(Offset(x, y), radius, paint);
      } else if (effectType == 3) {
        final path = Path()
          ..moveTo(x - 18, y + 12)
          ..quadraticBezierTo(x, y - 22, x + 18, y - 5);

        canvas.drawPath(
          path,
          Paint()
            ..color = color.withValues(alpha: opacity)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.5
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
        );
      } else {
        canvas.drawCircle(
          Offset(x, y),
          effectType == 4 ? radius * 2.5 : radius,
          paint,
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant CharacterEffectPainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.effectType != effectType ||
        oldDelegate.color != color;
  }
}

class CharacterFrontEffectPainter extends CustomPainter {
  final double progress;
  final int effectType;
  final Color color;

  CharacterFrontEffectPainter({
    required this.progress,
    required this.effectType,
    required this.color,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final random = math.Random(83);

    for (int i = 0; i < 24; i++) {
      final isLeft = i.isEven;

      final baseX = isLeft
          ? size.width * (0.02 + random.nextDouble() * 0.16)
          : size.width * (0.82 + random.nextDouble() * 0.16);

      final baseY = size.height * (0.25 + random.nextDouble() * 0.65);

      final phase = (progress + i * 0.047) % 1.0;

      final x = baseX + math.sin(phase * math.pi * 2 + i) * 10;

      final y = baseY - phase * 35;

      final opacity = (0.25 + math.sin(phase * math.pi) * 0.55)
          .clamp(0.0, 0.85)
          .toDouble();

      final radius = 2.0 + random.nextDouble() * 3.0;

      final paint = Paint()
        ..color = color.withValues(alpha: opacity)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4);

      if (effectType == 1) {
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate(phase * math.pi * 2);

        canvas.drawOval(
          Rect.fromCenter(
            center: Offset.zero,
            width: radius * 4,
            height: radius * 2,
          ),
          paint,
        );

        canvas.restore();
      } else if (effectType == 3) {
        final path = Path()
          ..moveTo(x - 12, y + 8)
          ..quadraticBezierTo(x, y - 15, x + 12, y - 3);

        canvas.drawPath(
          path,
          Paint()
            ..color = color.withValues(alpha: opacity)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
        );
      } else {
        canvas.drawCircle(
          Offset(x, y),
          effectType == 4 ? radius * 2 : radius,
          paint,
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant CharacterFrontEffectPainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.effectType != effectType ||
        oldDelegate.color != color;
  }
}
class SettingsPage extends StatelessWidget {
  final List<IconData> icons;
  final List<String> labels;
  final Color gold;

  const SettingsPage({
    super.key,
    required this.icons,
    required this.labels,
    required this.gold,
  });

  static const List<Map<String, dynamic>> settingsItems = [
    {'title': 'حساب کاربری', 'icon': Icons.manage_accounts},
    {'title': 'صدا و تصویر', 'icon': Icons.tune},
    {'title': 'انتخاب شخصیت‌ها', 'icon': Icons.groups},
    {'title': 'ظاهر بازی', 'icon': Icons.palette},
    {'title': 'زبان', 'icon': Icons.language},
    {'title': 'حریم خصوصی', 'icon': Icons.privacy_tip},
    {'title': 'پشتیبانی', 'icon': Icons.support_agent},
    {'title': 'درباره بازی', 'icon': Icons.info_outline},
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF07152B),
      appBar: AppBar(
        backgroundColor: const Color(0xFF06152D),
        foregroundColor: gold,
        title: const Text('تنظیمات'),
        centerTitle: true,
      ),
      body: Directionality(
        textDirection: TextDirection.rtl,
        child: GridView.builder(
          padding: const EdgeInsets.all(16),
          itemCount: settingsItems.length,
          gridDelegate:
              const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            crossAxisSpacing: 14,
            mainAxisSpacing: 14,
            childAspectRatio: 1.05,
          ),
          itemBuilder: (context, index) {
            final item = settingsItems[index];

            return InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () {
                if (index == 0) {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const AccountPage(),
                    ),
                  );
                  return;
                }

                if (index == 1) {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const SoundImagePage(),
                    ),
                  );
                  return;
                }

                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      '${item['title']}، به‌زودی ساخته می‌شود',
                    ),
                  ),
                );
              },
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF10243F),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: gold, width: 1.4),
                  boxShadow: [
                    BoxShadow(
                      color: gold.withValues(alpha: 0.15),
                      blurRadius: 12,
                      spreadRadius: 1,
                    ),
                  ],
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      '${index + 1}',
                      style: TextStyle(
                        color: gold,
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Icon(
                      item['icon'] as IconData,
                      color: gold,
                      size: 38,
                    ),
                    const SizedBox(height: 12),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: Text(
                        item['title'] as String,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 14,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

// ================= PUBLIC ROOMS PAGE =================

class PublicRoomsPage extends StatefulWidget {
  const PublicRoomsPage({super.key});

  @override
  State<PublicRoomsPage> createState() => _PublicRoomsPageState();
}

class _PublicRoomsPageState extends State<PublicRoomsPage> {
  static const Color gold = Color(0xFFFFD36A);
  static const Color navy = Color(0xFF071A35);

  void _showConnectionMessage() {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          'برای استفاده از اتاق‌های آنلاین، ابتدا باید اتصال حساب کاربری تکمیل شود.',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF050D1A),
      appBar: AppBar(
        backgroundColor: navy,
        foregroundColor: gold,
        title: const Text('اتاق‌های عمومی'),
        centerTitle: true,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: _showConnectionMessage,
                  icon: const Icon(Icons.add),
                  label: const Text('ساخت اتاق جدید'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: gold,
                    foregroundColor: navy,
                    padding: const EdgeInsets.symmetric(vertical: 15),
                  ),
                ),
              ),
            ),
            const Expanded(
              child: Center(
                child: Padding(
                  padding: EdgeInsets.all(28),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.meeting_room_outlined,
                        color: gold,
                        size: 64,
                      ),
                      SizedBox(height: 18),
                      Text(
                        'هنوز به فهرست آنلاین اتاق‌ها متصل نشده‌ایم',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: gold,
                          fontSize: 17,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      SizedBox(height: 10),
                      Text(
                        'پس از تکمیل ورود و اتصال امن به سرور، اتاق‌های عمومی فعال نمایش داده می‌شوند.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: Colors.white70,
                          height: 1.7,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ================= JOIN PRIVATE ROOM PAGE =================

class JoinPrivateRoomPage extends StatefulWidget {
  const JoinPrivateRoomPage({super.key});

  @override
  State<JoinPrivateRoomPage> createState() => _JoinPrivateRoomPageState();
}

class _JoinPrivateRoomPageState extends State<JoinPrivateRoomPage> {
  static const Color gold = Color(0xFFFFD36A);
  static const Color navy = Color(0xFF071A35);

  final TextEditingController codeController = TextEditingController();

  @override
  void dispose() {
    codeController.dispose();
    super.dispose();
  }

  void _joinRoom() {
    final code = codeController.text.trim();

    if (code.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('لطفاً کد اتاق را وارد کنید'),
        ),
      );
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('کد $code ثبت شد. اتصال آنلاین در مرحله بعد فعال می‌شود.'),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF050D1A),
      appBar: AppBar(
        backgroundColor: navy,
        foregroundColor: gold,
        centerTitle: true,
        title: const Text('ورود با کد اتاق'),
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: const Color(0xFF10213A),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: gold, width: 0.8),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.lock_open_rounded,
                  color: gold,
                  size: 55,
                ),
                const SizedBox(height: 18),
                const Text(
                  'ورود به اتاق خصوصی',
                  style: TextStyle(
                    color: gold,
                    fontSize: 21,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'کد اتاقی را که میزبان برای شما فرستاده وارد کنید.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: Colors.white70,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 25),
                TextField(
                  controller: codeController,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 19,
                    letterSpacing: 3,
                  ),
                  decoration: InputDecoration(
                    hintText: 'کد اتاق',
                    hintStyle: const TextStyle(color: Colors.white38),
                    filled: true,
                    fillColor: navy,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: const BorderSide(color: gold),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: const BorderSide(color: gold),
                    ),
                  ),
                ),
                const SizedBox(height: 22),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _joinRoom,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: gold,
                      foregroundColor: navy,
                      padding: const EdgeInsets.symmetric(vertical: 15),
                    ),
                    child: const Text(
                      'ورود به اتاق',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
