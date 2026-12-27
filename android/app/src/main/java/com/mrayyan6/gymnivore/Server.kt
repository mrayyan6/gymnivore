package com.mrayyan6.gymnivore

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Asks the server for today's summary. The token goes into the header only, and nothing is ever logged. */
object Server {
    private const val TIMEOUT = 15_000
    private const val MAX_BYTES = 64 * 1024

    sealed interface Answer {
        data class Good(val body: String) : Answer
        data object Refused : Answer
        /** `why` is a short technical word for the message, never the token. */
        data class Unreachable(val why: String) : Answer
    }

    fun ask(site: String, token: String): Answer {
        val connection = URL("$site/api/widget").openConnection() as HttpURLConnection
        return try {
            connection.connectTimeout = TIMEOUT
            connection.readTimeout = TIMEOUT
            // A redirect could carry the token to another server.
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.setRequestProperty("Authorization", "Bearer $token")
            connection.setRequestProperty("Accept", "application/json")
            when (connection.responseCode) {
                200 -> read(connection)?.takeIf { Summary.parse(it) != null }?.let(Answer::Good) ?: Answer.Unreachable("unexpected answer")
                401 -> Answer.Refused
                else -> Answer.Unreachable("server ${connection.responseCode}")
            }
        } catch (e: IOException) {
            Answer.Unreachable(e.javaClass.simpleName)
        } catch (e: SecurityException) {
            Answer.Unreachable(e.javaClass.simpleName)
        } finally {
            connection.disconnect()
        }
    }

    /** Sends steps and workouts. The token only allows adding these, not reading them. */
    fun send(site: String, token: String, body: String): HealthSync.Result {
        val connection = URL("$site/api/activity").openConnection() as HttpURLConnection
        return try {
            connection.connectTimeout = TIMEOUT
            connection.readTimeout = TIMEOUT
            connection.instanceFollowRedirects = false
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.setRequestProperty("Authorization", "Bearer $token")
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toByteArray()) }
            when (connection.responseCode) { 200 -> HealthSync.Result.SENT; 401 -> HealthSync.Result.REFUSED; else -> HealthSync.Result.NOT_SENT }
        } catch (_: IOException) {
            HealthSync.Result.NOT_SENT
        } catch (_: SecurityException) {
            HealthSync.Result.NOT_SENT
        } finally {
            connection.disconnect()
        }
    }

    private fun read(connection: HttpURLConnection): String? = connection.inputStream.use { input ->
        val bytes = ByteArray(MAX_BYTES)
        var size = 0
        while (size < MAX_BYTES) {
            val n = input.read(bytes, size, MAX_BYTES - size)
            if (n < 0) return String(bytes, 0, size, Charsets.UTF_8)
            size += n
        }
        null
    }
}
