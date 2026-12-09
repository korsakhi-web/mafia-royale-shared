import '../models/app_user.dart';

abstract class ProfileService {
  /// دریافت اطلاعات پروفایل کاربر فعلی
  Future<AppUser> getProfile();

  /// تغییر نام نمایشی
  Future<AppUser> updateDisplayName({
    required String displayName,
  });

  /// تغییر شخصیت ظاهری
  Future<AppUser> updateAppearanceCharacter({
    required String characterId,
  });

  /// درخواست تغییر ایمیل بازیابی
  Future<void> requestRecoveryEmailChange({
    required String newEmail,
  });

  /// تأیید ایمیل جدید با کد یا لینک تأیید
  Future<AppUser> confirmRecoveryEmailChange({
    required String verificationToken,
  });
}
