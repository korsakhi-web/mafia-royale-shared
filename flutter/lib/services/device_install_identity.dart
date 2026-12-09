import 'dart:convert';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class DeviceRegistrationContext {
  final String deviceInstallId;
  final String platform;
  final String publicKey;
  final String idempotencyKey;

  const DeviceRegistrationContext({
    required this.deviceInstallId,
    required this.platform,
    required this.publicKey,
    required this.idempotencyKey,
  });
}

/// Native-backed identity. Android uses ANDROID_ID + Android Keystore.
/// iOS uses IDFV + a persistent Keychain P-256 key. This is not hardware
/// attestation: a modified client can still spoof the reported device ID.
class DeviceInstallIdentity {
  static const _channel = MethodChannel('mafia_royale/device_identity');
  static const _pendingRegistrationKey =
      'mafia_royale_pending_registration_idempotency_key';

  final FlutterSecureStorage storage;

  const DeviceInstallIdentity({
    this.storage = const FlutterSecureStorage(),
  });

  Future<DeviceRegistrationContext> getRegistrationContext() async {
    final native = await _channel.invokeMapMethod<String, dynamic>('getIdentity');
    if (native == null ||
        native['device_id'] is! String ||
        native['platform'] is! String ||
        native['public_key'] is! String) {
      throw StateError('هویت امن دستگاه در این سیستم‌عامل در دسترس نیست.');
    }

    var idempotencyKey = await storage.read(key: _pendingRegistrationKey);
    if (idempotencyKey == null || idempotencyKey.isEmpty) {
      idempotencyKey = _secureToken(24);
      await storage.write(key: _pendingRegistrationKey, value: idempotencyKey);
    }

    return DeviceRegistrationContext(
      deviceInstallId: native['device_id'] as String,
      platform: native['platform'] as String,
      publicKey: native['public_key'] as String,
      idempotencyKey: idempotencyKey,
    );
  }

  Future<String> signMessage(String message) async {
    final signature = await _channel.invokeMethod<String>(
      'signMessage',
      {'message': message},
    );
    if (signature == null || signature.isEmpty) {
      throw StateError('امضای امن دستگاه تولید نشد.');
    }
    return signature;
  }

  Future<void> completeRegistration() =>
      storage.delete(key: _pendingRegistrationKey);

  /// Discard the pending key only after the server has confirmed a terminal
  /// rejection. Transient/ambiguous failures must retain the key for recovery.
  Future<void> resetPendingRegistration() =>
      storage.delete(key: _pendingRegistrationKey);

  static String _secureToken(int byteCount) {
    final random = Random.secure();
    return List<int>.generate(byteCount, (_) => random.nextInt(256))
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
  }

  static String canonicalRegistrationMessage({
    required String challengeId,
    required String nonce,
    required String deviceId,
    required String platform,
    required String idempotencyKey,
    required String email,
    required String username,
    required String displayName,
    required String avatarCharacter,
  }) {
    // The server must construct this exact JSON array in this exact order.
    return jsonEncode([
      'mafia-royale-device-registration-v1',
      challengeId,
      nonce,
      deviceId,
      platform,
      idempotencyKey,
      email.trim().toLowerCase(),
      username.trim().toLowerCase(),
      displayName.trim(),
      avatarCharacter,
    ]);
  }
}
