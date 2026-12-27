package com.mrayyan6.gymnivore

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

object Notify {
    const val ID = 1
    private const val CHANNEL = "workout"

    fun allowed(context: Context): Boolean =
        (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()

    /** Says nothing when the numbers are not from today, because yesterday's workout would be wrong. */
    fun show(context: Context, kind: Kind) {
        val store = Store(context)
        val today = LocalDate.now()
        if (Instant.ofEpochMilli(store.fetchedAt).atZone(ZoneId.systemDefault()).toLocalDate() != today) return
        val message = store.answer?.let(Summary::parse)?.let { Reminders.message(kind, it) }
        val manager = context.getSystemService(NotificationManager::class.java)
        // Finished in the meantime, so an older reminder goes away too.
        if (message == null) return manager.cancel(ID)
        if (!allowed(context)) return
        manager.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_HIGH))
        val builder = Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.ic_notify).setColor(context.getColor(R.color.icon_background))
            .setContentTitle(message.title).setContentText(message.text).setStyle(Notification.BigTextStyle().bigText(message.text))
            .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true).setContentIntent(open(context, today, done = false))
        if (message.ask) builder
            .addAction(action(context, R.string.reminder_done, open(context, today, done = true)))
            .addAction(action(context, R.string.reminder_not_yet, ReminderReceiver.button(context, ReminderReceiver.NOT_YET)))
            .addAction(action(context, R.string.reminder_not_today, ReminderReceiver.button(context, ReminderReceiver.NOT_TODAY)))
        manager.notify(ID, builder.build())
    }

    private fun action(context: Context, text: Int, intent: PendingIntent) = Notification.Action.Builder(Icon.createWithResource(context, R.drawable.ic_notify), context.getString(text), intent).build()

    /** Opens the day of the reminder, also when it is tapped after midnight. */
    private fun open(context: Context, day: LocalDate, done: Boolean): PendingIntent {
        val intent = Intent(context, DayActivity::class.java).setAction(if (done) DayActivity.DONE else DayActivity.LOOK).putExtra(DayActivity.DAY, day.toString()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}
