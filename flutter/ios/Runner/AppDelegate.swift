import Flutter
import UIKit
import Security

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    guard let registrar = engineBridge.pluginRegistry.registrar(
      forPlugin: "MafiaRoyaleDeviceIdentityPlugin"
    ) else {
      return
    }

    MafiaRoyaleDeviceIdentityPlugin.register(with: registrar)
  }
}

final class MafiaRoyaleDeviceIdentityPlugin: NSObject, FlutterPlugin {
  private static let keyTag = "com.mafiaroyale.device-identity.p256.v1"
  private static let deviceIdService = "com.mafiaroyale.device-identity"
  private static let deviceIdAccount = "stable-device-id-v1"

  static func register(with registrar: FlutterPluginRegistrar) {
    let channel = FlutterMethodChannel(
      name: "mafia_royale/device_identity",
      binaryMessenger: registrar.messenger()
    )
    registrar.addMethodCallDelegate(MafiaRoyaleDeviceIdentityPlugin(), channel: channel)
  }

  func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    do {
      switch call.method {
      case "getIdentity":
        let deviceId = try getOrCreateStableDeviceId()
        let privateKey = try getOrCreatePrivateKey()
        guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
          throw NSError(domain: "MafiaRoyaleDeviceIdentity", code: 2)
        }
        var error: Unmanaged<CFError>?
        guard let publicData = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
          throw error!.takeRetainedValue() as Error
        }
        result([
          "device_id": deviceId,
          "platform": "ios",
          "public_key": publicData.base64EncodedString()
        ])
      case "signMessage":
        guard let args = call.arguments as? [String: Any],
              let message = args["message"] as? String else {
          throw NSError(domain: "MafiaRoyaleDeviceIdentity", code: 3)
        }
        let privateKey = try getOrCreatePrivateKey()
        var error: Unmanaged<CFError>?
        guard let der = SecKeyCreateSignature(
          privateKey,
          .ecdsaSignatureMessageX962SHA256,
          Data(message.utf8) as CFData,
          &error
        ) as Data? else {
          throw error!.takeRetainedValue() as Error
        }
        result(Self.derToP1363(der).base64EncodedString())
      default:
        result(FlutterMethodNotImplemented)
      }
    } catch {
      result(FlutterError(
        code: "DEVICE_IDENTITY_ERROR",
        message: "Device identity operation failed",
        details: nil
      ))
    }
  }


  /// A vendor-independent identifier stored in ThisDeviceOnly Keychain data.
  /// It normally survives app reinstall but is not hardware attestation.
  private func getOrCreateStableDeviceId() throws -> String {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: Self.deviceIdService,
      kSecAttrAccount as String: Self.deviceIdAccount,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne
    ]
    var existing: CFTypeRef?
    let lookupStatus = SecItemCopyMatching(query as CFDictionary, &existing)
    if lookupStatus == errSecSuccess,
       let data = existing as? Data,
       let value = String(data: data, encoding: .utf8),
       UUID(uuidString: value) != nil {
      return value.lowercased()
    }
    guard lookupStatus == errSecItemNotFound else {
      throw NSError(domain: "MafiaRoyaleDeviceIdentity", code: Int(lookupStatus))
    }

    let value = UUID().uuidString.lowercased()
    guard let data = value.data(using: .utf8) else {
      throw NSError(domain: "MafiaRoyaleDeviceIdentity", code: 4)
    }
    let insert: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: Self.deviceIdService,
      kSecAttrAccount as String: Self.deviceIdAccount,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      kSecValueData as String: data
    ]
    let status = SecItemAdd(insert as CFDictionary, nil)
    if status == errSecDuplicateItem {
      // Concurrent first launches may race to create the same Keychain item.
      return try getOrCreateStableDeviceId()
    }
    guard status == errSecSuccess else {
      throw NSError(domain: "MafiaRoyaleDeviceIdentity", code: Int(status))
    }
    return value
  }

  private func getOrCreatePrivateKey() throws -> SecKey {
    let tag = Self.keyTag.data(using: .utf8)!
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag,
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeyClass as String: kSecAttrKeyClassPrivate,
      kSecReturnRef as String: true
    ]
    var existing: CFTypeRef?
    if SecItemCopyMatching(query as CFDictionary, &existing) == errSecSuccess,
       let key = (existing as! SecKey?) {
      return key
    }

    let privateAttributes: [String: Any] = [
      kSecAttrIsPermanent as String: true,
      kSecAttrApplicationTag as String: tag,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    ]
    let attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecPrivateKeyAttrs as String: privateAttributes
    ]
    // Prefer Secure Enclave when the device supports it. Fall back to a
    // non-exportable Keychain private key on simulators/unsupported hardware.
    var enclaveAttributes = attributes
    enclaveAttributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave
    var accessError: Unmanaged<CFError>?
    if let access = SecAccessControlCreateWithFlags(
      kCFAllocatorDefault,
      kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      [.privateKeyUsage],
      &accessError
    ) {
      enclaveAttributes[kSecPrivateKeyAttrs as String] = [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: tag,
        kSecAttrAccessControl as String: access
      ]
    }
    var error: Unmanaged<CFError>?
    if let enclavePair = SecKeyCreateRandomKey(enclaveAttributes as CFDictionary, &error) {
      return enclavePair
    }

    error?.release()
    error = nil
    guard let keychainPair = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
      throw error!.takeRetainedValue() as Error
    }
    return keychainPair
  }

  // Security.framework returns ASN.1 DER; WebCrypto expects P1363 r||s.
  private static func derToP1363(_ data: Data) -> Data {
    let bytes = [UInt8](data)
    guard bytes.count >= 8, bytes[0] == 0x30 else {
      return Data()
    }
    var index = 1
    let sequenceLength: Int
    if bytes[index] & 0x80 == 0 {
      sequenceLength = Int(bytes[index])
      index += 1
    } else {
      let count = Int(bytes[index] & 0x7f)
      index += 1
      guard count > 0, count <= 2, index + count <= bytes.count else { return Data() }
      var length = 0
      for _ in 0..<count {
        length = (length << 8) | Int(bytes[index])
        index += 1
      }
      sequenceLength = length
    }
    guard index + sequenceLength == bytes.count, index < bytes.count, bytes[index] == 0x02 else {
      return Data()
    }
    index += 1
    guard index < bytes.count else { return Data() }
    let rLength = Int(bytes[index]); index += 1
    guard rLength > 0, index + rLength + 2 <= bytes.count else { return Data() }
    let r = Array(bytes[index..<(index + rLength)]); index += rLength
    guard bytes[index] == 0x02 else { return Data() }
    index += 1
    guard index < bytes.count else { return Data() }
    let sLength = Int(bytes[index]); index += 1
    guard sLength > 0, index + sLength == bytes.count else { return Data() }
    let s = Array(bytes[index..<(index + sLength)])

    func fixed32(_ value: [UInt8]) -> [UInt8]? {
      let trimmed = value.first == 0 ? Array(value.dropFirst()) : value
      guard trimmed.count <= 32 else { return nil }
      return Array(repeating: 0, count: 32 - trimmed.count) + trimmed
    }
    guard let fixedR = fixed32(r), let fixedS = fixed32(s) else { return Data() }
    return Data(fixedR + fixedS)
  }
}
