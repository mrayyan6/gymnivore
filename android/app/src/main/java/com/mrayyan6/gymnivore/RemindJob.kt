package com.mrayyan6.gymnivore

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import kotlin.concurrent.thread

/** Gets today's numbers first, so a workout that was just logged is not asked about. A job, for the same reason as FetchJob. */
class RemindJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        val kind = Kind.entries.firstOrNull { it.name == params.extras.getString(KIND) } ?: return false
        val due = params.extras.getLong(DUE)
        thread(name = "remind") {
            try {
                HealthSync.run(applicationContext)
                FetchJob.fetch(applicationContext)
                if (!Reminders.tooLate(due, System.currentTimeMillis())) Notify.show(applicationContext, kind)
                GymWidget.drawAll(applicationContext)
            } finally { jobFinished(params, false) }
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true

    companion object {
        private const val ID = 2
        private const val KIND = "kind"
        private const val DUE = "due"

        fun schedule(context: Context, kind: Kind) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            val extras = PersistableBundle().apply { putString(KIND, kind.name); putLong(DUE, System.currentTimeMillis()) }
            val job = { fast: Boolean ->
                JobInfo.Builder(ID, ComponentName(context, RemindJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setExtras(extras)
                    .apply { if (fast && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setExpedited(true) }.build()
            }
            if (jobs.schedule(job(true)) != JobScheduler.RESULT_SUCCESS) jobs.schedule(job(false))
        }
    }
}
