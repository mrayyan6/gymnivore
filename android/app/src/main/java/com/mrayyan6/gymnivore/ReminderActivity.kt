package com.mrayyan6.gymnivore

import android.Manifest
import android.app.Activity
import android.app.TimePickerDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.TextView

/** Switches the reminders on or off and sets their times. Opens once by itself, and later from Settings in Gymnivore. */
class ReminderActivity : Activity() {
    private val store by lazy { ReminderStore(this) }
    private var morning = 0
    private var evening = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.reminders)
        SetupActivity.keepClearOfBars(findViewById(R.id.root))
        morning = savedInstanceState?.getInt(MORNING) ?: store.morning
        evening = savedInstanceState?.getInt(EVENING) ?: store.evening
        findViewById<View>(R.id.no_token).visibility = if (Store(this).hasToken) View.GONE else View.VISIBLE
        findViewById<Button>(R.id.morning).setOnClickListener { pick(morning) { morning = it } }
        findViewById<Button>(R.id.evening).setOnClickListener { pick(evening) { evening = it } }
        findViewById<Button>(R.id.on).setOnClickListener { turnOn() }
        findViewById<Button>(R.id.off).setOnClickListener { save(false); leave() }
        findViewById<Button>(R.id.phone_settings).setOnClickListener {
            startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        }
        draw()
    }

    override fun onResume() {
        super.onResume()
        // The permission can be given in the phone settings in the meantime.
        if (Notify.allowed(this)) findViewById<View>(R.id.blocked).visibility = View.GONE
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        state.putInt(MORNING, morning)
        state.putInt(EVENING, evening)
    }

    private fun pick(now: Int, use: (Int) -> Unit) = TimePickerDialog(this, { _, hour, minute -> use(hour * 60 + minute); draw() }, now / 60, now % 60, true).show()

    private fun draw() {
        findViewById<Button>(R.id.morning).text = Reminders.clock(morning)
        findViewById<Button>(R.id.evening).text = Reminders.clock(evening)
        findViewById<TextView>(R.id.state).setText(if (store.on) R.string.reminder_is_on else R.string.reminder_is_off)
        findViewById<Button>(R.id.on).setText(if (store.on) R.string.reminder_save else R.string.reminder_on)
        findViewById<Button>(R.id.off).setText(if (store.on) R.string.reminder_off else R.string.reminder_no)
    }

    private fun turnOn() {
        if (Notify.allowed(this)) { save(true); return leave() }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        } else blocked()
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        if (Notify.allowed(this)) { save(true); leave() } else blocked()
    }

    private fun blocked() { findViewById<View>(R.id.blocked).visibility = View.VISIBLE }

    private fun save(on: Boolean) {
        store.save(on, morning, evening)
        ReminderReceiver.schedule(this)
    }

    private fun leave() {
        if (intent.getBooleanExtra(THEN_OPEN, false)) startActivity(Intent(this, OpenActivity::class.java))
        finish()
    }

    companion object {
        const val THEN_OPEN = "then_open"
        private const val MORNING = "morning"
        private const val EVENING = "evening"
    }
}
