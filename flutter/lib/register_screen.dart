
import 'package:flutter/material.dart';
import 'models/auth_exception.dart' as app_auth;
import 'core/app_services.dart';
import 'services/auth_validator.dart';
import 'services/device_install_identity.dart';
import 'profile_screen.dart';
import 'services/character_identity.dart';

class RegisterScreen extends StatefulWidget {
  final String selectedCharacter;

  const RegisterScreen({
    super.key,
    required this.selectedCharacter,
  });

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();

  final _usernameController = TextEditingController();
  final _displayNameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();

  bool _hidePassword = true;
  bool _hideConfirmPassword = true;
  bool _submitting = false;

  final Color gold = const Color(0xFFFFD477);
  final Color darkBlue = const Color(0xFF071A38);

  @override
  void dispose() {
    _usernameController.dispose();
    _displayNameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          message,
          textAlign: TextAlign.center,
        ),
        backgroundColor: const Color(0xFF17345B),
      ),
    );
  }

  Future<void> _submitRegistration() async {
    if (_submitting || !_formKey.currentState!.validate()) return;

    final services = AppServices.instance;
    final controller = services.configuredAuthController;
    if (controller == null) {
      _showMessage('سرویس احراز هویت هنوز پیکربندی نشده است. ثبت‌نام تا اتصال امن سرویس فعال نمی‌شود.');
      return;
    }

    setState(() => _submitting = true);
    try {
      final device = await const DeviceInstallIdentity().getRegistrationContext();
      final avatarCharacter = widget.selectedCharacter
          .trim()
          .toLowerCase()
          .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
          .replaceAll(RegExp(r'^_+|_+$'), '');
      await controller.register(
        email: _emailController.text.trim(),
        username: _usernameController.text.trim(),
        password: _passwordController.text,
        displayName: _displayNameController.text.trim(),
        avatarCharacter: avatarCharacter,
        deviceInstallId: device.deviceInstallId,
        platform: device.platform,
        publicKey: device.publicKey,
        idempotencyKey: device.idempotencyKey,
      );
      await const DeviceInstallIdentity().completeRegistration();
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
          : 'ثبت‌نام انجام نشد. اطلاعات را بررسی کنید و دوباره تلاش کنید.';
      _showMessage(message);
    } finally {
      if (mounted) setState(() => _submitting = false);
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
                    Align(
                      alignment: Alignment.centerRight,
                      child: IconButton(
                        onPressed: () {
                          Navigator.pop(context);
                        },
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
                          width: 1.2,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.25),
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
                            Center(
                              child: Text(
                                'ایجاد حساب کاربری',
                                style: TextStyle(
                                  color: gold,
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),

                            const SizedBox(height: 25),

                            _fieldLabel('نام کاربری'),

                            _inputField(
                              controller: _usernameController,
                              hint: 'یک نام کاربری انتخاب کن',
                              icon: Icons.person_outline,
                              validator: AuthValidator.validateUsername,
                            ),

                            const SizedBox(height: 18),

                            _fieldLabel('نام نمایشی'),

                            _inputField(
                              controller: _displayNameController,
                              hint: 'نامی که دیگران می‌بینند',
                              icon: Icons.badge_outlined,
                              validator: AuthValidator.validateDisplayName,
                            ),

                            const SizedBox(height: 18),

                            _fieldLabel('ایمیل'),

                            _inputField(
                              controller: _emailController,
                              hint: 'ایمیل اصلی حساب کاربری',
                              icon: Icons.email_outlined,
                              validator: AuthValidator.validateEmail,
                              email: true,
                            ),

                            const SizedBox(height: 18),

                            _fieldLabel('رمز عبور'),

                            _passwordField(
                              controller: _passwordController,
                              hint: 'یک رمز عبور بساز',
                              hidden: _hidePassword,
                              toggle: () {
                                setState(() {
                                  _hidePassword = !_hidePassword;
                                });
                              },
                            ),

                            const SizedBox(height: 18),

                            _fieldLabel('تکرار رمز عبور'),

                            _passwordField(
                              controller: _confirmPasswordController,
                              hint: 'رمز عبور را دوباره وارد کن',
                              hidden: _hideConfirmPassword,
                              toggle: () {
                                setState(() {
                                  _hideConfirmPassword =
                                      !_hideConfirmPassword;
                                });
                              },
                              confirm: true,
                            ),

                            const SizedBox(height: 25),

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
                                  onPressed: _submitting ? null : _submitRegistration,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.transparent,
                                    foregroundColor: darkBlue,
                                    shadowColor: Colors.transparent,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                  ),
                                  child: Text(
                                    _submitting ? 'در حال ثبت‌نام...' : 'ایجاد حساب کاربری',
                                    style: TextStyle(
                                      fontSize: 17,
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

                    const SizedBox(height: 20),

                    Text(
                      'قبلاً حساب کاربری ساخته‌ای؟',
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.9),
                        fontSize: 13,
                      ),
                    ),

                    TextButton(
                      onPressed: () {
                        Navigator.pop(context);
                      },
                      child: Text(
                        'ورود به حساب',
                        style: TextStyle(
                          color: gold,
                          fontSize: 17,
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
      padding: const EdgeInsets.only(bottom: 9),
      child: Text(
        text,
        style: TextStyle(
          color: gold,
          fontSize: 14,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }

  Widget _inputField({
    required TextEditingController controller,
    required String hint,
    required IconData icon,
    bool email = false,
    bool requiredField = true,
    String? Function(String)? validator,
  }) {
    return TextFormField(
      controller: controller,
      keyboardType: email
          ? TextInputType.emailAddress
          : TextInputType.text,
      style: const TextStyle(color: Colors.white),
      validator: (value) {
        final text = value ?? '';

        if (requiredField && text.trim().isEmpty) {
          return 'این قسمت را پر کن';
        }

        if (validator != null) {
          return validator(text);
        }

        if (email && text.trim().isNotEmpty && !text.contains('@')) {
          return 'ایمیل معتبر وارد کن';
        }

        return null;
      },
      decoration: _inputDecoration(
        hint: hint,
        icon: icon,
      ),
    );
  }

  Widget _passwordField({
    required TextEditingController controller,
    required String hint,
    required bool hidden,
    required VoidCallback toggle,
    bool confirm = false,
  }) {
    return TextFormField(
      controller: controller,
      obscureText: hidden,
      style: const TextStyle(color: Colors.white),
      validator: (value) {
        if (value == null || value.isEmpty) {
          return 'رمز عبور را وارد کن';
        }

        if (confirm) {
          return AuthValidator.validatePasswordConfirmation(
            _passwordController.text,
            value,
          );
        }

        return AuthValidator.validatePassword(value);
      },
      decoration: _inputDecoration(
        hint: hint,
        icon: Icons.lock_outline,
      ).copyWith(
        suffixIcon: IconButton(
          onPressed: toggle,
          icon: Icon(
            hidden ? Icons.visibility_off : Icons.visibility,
            color: gold,
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration({
    required String hint,
    required IconData icon,
  }) {
    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(
        color: Color(0xFFD0D8E5),
        fontSize: 12,
      ),
      prefixIcon: Icon(icon, color: gold),
      filled: true,
      fillColor: Colors.white.withValues(alpha: 0.07),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 14,
        vertical: 17,
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: BorderSide(
          color: gold.withValues(alpha: 0.55),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: BorderSide(
          color: gold,
          width: 1.5,
        ),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(
          color: Colors.redAccent,
        ),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(
          color: Colors.redAccent,
        ),
      ),
    );
  }
}
