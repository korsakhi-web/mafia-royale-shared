package com.example.mafia_game

import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec

class MainActivity : FlutterFragmentActivity() {
    private val channelName = "mafia_royale/device_identity"
    private val alias = "mafia_royale_device_identity_v1"

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
            .setMethodCallHandler { call, result ->
                try {
                    when (call.method) {
                        "getIdentity" -> result.success(identity())
                        "signMessage" -> {
                            val message = call.argument<String>("message")
                                ?: throw IllegalArgumentException("Missing message")
                            result.success(sign(message))
                        }
                        else -> result.notImplemented()
                    }
                } catch (_: Exception) {
                    result.error("DEVICE_IDENTITY_ERROR", "Device identity operation failed", null)
                }
            }
    }

    private fun identity(): Map<String, String> {
        val id = Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID)
            ?: throw IllegalStateException("ANDROID_ID unavailable")
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (!store.containsAlias(alias)) {
            val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
            generator.initialize(
                KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setUserAuthenticationRequired(false)
                    .build()
            )
            generator.generateKeyPair()
        }
        val publicKey = store.getCertificate(alias).publicKey as ECPublicKey
        val raw = byteArrayOf(0x04) + fixed32(publicKey.w.affineX) + fixed32(publicKey.w.affineY)
        return mapOf("device_id" to id.lowercase(), "platform" to "android",
            "public_key" to Base64.encodeToString(raw, Base64.NO_WRAP))
    }

    private fun sign(message: String): String {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val key = store.getKey(alias, null) as java.security.PrivateKey
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(key)
        signer.update(message.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(derToRaw(signer.sign()), Base64.NO_WRAP)
    }

    private fun fixed32(n: BigInteger): ByteArray {
        val bytes = n.toByteArray()
        val value = if (bytes.size == 33 && bytes[0] == 0.toByte()) bytes.copyOfRange(1, 33) else bytes
        require(value.size <= 32)
        return ByteArray(32 - value.size) + value
    }

    private fun derToRaw(der: ByteArray): ByteArray {
        var p = 0
        require(der[p++].toInt() == 0x30)
        val seqLen = der[p++].toInt() and 0xff
        require(seqLen == der.size - p)
        require(der[p++].toInt() == 0x02)
        val rLen = der[p++].toInt() and 0xff
        val r = der.copyOfRange(p, p + rLen); p += rLen
        require(der[p++].toInt() == 0x02)
        val sLen = der[p++].toInt() and 0xff
        val s = der.copyOfRange(p, p + sLen)
        fun pad(v: ByteArray): ByteArray {
            val clean = if (v.size > 32 && v[0] == 0.toByte()) v.copyOfRange(1, v.size) else v
            require(clean.size <= 32)
            return ByteArray(32 - clean.size) + clean
        }
        return pad(r) + pad(s)
    }
}
