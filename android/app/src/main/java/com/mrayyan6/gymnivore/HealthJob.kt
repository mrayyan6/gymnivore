package com.mrayyan6.gymnivore

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.ZonedDateTime
import kotlin.concurrent.thread

/** Sends steps and workouts a few times a day and once just before midnight, also without the widget and when the app stays closed. */
class HealthJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread(name = "health") {
            var again = false
            try {
                again = when (HealthSync.run(applicationContext, pause = if (params.jobId == NIGHT_ID) 0 else PAUSE)) {
                    HealthSync.Result.NOT_SENT -> true
                    HealthSync.Result.NOT_READ -> Health.quietly(applicationContext)
                    else -> false
                }
            } finally { jobFinished(params, again) }
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true

    companion object {
        /** 1 is FetchJob and 2 is RemindJob. */
        private const val ID = 3
        private const val NIGHT_ID = 4
        /** 23:59, so the day is complete. What is walked after it, or a night without internet, is added to the right day by the next sync. */
        const val NIGHT = 23 * 60 + 59
        const val HOURS = 4
        /** Shorter than for the widget, so opening the app just before does not cost this job its turn. */
        private const val PAUSE = 10 * 60_000L

        /** Safe to call at any time. A job that is waiting already stays, because setting it again would start its 4 hours again. */
        fun schedule(context: Context) {
            if (!Health.allowed(context)) return
            setAlarm(context)
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (jobs.getPendingJob(ID) != null) return
            jobs.schedule(
                JobInfo.Builder(ID, ComponentName(context, HealthJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(HOURS * 60 * 60_000L).setPersisted(true).build(),
            )
        }

        private fun setAlarm(context: Context) {
            val alarms = context.getSystemService(AlarmManager::class.java)
            val at = Reminders.next(ZonedDateTime.now(), NIGHT).toInstant().toEpochMilli()
            val ring = PendingIntent.getBroadcast(context, NIGHT_ID, Intent(context, ReminderReceiver::class.java).setAction(ReminderReceiver.NIGHT), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            // Without the permission for exact times it can come up to an hour late.
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
        }

        /** Sends now. A job, for the same reason as FetchJob. */
        fun night(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            val job = { fast: Boolean ->
                JobInfo.Builder(NIGHT_ID, ComponentName(context, HealthJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .apply { if (fast && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setExpedited(true) }.build()
            }
            if (jobs.schedule(job(true)) != JobScheduler.RESULT_SUCCESS) jobs.schedule(job(false))
        }
    }
}
