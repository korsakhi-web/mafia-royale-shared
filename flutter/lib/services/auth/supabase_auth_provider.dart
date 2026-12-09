import 'dart:convert';

import 'package:supabase_flutter/supabase_flutter.dart' as supabase;

import '../../models/app_user.dart';
import '../../models/auth_exception.dart' as app_auth;
import '../../models/auth_result.dart';
import '../../models/auth_session.dart';
import 'auth_provider.dart';
import '../device_install_identity.dart';

/// Supabase implementation of the application's authentication boundary.
/// Supabase Auth owns and refreshes the real access/refresh tokens. The app's
/// AuthSession is deliberately only non-secret identity/expiry metadata.
class SupabaseAuthProvider implements AuthProvider {
  final supabase.SupabaseClient client;
  final String? passwordRecoveryRedirectTo;

  const SupabaseAuthProvider({
    required this.client,
    this.passwordRecoveryRedirectTo,
  });

  @override
  Future<AuthResult> register({
    required String email,
    required String username,
    required String password,
    required String displayName,
    required String avatarCharacter,
    required String deviceInstallId,
    required String platform,
    required String publicKey,
    required String idempotencyKey,
  }) async {
    try {
      final normalizedEmail = email.trim().toLowerCase();
      final normalizedUsername = username.trim().toLowerCase();
      final challengeResponse = await client.functions.invoke(
        'device-challenge',
        body: {
          'device_install_id': deviceInstallId,
          'platform': platform,
          'public_key': publicKey,
        },
      );
      final challenge = _asMap(challengeResponse.data);
      if (challenge['success'] != true ||
          challenge['challenge_id'] is! String ||
          challenge['nonce'] is! String) {
        throw _fromServerPayload(challenge, challengeResponse.status);
      }
      final challengeId = challenge['challenge_id'] as String;
      final nonce = challenge['nonce'] as String;
      final identity = const DeviceInstallIdentity();
      final message = DeviceInstallIdentity.canonicalRegistrationMessage(
        challengeId: challengeId,
        nonce: nonce,
        deviceId: deviceInstallId,
        platform: platform,
        idempotencyKey: idempotencyKey,
        email: normalizedEmail,
        username: normalizedUsername,
        displayName: displayName,
        avatarCharacter: avatarCharacter,
      );
      final signature = await identity.signMessage(message);

      final response = await client.functions.invoke(
        'register-account',
        body: {
          'email': normalizedEmail,
          'username': normalizedUsername,
          'password': password,
          'display_name': displayName.trim(),
          'avatar_character': avatarCharacter,
          'device_install_id': deviceInstallId,
          'platform': platform,
          'idempotency_key': idempotencyKey,
          'public_key': publicKey,
          'challenge_id': challengeId,
          'challenge_nonce': nonce,
          'device_signature': signature,
        },
      );

      final payload = _asMap(response.data);
      if (payload['success'] != true) {
        final error = payload['error'];
        final errorMap = error is Map ? error : const <String, dynamic>{};
        final code = errorMap['code'];
        const terminalCodes = <String>{
          'ACCOUNT_DELETED',
          'DEVICE_ALREADY_REGISTERED',
          'EMAIL_ALREADY_EXISTS',
          'EMAIL_RATE_LIMITED',
          'IDEMPOTENCY_KEY_REUSED',
          'INVALID_CHARACTER',
          'INVALID_DEVICE_ID',
          'INVALID_DISPLAY_NAME',
          'INVALID_EMAIL',
          'INVALID_IDEMPOTENCY_KEY',
          'INVALID_PASSWORD',
          'INVALID_PLATFORM',
          'INVALID_USERNAME',
          'REGISTRATION_ATTEMPT_FAILED',
          'REGISTRATION_FAILED',
          'RATE_LIMIT_UNAVAILABLE',
          'REGISTRATION_RATE_LIMITED',
          'REGISTRATION_RESERVATION_MISMATCH',
          'USERNAME_ALREADY_EXISTS',
        };
        if (code is String && terminalCodes.contains(code)) {
          try {
            await const DeviceInstallIdentity().resetPendingRegistration();
          } catch (_) {
            // Preserve the authoritative server error if local cleanup fails.
          }
        }
        throw _fromServerPayload(payload, response.status);
      }

      // Registration is completed server-side first. The SDK then creates the
      // user's normal Supabase Auth session; no privileged token reaches Flutter.
      final authResponse = await client.auth.signInWithPassword(
        email: email.trim().toLowerCase(),
        password: password,
      );
      final user = authResponse.user;
      final session = authResponse.session;
      if (user == null || session == null) {
        throw const app_auth.AuthException(
          code: app_auth.AuthErrorCode.serverError,
          message: 'ثبت‌نام انجام شد، اما ورود خودکار کامل نشد. دوباره وارد شوید.',
        );
      }
      return await _authResult(user, session);
    } on app_auth.AuthException {
      rethrow;
    } on supabase.AuthException catch (error) {
      throw _mapSupabaseAuthError(error);
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  @override
  Future<AuthResult> login({
    required String email,
    required String password,
  }) async {
    try {
      final response = await client.auth.signInWithPassword(
        email: email.trim().toLowerCase(),
        password: password,
      );
      final user = response.user;
      final session = response.session;
      if (user == null || session == null) {
        throw const app_auth.AuthException(
          code: app_auth.AuthErrorCode.invalidCredentials,
          message: 'ایمیل یا رمز عبور معتبر نیست.',
        );
      }
      return await _authResult(user, session);
    } on app_auth.AuthException {
      rethrow;
    } on supabase.AuthException catch (error) {
      throw _mapSupabaseAuthError(error);
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  @override
  Future<AppUser?> getCurrentUser() async {
    final user = client.auth.currentUser;
    if (user == null) return null;
    return _loadProfile(user);
  }

  @override
  Future<AuthResult?> restoreSession() async {
    // supabase_flutter restores and refreshes its own persisted session.
    final session = client.auth.currentSession;
    final user = client.auth.currentUser;
    if (session == null || user == null) return null;
    return _authResult(user, session);
  }

  @override
  Future<void> sendPasswordRecovery({required String email}) async {
    try {
      await client.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        redirectTo: passwordRecoveryRedirectTo,
      );
    } on supabase.AuthException catch (error) {
      // The UI always displays a generic response, regardless of account state.
      throw _mapSupabaseAuthError(error);
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  @override
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final user = client.auth.currentUser;
    final email = user?.email;
    if (user == null || email == null || email.isEmpty) {
      throw const app_auth.AuthException(
        code: app_auth.AuthErrorCode.sessionExpired,
        message: 'برای تغییر رمز عبور، دوباره وارد حساب شوید.',
      );
    }

    try {
      // Re-authenticate before changing a credential.
      await client.auth.signInWithPassword(
        email: email,
        password: currentPassword,
      );
      await client.auth.updateUser(
        supabase.UserAttributes(password: newPassword),
      );
    } on supabase.AuthException catch (error) {
      throw _mapSupabaseAuthError(error);
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  @override
  Future<void> logout() async {
    try {
      await client.auth.signOut();
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  @override
  Future<void> deleteAccount() async {
    try {
      final response = await client.functions.invoke(
        'delete-account',
        body: {'confirmation': 'DELETE_ACCOUNT'},
      );
      final payload = _asMap(response.data);
      if (payload['success'] != true || payload['account_deleted'] != true) {
        throw _fromServerPayload(payload, response.status);
      }
      // Clear the local Supabase session only after the server confirms deletion.
      await client.auth.signOut();
    } on app_auth.AuthException {
      rethrow;
    } on supabase.AuthException catch (error) {
      throw _mapSupabaseAuthError(error);
    } catch (error) {
      throw _mapUnknownError(error);
    }
  }

  Future<AuthResult> _authResult(
    supabase.User user,
    supabase.Session session,
  ) async {
    final profile = await _loadProfile(user);
    final expiry = session.expiresAt == null
        ? null
        : DateTime.fromMillisecondsSinceEpoch(
            session.expiresAt! * 1000,
            isUtc: true,
          );
    return AuthResult(
      user: profile,
      session: AuthSession(
        userId: user.id,
        expiresAt: expiry,
      ),
    );
  }

  Future<AppUser> _loadProfile(supabase.User user) async {
    final row = await client
        .from('profiles')
        .select('id, username, display_name, avatar_character, referral_code, created_at')
        .eq('id', user.id)
        .maybeSingle();

    if (row == null) {
      throw const app_auth.AuthException(
        code: app_auth.AuthErrorCode.serverError,
        message: 'پروفایل حساب پیدا نشد. لطفاً با پشتیبانی تماس بگیرید.',
      );
    }

    return AppUser.fromJson({
      ...Map<String, dynamic>.from(row),
      'email': user.email,
    });
  }

  Map<String, dynamic> _asMap(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return Map<String, dynamic>.from(value);
    return <String, dynamic>{};
  }

  app_auth.AuthException _fromServerPayload(
    Map<String, dynamic> payload,
    int status,
  ) {
    final error = _asMap(payload['error']);
    final code = (error['code'] ?? payload['code'] ?? '').toString();
    final message = (error['message'] ?? payload['message'] ?? '').toString();
    return app_auth.AuthException(
      code: _mapServerCode(code, status),
      message: message.isNotEmpty ? message : _genericMessage(status),
    );
  }

  app_auth.AuthErrorCode _mapServerCode(String code, int status) {
    switch (code) {
      case 'INVALID_EMAIL':
        return app_auth.AuthErrorCode.invalidEmail;
      case 'INVALID_PASSWORD':
        return app_auth.AuthErrorCode.invalidPassword;
      case 'INVALID_USERNAME':
        return app_auth.AuthErrorCode.invalidUsername;
      case 'USERNAME_ALREADY_EXISTS':
        return app_auth.AuthErrorCode.usernameAlreadyExists;
      case 'DEVICE_ALREADY_REGISTERED':
        return app_auth.AuthErrorCode.deviceAlreadyRegistered;
      case 'INVALID_CHARACTER':
        return app_auth.AuthErrorCode.invalidCharacter;
      case 'EMAIL_ALREADY_EXISTS':
        return app_auth.AuthErrorCode.emailAlreadyExists;
      case 'EMAIL_RATE_LIMITED':
      case 'REGISTRATION_RATE_LIMITED':
        return app_auth.AuthErrorCode.emailRateLimited;
      case 'ACCOUNT_DELETE_FAILED':
        return app_auth.AuthErrorCode.accountDeleteFailed;
      case 'INVALID_CREDENTIALS':
        return app_auth.AuthErrorCode.invalidCredentials;
      case 'SESSION_EXPIRED':
        return app_auth.AuthErrorCode.sessionExpired;
      case 'NETWORK_ERROR':
        return app_auth.AuthErrorCode.networkError;
      default:
        return status == 429
            ? app_auth.AuthErrorCode.emailRateLimited
            : app_auth.AuthErrorCode.serverError;
    }
  }

  app_auth.AuthException _mapSupabaseAuthError(supabase.AuthException error) {
    final code = error.code?.toLowerCase() ?? '';
    final message = error.message.toLowerCase();
    final mapped = code.contains('email_not_confirmed')
        ? app_auth.AuthErrorCode.emailNotVerified
        : (code.contains('invalid_credentials') ||
                message.contains('invalid login credentials'))
            ? app_auth.AuthErrorCode.invalidCredentials
            : code.contains('rate_limit')
                ? app_auth.AuthErrorCode.emailRateLimited
                : app_auth.AuthErrorCode.serverError;
    return app_auth.AuthException(
      code: mapped,
      message: mapped == app_auth.AuthErrorCode.invalidCredentials
          ? 'ایمیل یا رمز عبور معتبر نیست.'
          : mapped == app_auth.AuthErrorCode.emailNotVerified
              ? 'ابتدا ایمیل خود را تأیید کنید.'
              : mapped == app_auth.AuthErrorCode.emailRateLimited
                  ? 'درخواست‌های زیادی ارسال شده است. کمی بعد دوباره تلاش کنید.'
                  : 'ارتباط با سرویس احراز هویت انجام نشد. کمی بعد دوباره تلاش کنید.',
    );
  }

  app_auth.AuthException _mapUnknownError(Object error) {
    // Supabase Functions throws a FunctionException for non-2xx responses.
    // Decode its structured details so server error codes reach the UI without
    // exposing stack traces or raw backend diagnostics.
    try {
      final dynamic functionError = error;
      dynamic details = functionError.details;
      final dynamic statusValue = functionError.status;
      final status = statusValue is int ? statusValue : 500;
      if (details is String) {
        details = jsonDecode(details);
      }
      if (details is Map) {
        return _fromServerPayload(
          Map<String, dynamic>.from(details),
          status,
        );
      }
    } catch (_) {
      // Not a structured Functions exception.
    }

    final text = error.toString().toLowerCase();
    final network = text.contains('socketexception') ||
        text.contains('failed host lookup') ||
        text.contains('connection') ||
        text.contains('timeout');
    return app_auth.AuthException(
      code: network
          ? app_auth.AuthErrorCode.networkError
          : app_auth.AuthErrorCode.serverError,
      message: network
          ? 'ارتباط اینترنت برقرار نیست. دوباره تلاش کنید.'
          : 'عملیات احراز هویت انجام نشد. کمی بعد دوباره تلاش کنید.',
    );
  }

  String _genericMessage(int status) => status == 429
      ? 'درخواست‌های زیادی ارسال شده است. کمی بعد دوباره تلاش کنید.'
      : 'عملیات احراز هویت انجام نشد. کمی بعد دوباره تلاش کنید.';
}
