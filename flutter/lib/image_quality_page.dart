import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ImageQualityPage extends StatefulWidget {
  const ImageQualityPage({super.key});

  @override
  State<ImageQualityPage> createState() => _ImageQualityPageState();
}

class _ImageQualityPageState extends State<ImageQualityPage> {
  static const Color navy = Color(0xFF07152B);
  static const Color cardColor = Color(0xFF10243F);
  static const Color gold = Color(0xFFFFD36A);

  String selectedQuality = 'medium';
  bool isLoading = true;

  @override
  void initState() {
    super.initState();
    loadQuality();
  }

  Future<void> loadQuality() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString('game_image_quality') ?? 'medium';

    if (!mounted) return;

    setState(() {
      selectedQuality = saved;
      isLoading = false;
    });
  }

  Future<void> selectQuality(String quality) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('game_image_quality', quality);

    if (!mounted) return;

    setState(() {
      selectedQuality = quality;
    });

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('کیفیت تصویر ذخیره شد'),
        backgroundColor: cardColor,
      ),
    );
  }

  Widget qualityCard({
    required String value,
    required String title,
    required String description,
    required IconData icon,
  }) {
    final selected = selectedQuality == value;

    return InkWell(
      onTap: () => selectQuality(value),
      borderRadius: BorderRadius.circular(16),
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: selected
              ? const Color(0xFF193653)
              : cardColor,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected ? gold : gold.withValues(alpha: 0.35),
            width: selected ? 2 : 1,
          ),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: gold.withValues(alpha: 0.12),
                    blurRadius: 12,
                  ),
                ]
              : [],
        ),
        child: Row(
          children: [
            Icon(icon, color: gold, size: 32),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: gold,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    description,
                    style: const TextStyle(
                      color: Colors.white70,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              selected
                  ? Icons.radio_button_checked
                  : Icons.radio_button_off,
              color: selected ? gold : Colors.white54,
              size: 25,
            ),
          ],
        ),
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
          title: const Text('کیفیت تصویر'),
        ),
        body: isLoading
            ? const Center(
                child: CircularProgressIndicator(color: gold),
              )
            : ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  const Text(
                    'کیفیت تصویر بازی',
                    style: TextStyle(
                      color: gold,
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'کیفیتی را انتخاب کن که با قدرت گوشی تو هماهنگ باشد.',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 13,
                    ),
                  ),
                  const SizedBox(height: 24),
                  qualityCard(
                    value: 'low',
                    title: 'کیفیت پایین',
                    description:
                        'مناسب گوشی‌های ضعیف، مصرف منابع کمتر و اجرای روان‌تر',
                    icon: Icons.battery_saver,
                  ),
                  qualityCard(
                    value: 'medium',
                    title: 'کیفیت متوسط',
                    description:
                        'مناسب گوشی‌های میان‌رده با تعادل بین سرعت و زیبایی',
                    icon: Icons.smartphone,
                  ),
                  qualityCard(
                    value: 'high',
                    title: 'کیفیت بالا',
                    description:
                        'مناسب گوشی‌های قوی با جزئیات و جلوه‌های بیشتر',
                    icon: Icons.high_quality,
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'توجه: انتخاب کیفیت ذخیره می‌شود. اعمال واقعی آن روی جلوه‌ها و انیمیشن‌های بازی در مرحله بعد انجام می‌شود.',
                    style: TextStyle(
                      color: Colors.white54,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
