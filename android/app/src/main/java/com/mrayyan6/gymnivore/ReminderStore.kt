package com.mrayyan6.gymnivore

import android.content.Context

/** Times and the switch. In their own file, because a new widget token clears the other one. */
class ReminderStore(context: Context) {
    private val prefs = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)
    /** False until the user has seen the reminder screen once */
    val seen: Boolean get() = prefs.contains(ON)
    val on: Boolean get() = prefs.getBoolean(ON, false)
    val morning: Int get() = prefs.getInt(MORNING, Reminders.MORNING)
    val evening: Int get() = prefs.getInt(EVENING, Reminders.EVENING)
    fun save(on: Boolean, morning: Int, evening: Int) = prefs.edit().putBoolean(ON, on).putInt(MORNING, morning).putInt(EVENING, evening).apply()

    private companion object {
        const val ON = "on"
        const val MORNING = "morning"
        const val EVENING = "evening"
    }
}
