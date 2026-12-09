
import 'package:flutter/material.dart';
import 'models/auth_exception.dart' as app_auth;
import 'core/app_services.dart';
import 'services/auth_validator.dart';
import 'profile_screen.dart';
import 'services/character_identity.dart';
import 'register_screen.dart';

class LoginScreen extends StatefulWidget {
  final String selectedCharacter;

  const LoginScreen({
    super.key,
    required this.selectedCharacter,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  bool _hidePassword = true;
  bool _submitting = false;

  final Color gold = const Color(0xFFFFD477);
  final Color darkBlue = const Color(0xFF071A38);

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message, textAlign: TextAlign.center),
        backgroundColor: const Color(0xFF17345B),
      ),
    );
  }

  Future<void> _submitLogin() async {
    if (_submitting || !_formKey.currentState!.validate()) return;
    final controller = AppServices.instance.configuredAuthController;
    if (controller == null) {
      _showMessage('سرویس احراز هویت هنوز پیکربندی نشده است. ورود فعلاً در دسترس نیست.');
      return;
    }
    setState(() => _submitting = true);
    try {
      await controller.login(
        email: _emailController.text.trim(),
        password: _passwordController.text,
      );
      final user = controller.state.user;
      if (!mounted || user == null) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(
          builder: (_) => ProfileScreen(
            selectedCharacter: CharacterIdentity.displayName(
              user.avatarCharacterId ?? user.appearanceCharacterId,
            ),
            username: user.username,
            userRole: 'user',
          ),
        ),
        (route) => false,
      );
    } catch (error) {
      if (!mounted) return;
      final message = error is app_auth.AuthException
          ? error.message
          : 'ایمیل یا رمز عبور معتبر نیست، یا ارتباط با سرویس برقرار نشد.';
      _showMessage(message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _showPasswordRecovery() async {
    final email = _emailController.text.trim();
    final emailError = AuthValidator.validateEmail(email);
    if (emailError != null) {
      _showMessage('ابتدا ایمیل معتبر خود را وارد کنید.');
      return;
    }
    final controller = AppServices.instance.configuredAuthController;
    if (controller == null) {
      _showMessage('بازیابی رمز پس از اتصال سرویس احراز هویت فعال می‌شود.');
      return;
    }
    try {
      await controller.sendPasswordRecovery(email: email);
      if (mounted) _showMessage('اگر حسابی با این ایمیل وجود داشته باشد، راهنمای بازیابی ارسال می‌شود.');
    } catch (_) {
      if (mounted) _showMessage('درخواست بازیابی اکنون انجام نشد. کمی بعد دوباره تلاش کنید.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        resizeToAvoidBottomInset: true,
        body: Stack(
          fit: StackFit.expand,
          children: [
            Image.asset(
              'assets/images/mafia_royale_background.png',
              fit: BoxFit.cover,
            ),
            Container(
              color: const Color(0xFF06172F).withValues(alpha: 0.25),
            ),
            SafeArea(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(
                  horizontal: 25,
                  vertical: 15,
                ),
                child: Column(
                  children: [
                    const SizedBox(height: 8),
                    Align(
                      alignment: Alignment.centerRight,
                      child: IconButton(
                        onPressed: () => Navigator.pop(context),
                        icon: const Icon(
                          Icons.arrow_forward_ios,
                          color: Color(0xFFFFD477),
                          size: 21,
                        ),
                      ),
                    ),
                    const SizedBox(height: 250),

                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(21),
                      decoration: BoxDecoration(
                        color: const Color(0xFF071A38).withValues(alpha: 0.38),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: gold.withValues(alpha: 0.55),
                          width: 1.3,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.3),
                            blurRadius: 25,
                            offset: const Offset(0, 12),
                          ),
                        ],
                      ),
                      child: Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _fieldLabel('ایمیل'),
                            _royalField(
                              controller: _emailController,
                              hint: 'ایمیل حساب کاربری را وارد کن',
                              icon: Icons.email_outlined,
                              keyboardType: TextInputType.emailAddress,
                              validator: (value) => AuthValidator.validateEmail(value ?? ''),
                            ),

                            const SizedBox(height: 23),

                            _fieldLabel('رمز عبور'),
                            _royalField(
                              controller: _passwordController,
                              hint: 'رمز عبور خود را وارد کن',
                              icon: Icons.lock_outline,
                              obscureText: _hidePassword,
                              validator: (value) {
                                if (value == null || value.isEmpty) {
                                  return 'رمز عبور را وارد کن';
                                }
                                return null;
                              },
                              suffixIcon: IconButton(
                                onPressed: () {
                                  setState(() {
                                    _hidePassword = !_hidePassword;
                                  });
                                },
                                icon: Icon(
                                  _hidePassword
                                      ? Icons.visibility_off
                                      : Icons.visibility,
                                  color: gold,
                                ),
                              ),
                            ),

                            const SizedBox(height: 8),

                            Align(
                              alignment: Alignment.centerLeft,
                              child: TextButton(
                                onPressed: () {
                                  _showPasswordRecovery();
                                },
                                child: Text(
                                  'فراموشی رمز عبور؟',
                                  style: TextStyle(
                                    color: gold,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                            ),

                            const SizedBox(height: 10),

                            SizedBox(
                              width: double.infinity,
                              height: 57,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  gradient: const LinearGradient(
                                    colors: [
                                      Color(0xFFFFE6A3),
                                      Color(0xFFE6C477),
                                      Color(0xFFB98735),
                                    ],
                                  ),
                                  borderRadius: BorderRadius.circular(14),
                                  boxShadow: [
                                    BoxShadow(
                                      color: gold.withValues(alpha: 0.3),
                                      blurRadius: 16,
                                      offset: const Offset(0, 5),
                                    ),
                                  ],
                                ),
                                child: ElevatedButton(
                                  onPressed: _submitting ? null : _submitLogin,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.transparent,
                                    foregroundColor: darkBlue,
                                    shadowColor: Colors.transparent,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                  ),
                                  child: Text(
                                    _submitting ? 'در حال ورود...' : 'ورود به بازی',
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w900,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 25),

                    const Text(
                      'حساب کاربری نداری؟',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        shadows: [
                          Shadow(color: Colors.black, blurRadius: 8),
                        ],
                      ),
                    ),

                    TextButton(
                      onPressed: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (context) => RegisterScreen(
                              selectedCharacter: widget.selectedCharacter,
                            ),
                          ),
                        );
                      },
                      child: Text(
                        'ثبت‌نام کن',
                        style: TextStyle(
                          color: gold,
                          fontSize: 19,
                          fontWeight: FontWeight.bold,
                          decoration: TextDecoration.underline,
                          decorationColor: gold,
                        ),
                      ),
                    ),
                    const SizedBox(height: 15),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _fieldLabel(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 11),
      child: Text(
        text,
        style: TextStyle(
          color: gold,
          fontSize: 14,
          fontWeight: FontWeight.bold,
          shadows: [
            Shadow(
              color: gold.withValues(alpha: 0.3),
              blurRadius: 8,
            ),
          ],
        ),
      ),
    );
  }

  Widget _royalField({
    required TextEditingController controller,
    required String hint,
    required IconData icon,
    bool obscureText = false,
    Widget? suffixIcon,
    String? Function(String?)? validator,
    TextInputType keyboardType = TextInputType.text,
  }) {
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(17),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFFFFF0BE),
            Color(0xFFC18B36),
            Color(0xFFFFD477),
            Color(0xFF76501D),
            Color(0xFFEAC477),
          ],
          stops: [0, 0.25, 0.5, 0.78, 1],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x664D350F),
            blurRadius: 13,
            offset: Offset(0, 5),
          ),
          BoxShadow(
            color: Color(0x44FFD477),
            blurRadius: 7,
            spreadRadius: 1,
          ),
        ],
      ),
      child: Container(
        padding: const EdgeInsets.all(2),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: const Color(0xFFFFE6A3).withValues(alpha: 0.65),
            width: 1,
          ),
          gradient: const LinearGradient(
            colors: [
              Color(0xFF153B68),
              Color(0xFF071A38),
              Color(0xFF102D51),
            ],
          ),
        ),
        child: Stack(
          children: [
            Positioned(
              top: 5,
              right: 7,
              child: _cornerDecoration(),
            ),
            Positioned(
              bottom: 5,
              left: 7,
              child: _cornerDecoration(),
            ),
            TextFormField(
              controller: controller,
              obscureText: obscureText,
              keyboardType: keyboardType,
              validator: validator ?? (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'این قسمت را پر کن';
                }
                return null;
              },
              style: const TextStyle(
                color: Colors.white,
                fontSize: 14,
              ),
              cursorColor: gold,
              decoration: InputDecoration(
                hintText: hint,
                hintStyle: const TextStyle(
                  color: Color(0xFFC5D1E1),
                  fontSize: 12,
                ),
                prefixIcon: Icon(
                  icon,
                  color: const Color(0xFFFFD477),
                  size: 23,
                ),
                suffixIcon: suffixIcon,
                filled: true,
                fillColor: Colors.white.withValues(alpha: 0.035),
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 19,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
                errorBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(
                    color: Colors.redAccent,
                    width: 1,
                  ),
                ),
                focusedErrorBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(
                    color: Colors.redAccent,
                    width: 1,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _cornerDecoration() {
    return Container(
      width: 9,
      height: 9,
      decoration: BoxDecoration(
        border: Border.all(
          color: const Color(0xFFFFD477),
          width: 1.2,
        ),
        borderRadius: BorderRadius.circular(2),
      ),
    );
  }
}
