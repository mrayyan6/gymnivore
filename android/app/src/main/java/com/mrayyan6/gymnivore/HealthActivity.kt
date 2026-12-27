package com.mrayyan6.gymnivore

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.TextView
import kotlin.concurrent.thread

/** Connects Samsung Health, and shows what Gymnivore got from it. Android also opens it to explain why the app asks. */
class HealthActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.health)
        SetupActivity.keepClearOfBars(findViewById(R.id.root))
        findViewById<Button>(R.id.connect).setOnClickListener { if (Health.allowed(this) && !mayAsk()) check() else connect() }
        findViewById<Button>(R.id.samsung).setOnClickListener { openSamsungHealth() }
        findViewById<Button>(R.id.health_connect).setOnClickListener { open(Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")) }
        findViewById<Button>(R.id.close).setOnClickListener { finish() }
        if (Health.allowed(this) && savedInstanceState == null) check()
    }

    /** Also after coming back from Health Connect, where the user may have allowed more. */
    override fun onResume() {
        super.onResume()
        draw()
    }

    /** Connected, but not in the background yet, on a phone that can ask for it */
    private fun mayAsk() = !Health.quietly(this) && Health.canAskQuietly(this)

    private fun draw() {
        val on = Health.allowed(this)
        if (on) HealthJob.schedule(this)
        findViewById<Button>(R.id.connect).setText(when { !on -> R.string.health_connect; mayAsk() -> R.string.health_allow_background; else -> R.string.health_check })
        for (id in listOf(R.id.connect, R.id.health_connect)) findViewById<View>(id).visibility = if (Health.possible) View.VISIBLE else View.GONE
        findViewById<TextView>(R.id.state).setText(when { !Health.possible -> R.string.health_old; !Store(this).hasToken -> R.string.reminder_no_token; on && mayAsk() -> R.string.health_only_open; on && !Health.quietly(this) -> R.string.health_only_open_old; on -> R.string.health_on; else -> R.string.health_off })
    }

    @SuppressLint("NewApi") // The button is only there when it is possible.
    private fun connect() = requestPermissions(if (Health.allowed(this)) arrayOf(Health.BACKGROUND) else Health.permissions, 1)

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        draw()
        if (Health.allowed(this)) check()
    }

    /** Reads again, so the user sees at once if Samsung Health shares something. */
    private fun check() {
        val found = findViewById<TextView>(R.id.found)
        found.visibility = View.VISIBLE
        found.setText(R.string.health_reading)
        thread(name = "health") {
            val list = Health.read(applicationContext)
            val result = HealthSync.run(applicationContext, force = true)
            val shared = if (list != null && list.isEmpty()) Health.shared(applicationContext) else null
            val day = list?.filter { it.kind == "steps" }?.maxOfOrNull { it.date }
            val sources = if (day != null) Health.sources(applicationContext, day) else emptyMap()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                found.text = HealthText.found(list, result, shared) + (if (Health.quietly(this) && Store(this).hasToken) HealthText.alone(HealthSync.alone(this), java.time.ZoneId.systemDefault()) else "") + HealthText.sources(sources)
            }
        }
    }

    private fun open(intent: Intent) = try { startActivity(intent) } catch (_: ActivityNotFoundException) { findViewById<TextView>(R.id.state).setText(R.string.health_missing) }

    private fun openSamsungHealth() {
        val intent = packageManager.getLaunchIntentForPackage("com.sec.android.app.shealth") ?: return findViewById<TextView>(R.id.state).setText(R.string.health_missing)
        open(intent)
    }
}

