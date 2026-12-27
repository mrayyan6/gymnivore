package com.mrayyan6.gymnivore

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import java.time.ZonedDateTime

/** Wakes up at the two times and just before midnight, after a restart and after a change of the clock, and hears the buttons "Not yet" and "Not today". */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            RING -> {
                val kind = Kind.entries.firstOrNull { it.name == intent.getStringExtra(KIND) } ?: return
                schedule(context)
                if (!ReminderStore(context).on) return
                // Without internet the last answer is used, if it is from today. Otherwise the job asks for a fresh one first.
                if (context.getSystemService(ConnectivityManager::class.java).activeNetwork == null) Notify.show(context, kind)
                else RemindJob.schedule(context, kind)
            }
            NIGHT -> { HealthJob.night(context); HealthJob.schedule(context) }
            NOT_YET -> {
                context.getSystemService(NotificationManager::class.java).cancel(Notify.ID)
                Reminders.again(ZonedDateTime.now())?.let { set(context, Kind.AGAIN, it) }
            }
            NOT_TODAY -> context.getSystemService(NotificationManager::class.java).cancel(Notify.ID)
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> { schedule(context); HealthJob.schedule(context) }
        }
    }

    companion object {
        const val RING = "com.mrayyan6.gymnivore.RING"
        /** Time to send the steps of the whole day */
        const val NIGHT = "com.mrayyan6.gymnivore.NIGHT"
        const val NOT_YET = "com.mrayyan6.gymnivore.NOT_YET"
        const val NOT_TODAY = "com.mrayyan6.gymnivore.NOT_TODAY"
        const val KIND = "kind"
        private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

        /** Sets both alarms again. Safe to call at any time. */
        fun schedule(context: Context) {
            val store = ReminderStore(context)
            if (!store.on) return cancel(context)
            val now = ZonedDateTime.now()
            set(context, Kind.MORNING, Reminders.next(now, store.morning))
            set(context, Kind.EVENING, Reminders.next(now, store.evening))
        }

        private fun cancel(context: Context) {
            for (kind in Kind.entries) context.getSystemService(AlarmManager::class.java).cancel(ring(context, kind))
        }

        /** May come a few minutes late, which needs no extra permission. */
        private fun set(context: Context, kind: Kind, at: ZonedDateTime) =
            context.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.toInstant().toEpochMilli(), ring(context, kind))

        private fun ring(context: Context, kind: Kind) =
            PendingIntent.getBroadcast(context, kind.code, Intent(context, ReminderReceiver::class.java).setAction(RING).putExtra(KIND, kind.name), FLAGS)

        fun button(context: Context, action: String): PendingIntent = PendingIntent.getBroadcast(context, 0, Intent(context, ReminderReceiver::class.java).setAction(action), FLAGS)
    }
}
