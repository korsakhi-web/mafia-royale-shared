import 'package:flutter/material.dart';

class AccountPage extends StatefulWidget {
  const AccountPage({super.key});

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  static const Color navy = Color(0xFF07152B);
  static const Color cardColor = Color(0xFF10243F);
  static const Color gold = Color(0xFFFFD36A);

  final emailController = TextEditingController();
  final currentPasswordController = TextEditingController();
  final newPasswordController = TextEditingController();
  final repeatPasswordController = TextEditingController();

  bool showCurrentPassword = false;
  bool showNewPassword = false;
  bool showRepeatPassword = false;

  @override
  void dispose() {
    emailController.dispose();
    currentPasswordController.dispose();
    newPasswordController.dispose();
    repeatPasswordController.dispose();
    super.dispose();
  }

  void showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: cardColor,
      ),
    );
  }

  void showPasswordDialog() {
    currentPasswordController.clear();
    newPasswordController.clear();
    repeatPasswordController.clear();

    showDialog(
      context: context,
      builder: (dialogContext) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: AlertDialog(
            backgroundColor: cardColor,
            title: const Text(
              'تغییر رمز عبور',
              style: TextStyle(color: gold),
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  passwordField(
                    'رمز عبور فعلی',
                    currentPasswordController,
                    showCurrentPassword,
                    () => setState(() {
                      showCurrentPassword = !showCurrentPassword;
                    }),
                  ),
                  const SizedBox(height: 14),
                  passwordField(
                    'رمز عبور جدید',
                    newPasswordController,
                    showNewPassword,
                    () => setState(() {
                      showNewPassword = !showNewPassword;
                    }),
                  ),
                  const SizedBox(height: 14),
                  passwordField(
                    'تکرار رمز عبور جدید',
                    repeatPasswordController,
                    showRepeatPassword,
                    () => setState(() {
                      showRepeatPassword = !showRepeatPassword;
                    }),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('انصراف'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: gold,
                  foregroundColor: navy,
                ),
                onPressed: () {
                  if (currentPasswordController.text.isEmpty ||
                      newPasswordController.text.isEmpty ||
                      repeatPasswordController.text.isEmpty) {
                    showMessage('لطفاً تمام فیلدها را تکمیل کن');
                    return;
                  }

                  if (newPasswordController.text.length < 8) {
                    showMessage('رمز جدید باید حداقل ۸ کاراکتر باشد');
                    return;
                  }

                  if (newPasswordController.text !=
                      repeatPasswordController.text) {
                    showMessage('تکرار رمز جدید مطابقت ندارد');
                    return;
                  }

                  Navigator.pop(dialogContext);
                  showMessage(
                    'فرم آماده است؛ اتصال به سیستم احراز هویت لازم است',
                  );
                },
                child: const Text('ثبت تغییرات'),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget passwordField(
    String label,
    TextEditingController controller,
    bool visible,
    VoidCallback toggle,
  ) {
    return TextField(
      controller: controller,
      obscureText: !visible,
      style: const TextStyle(color: Colors.white),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: const TextStyle(color: gold),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: gold.withValues(alpha: 0.5)),
          borderRadius: BorderRadius.circular(12),
        ),
        focusedBorder: OutlineInputBorder(
          borderSide: const BorderSide(color: gold),
          borderRadius: BorderRadius.circular(12),
        ),
        suffixIcon: IconButton(
          onPressed: toggle,
          icon: Icon(
            visible ? Icons.visibility_off : Icons.visibility,
            color: gold,
          ),
        ),
      ),
    );
  }

  void showEmailDialog() {
    emailController.clear();

    showDialog(
      context: context,
      builder: (dialogContext) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: AlertDialog(
            backgroundColor: cardColor,
            title: const Text(
              'ایمیل بازیابی',
              style: TextStyle(color: gold),
            ),
            content: TextField(
              controller: emailController,
              keyboardType: TextInputType.emailAddress,
              style: const TextStyle(color: Colors.white),
              decoration: InputDecoration(
                hintText: 'example@email.com',
                hintStyle: const TextStyle(color: Colors.white54),
                labelText: 'آدرس ایمیل',
                labelStyle: const TextStyle(color: gold),
                enabledBorder: OutlineInputBorder(
                  borderSide: BorderSide(
                    color: gold.withValues(alpha: 0.5),
                  ),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderSide: BorderSide(color: gold),
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('انصراف'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: gold,
                  foregroundColor: navy,
                ),
                onPressed: () {
                  final email = emailController.text.trim();

                  if (!RegExp(
                    r'^[^@\s]+@[^@\s]+\.[^@\s]+$',
                  ).hasMatch(email)) {
                    showMessage('آدرس ایمیل معتبر نیست');
                    return;
                  }

                  Navigator.pop(dialogContext);
                  showMessage(
                    'ایمیل وارد شد؛ برای ثبت و تأیید به سرور نیاز داریم',
                  );
                },
                child: const Text('ثبت ایمیل'),
              ),
            ],
          ),
        );
      },
    );
  }

  void showConfirmation({
    required String title,
    required String message,
    required String confirmText,
    required bool dangerous,
  }) {
    showDialog(
      context: context,
      builder: (dialogContext) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: AlertDialog(
            backgroundColor: cardColor,
            title: Text(
              title,
              style: TextStyle(
                color: dangerous ? Colors.redAccent : gold,
              ),
            ),
            content: Text(
              message,
              style: const TextStyle(color: Colors.white70),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('انصراف'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor:
                      dangerous ? Colors.redAccent : gold,
                  foregroundColor: dangerous ? Colors.white : navy,
                ),
                onPressed: () {
                  Navigator.pop(dialogContext);
                  showMessage(
                    'برای اجرای این عملیات باید سیستم حساب کاربری متصل شود',
                  );
                },
                child: Text(confirmText),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget accountCard({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    Color? iconColor,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: cardColor,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: gold.withValues(alpha: 0.65),
            width: 1.2,
          ),
          boxShadow: [
            BoxShadow(
              color: gold.withValues(alpha: 0.08),
              blurRadius: 12,
            ),
          ],
        ),
        child: Row(
          children: [
            Icon(icon, color: iconColor ?? gold, size: 32),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      color: Colors.white60,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_left,
              color: gold,
              size: 28,
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: navy,
      appBar: AppBar(
        backgroundColor: const Color(0xFF06152D),
        foregroundColor: gold,
        centerTitle: true,
        title: const Text(
          'حساب کاربری',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: Directionality(
        textDirection: TextDirection.rtl,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            Container(
              padding: const EdgeInsets.symmetric(vertical: 25),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [
                    Color(0xFF142F50),
                    Color(0xFF09182E),
                  ],
                ),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: gold, width: 1.3),
              ),
              child: const Column(
                children: [
                  CircleAvatar(
                    radius: 38,
                    backgroundColor: Color(0xFFFFD36A),
                    child: Icon(
                      Icons.person,
                      size: 45,
                      color: Color(0xFF07152B),
                    ),
                  ),
                  SizedBox(height: 12),
                  Text(
                    'مدیریت حساب Mafia Royale',
                    style: TextStyle(
                      color: gold,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  SizedBox(height: 5),
                  Text(
                    'امنیت و اطلاعات حساب خود را مدیریت کن',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            accountCard(
              icon: Icons.lock_reset,
              title: 'تغییر رمز عبور',
              subtitle: 'به‌روزرسانی رمز ورود حساب',
              onTap: showPasswordDialog,
            ),
            const SizedBox(height: 14),
            accountCard(
              icon: Icons.mark_email_read_outlined,
              title: 'ایمیل متصل برای بازیابی',
              subtitle: 'ثبت یا تغییر ایمیل بازیابی حساب',
              onTap: showEmailDialog,
            ),
            const SizedBox(height: 14),
            accountCard(
              icon: Icons.logout,
              title: 'خروج از حساب کاربری',
              subtitle: 'خروج از حساب روی این دستگاه',
              onTap: () => showConfirmation(
                title: 'خروج از حساب',
                message: 'آیا مطمئنی می‌خواهی از حساب خود خارج شوی؟',
                confirmText: 'خروج',
                dangerous: false,
              ),
            ),
            const SizedBox(height: 14),
            accountCard(
              icon: Icons.delete_forever,
              title: 'حذف حساب کاربری',
              subtitle: 'حذف دائمی حساب و اطلاعات آن',
              iconColor: Colors.redAccent,
              onTap: () => showConfirmation(
                title: 'حذف حساب کاربری',
                message:
                    'این عملیات در صورت اتصال به سرور دائمی خواهد بود. آیا از تصمیم خود مطمئنی؟',
                confirmText: 'حذف حساب',
                dangerous: true,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
