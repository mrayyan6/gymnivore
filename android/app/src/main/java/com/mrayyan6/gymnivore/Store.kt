package com.mrayyan6.gymnivore

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** The app's private storage. The token is encrypted with a key that never leaves the phone's keystore. */
class Store(context: Context) {
    private val prefs = context.getSharedPreferences("widget", Context.MODE_PRIVATE)

    val hasToken: Boolean get() = prefs.contains(TOKEN)

    /** null when there is none, or when the keystore cannot read it right now. */
    fun token(): String? = try {
        prefs.getString(TOKEN, null)?.let { saved ->
            val (iv, text) = saved.split(":").map { Base64.decode(it, Base64.NO_WRAP) }
            val cipher = Cipher.getInstance(CIPHER)
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(text), Charsets.UTF_8)
        }
    } catch (_: Exception) {
        null
    }

    /** Also forgets the last answer, because the new token can belong to someone else. False when it could not be stored. */
    fun saveToken(token: String): Boolean = try {
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val saved = listOf(cipher.iv, cipher.doFinal(token.toByteArray())).joinToString(":") { Base64.encodeToString(it, Base64.NO_WRAP) }
        prefs.edit().clear().putString(TOKEN, saved).commit()
    } catch (_: Exception) {
        false
    }

    /** The last good answer and when it came in */
    val answer: String? get() = prefs.getString(ANSWER, null)
    val fetchedAt: Long get() = prefs.getLong(FETCHED_AT, 0)
    val outcome: Outcome get() = Outcome.entries.getOrElse(prefs.getInt(OUTCOME, 0)) { Outcome.OK }

    fun saveAnswer(body: String, now: Long) = prefs.edit().putString(ANSWER, body).putLong(FETCHED_AT, now).putInt(OUTCOME, Outcome.OK.ordinal).commit()
    fun saveOutcome(outcome: Outcome, why: String = "") = prefs.edit().putInt(OUTCOME, outcome.ordinal).putString(WHY, why).commit()
    /** Why the server could not be reached */
    val why: String get() = prefs.getString(WHY, null).orEmpty()

    private fun key(): SecretKey {
        val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
        (store.getKey(KEY, null) as? SecretKey)?.let { return it }
        val spec = KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).apply { init(spec) }.generateKey()
    }

    private companion object {
        const val PROVIDER = "AndroidKeyStore"
        const val CIPHER = "AES/GCM/NoPadding"
        const val KEY = "widget_token"
        const val TOKEN = "token"
        const val ANSWER = "answer"
        const val FETCHED_AT = "fetched_at"
        const val OUTCOME = "outcome"
        const val WHY = "why"
    }
}