object HealthText {
    /** Shows the user if it also works while the app is closed */
    fun alone(last: HealthSync.Alone, zone: java.time.ZoneId): String {
        val time = { at: Long -> java.time.Instant.ofEpochMilli(at).atZone(zone).format(java.time.format.DateTimeFormatter.ofPattern("EEEE d MMMM, HH:mm", java.util.Locale.UK)) }
        val sent = if (last.sentAt > 0) "Last sent by itself: ${time(last.sentAt)}." else if (last.triedAt == 0L) "It has not sent anything by itself yet. The first time can take up to ${HealthJob.HOURS * 2} hours." else "It has not sent anything by itself yet."
        val why = when (last.result) {
            HealthSync.Result.NOT_READ -> "Health Connect did not answer"
            HealthSync.Result.NOT_SENT -> "Gymnivore could not be reached"
            HealthSync.Result.REFUSED -> "the token of the widget was refused"
            else -> null
        }
        return "\n\n$sent" + if (why != null && last.triedAt > last.sentAt) " It tried on ${time(last.triedAt)}, but $why." else ""
    }

    /** Which app counted how many steps, only when there is more than one */
    fun sources(steps: Map<String, Long>): String {
        if (steps.size < 2) return ""
        val lines = steps.entries.sortedByDescending { it.value }.map { (app, n) -> "${if (app == "com.sec.android.app.shealth") "Samsung Health" else if (app == "android" || app.startsWith("com.android.") || app.startsWith("com.google.android.healthconnect")) "This phone" else app}: ${"%,d".format(java.util.Locale.UK, n)}" }
        return "\n\nSteps of that day by source. Only the highest one counts:\n${lines.joinToString("\n")}"
    }

    /** Why there is nothing, as exactly as Health Connect lets us know */
    private fun nothing(s: Shared): String {
        val missing = listOfNotNull("steps".takeIf { !s.maySteps }, "exercise".takeIf { !s.mayWorkouts })
        if (missing.isNotEmpty()) return "Gymnivore may not read ${missing.joinToString(" and ")}. Open Health Connect, then App permissions, then Gymnivore, and allow everything."
        if (s.lastSteps == null && s.lastWorkout == null) return "Gymnivore is allowed to read, but Health Connect is empty. Samsung Health has not put any steps or workouts in it in the last 30 days.\n\n1. Open Health Connect, then App permissions, then Samsung Health, and allow everything under Allowed to write.\n2. Record a new walk of at least 10 minutes in Samsung Health. Only new workouts are shared.\n3. Tap Check again.\n\nThe sync with Samsung Cloud is something else and does not help here."
        val day = java.time.format.DateTimeFormatter.ofPattern("d MMMM", java.util.Locale.UK)
        return listOfNotNull(
            "Nothing to count in the last 4 days.",
            if (s.lastSteps == null) "Health Connect has workouts, but no steps." else "The last steps in Health Connect are from ${s.lastSteps.format(day)}.",
            if (s.leftOut > 0) "${if (s.leftOut == 1) "1 workout is" else "${s.leftOut} workouts are"} left out on purpose: gym training and yoga do not raise your calories, and anything under 10 minutes, or 5 for a run, is too short." else s.lastWorkout?.let { "The last workout is from ${it.format(day)}." },
        ).joinToString(" ")
    }

    fun found(list: List<Move>?, result: HealthSync.Result, shared: Shared? = null): String {
        if (list == null) return "Health Connect did not answer. Try again in a moment."
        if (list.isEmpty()) return shared?.let(::nothing) ?: "Nothing is shared yet. In Samsung Health, open Settings, then Health Connect, and allow steps and exercise."
        val steps = list.filter { it.kind == "steps" }.maxByOrNull { it.date }
        val workouts = list.count { it.kind != "steps" }
        val text = listOfNotNull(steps?.let { "${"%,d".format(java.util.Locale.UK, it.steps)} steps on ${it.date.dayOfWeek.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.UK)}" }, if (workouts == 1) "1 workout" else if (workouts > 1) "$workouts workouts" else null).joinToString(" and ")
        if (result == HealthSync.Result.REFUSED) return "Found $text, but the token of the widget is missing or was cancelled. In Gymnivore, open Settings, then Home screen widget, and make a new one."
        return if (result == HealthSync.Result.NOT_SENT) "Found $text, but Gymnivore could not be reached. It tries again by itself." else "Found $text in the last 4 days. Gymnivore has it.${if (steps == null) " Health Connect has no steps for these days." else ""}"
    }
}
