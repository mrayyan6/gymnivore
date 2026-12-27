package com.mrayyan6.gymnivore

import android.app.NotificationManager
import android.net.Uri
import android.os.Bundle
import java.time.LocalDate
import java.time.format.DateTimeParseException

/** Opens one day from a reminder. Not exported, so no other app can use it to log a workout. */
class DayActivity : OpenActivity() {
    override fun page(site: Uri): Uri {
        val day = try { LocalDate.parse(intent.getStringExtra(DAY).orEmpty()) } catch (_: DateTimeParseException) { return site }
        return site.buildUpon().appendPath("day").appendPath(day.toString()).apply { if (intent.action == DONE) appendQueryParameter("done", "1") }.build()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // A button of a notification does not close it by itself.
        getSystemService(NotificationManager::class.java).cancel(Notify.ID)
        super.onCreate(savedInstanceState)
    }

    companion object {
        const val LOOK = "com.mrayyan6.gymnivore.LOOK"
        const val DONE = "com.mrayyan6.gymnivore.DONE"
        const val DAY = "day"
    }
}
