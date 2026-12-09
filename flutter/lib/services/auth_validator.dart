class AuthValidator {
  /// Username is the unique in-game identity, not the login credential.
  static String? validateUsername(String value) {
    final username = value.trim();
    if (username.isEmpty) return 'نام کاربری را وارد کنید';
    if (username.length < 3 || username.length > 20) {
      return 'نام کاربری باید بین ۳ تا ۲۰ کاراکتر باشد';
    }
    if (!RegExp(r'^[a-zA-Z0-9]+$').hasMatch(username)) {
      return 'فقط حروف انگلیسی و اعداد مجاز هستند';
    }
    return null;
  }

  static String? validateEmail(String value) {
    final email = value.trim();
    if (email.isEmpty) return 'ایمیل را وارد کنید';
    if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      return 'لطفاً یک ایمیل معتبر وارد کنید';
    }
    return null;
  }

  /// Kept as a compatibility alias for older form code.
  static String? validateOptionalEmail(String value) =>
      value.trim().isEmpty ? null : validateEmail(value);

  /// At least eight characters, including an English letter and a number.
  static String? validatePassword(String value) {
    if (value.isEmpty) return 'رمز عبور را وارد کنید';
    if (value.length < 8) return 'رمز عبور باید حداقل ۸ کاراکتر باشد';
    if (!RegExp(r'[a-zA-Z]').hasMatch(value)) {
      return 'رمز عبور باید حداقل یک حرف انگلیسی داشته باشد';
    }
    if (!RegExp(r'[0-9]').hasMatch(value)) {
      return 'رمز عبور باید حداقل یک عدد داشته باشد';
    }
    return null;
  }

  static String? validatePasswordConfirmation(
    String password,
    String confirmation,
  ) {
    if (confirmation.isEmpty) return 'تکرار رمز عبور را وارد کنید';
    if (password != confirmation) return 'رمز عبور و تکرار آن یکسان نیستند';
    return null;
  }

  static String? validateDisplayName(String value) =>
      value.trim().isEmpty ? 'نام نمایشی را وارد کنید' : null;
}
