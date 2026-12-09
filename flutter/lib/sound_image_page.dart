import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'image_quality_page.dart';

class SoundImagePage extends StatefulWidget {
  const SoundImagePage({super.key});

  @override
  State<SoundImagePage> createState() => _SoundImagePageState();
}

class _SoundImagePageState extends State<SoundImagePage> {
  static const Color navy = Color(0xFF07152B);
  static const Color cardColor = Color(0xFF10243F);
  static const Color gold = Color(0xFFFFD36A);

  final Map<String, bool> soundSettings = {
    'music': true,
    'effects': true,
    'notifications': true,
    'voice': true,
  };

  final List<Map<String, dynamic>> soundItems = [
    {
      'key': 'music',
      'title': 'موسیقی پس‌زمینه',
      'description': 'موسیقی فضای بازی',
      'icon': Icons.music_note,
    },
    {
      'key': 'effects',
      'title': 'افکت‌های صوتی',
      'description': 'صدای دکمه‌ها و اتفاقات بازی',
      'icon': Icons.graphic_eq,
    },
    {
      'key': 'notifications',
      'title': 'صدای اعلان‌ها',
      'description': 'صدای پیام‌ها و دعوت‌ها',
      'icon': Icons.notifications_active,
    },
    {
      'key': 'voice',
      'title': 'صدای گوینده',
      'description': 'اعلام نقش‌ها و اتفاقات مهم بازی',
      'icon': Icons.record_voice_over,
    },
  ];

  bool isLoading = true;

  @override
  void initState() {
    super.initState();
    loadSettings();
  }

  Future<void> loadSettings() async {
    final prefs = await SharedPreferences.getInstance();

    for (final key in soundSettings.keys.toList()) {
      soundSettings[key] = prefs.getBool('sound_$key') ?? true;
    }

    if (!mounted) return;

    setState(() {
      isLoading = false;
    });
  }

  Future<void> changeSound(String key, bool value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('sound_$key', value);

    if (!mounted) return;

    setState(() {
      soundSettings[key] = value;
    });
  }

  Widget soundCard(Map<String, dynamic> item) {
    final key = item['key'] as String;

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: gold.withValues(alpha: 0.4)),
      ),
      child: Row(
        children: [
          Icon(item['icon'] as IconData, color: gold, size: 30),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item['title'] as String,
                  style: const TextStyle(
                    color: gold,
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  item['description'] as String,
                  style: const TextStyle(
                    color: Colors.white70,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          Switch(
            value: soundSettings[key] ?? true,
            activeThumbColor: gold,
            onChanged: (value) => changeSound(key, value),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: navy,
        appBar: AppBar(
          automaticallyImplyLeading: false,
          backgroundColor: const Color(0xFF06152D),
          foregroundColor: gold,
          centerTitle: true,
          actions: [
            IconButton(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.chevron_right),
            ),
          ],
          title: const Text('صدا و تصویر'),
        ),
        body: isLoading
            ? const Center(
                child: CircularProgressIndicator(color: gold),
              )
            : ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  const Text(
                    'تنظیمات صدا',
                    style: TextStyle(
                      color: gold,
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 16),
                  ...soundItems.map(soundCard),
                  const SizedBox(height: 24),
                  const Text(
                    'تنظیمات تصویر',
                    style: TextStyle(
                      color: gold,
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 14),
                  InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => const ImageQualityPage(),
                        ),
                      );
                    },
                    child: Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: cardColor,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: gold, width: 1.3),
                      ),
                      child: const Row(
                        children: [
                          Icon(Icons.high_quality, color: gold, size: 32),
                          SizedBox(width: 14),
                          Expanded(
                            child: Text(
                              'کیفیت تصویر',
                              style: TextStyle(
                                color: gold,
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          Icon(Icons.chevron_right, color: gold, size: 28),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
