package com.mrayyan6.gymnivore

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import kotlin.concurrent.thread

/** Gets new numbers as a job, because newer Android versions block the internet for a widget that asks from the background. */
class FetchJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread(name = "widget") {
            try { HealthSync.run(applicationContext); fetch(applicationContext) } finally {
                try { GymWidget.drawAll(applicationContext) } finally { jobFinished(params, false) }
            }
        }
        return true
    }

    /** Android ended the job early, for example because the internet went away. Try again later. */
    override fun onStopJob(params: JobParameters): Boolean = true

    companion object {
        private const val ID = 1

        fun schedule(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            val job = { fast: Boolean ->
                JobInfo.Builder(ID, ComponentName(context, FetchJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .apply { if (fast && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setExpedited(true) }.build()
            }
            // Android can refuse a fast job when too many ran today. A normal one is only a little slower.
            if (jobs.schedule(job(true)) != JobScheduler.RESULT_SUCCESS) jobs.schedule(job(false))
        }

        /** Asks the server and saves the answer. Never call it on the main thread. */
        fun fetch(context: Context): Server.Answer? {
            val store = Store(context)
            val token = store.token() ?: return null
            val answer = Server.ask(context.getString(R.string.site), token)
            // The token was replaced while waiting, so this answer may be about someone else.
            if (store.token() != token) return null
            when (answer) {
                is Server.Answer.Good -> store.saveAnswer(answer.body, System.currentTimeMillis())
                Server.Answer.Refused -> store.saveOutcome(Outcome.REFUSED)
                is Server.Answer.Unreachable -> store.saveOutcome(Outcome.OFFLINE, answer.why)
            }
            return answer
        }
    }
}
