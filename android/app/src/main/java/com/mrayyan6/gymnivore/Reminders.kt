package com.mrayyan6.gymnivore

import java.time.LocalTime
import java.time.ZonedDateTime

/** The two reminders of a day, and "again" for the one that was put off. */
enum class Kind(val code: Int) { MORNING(1), EVENING(2), AGAIN(3) }

/** When to remind and what to say. No Android here, so it can be tested. */
object Reminders {
    const val MORNING = 9 * 60
    const val EVENING = 21 * 60
    private const val AGAIN_AFTER = 60L
    /** A reminder that comes much too late, for example because the phone was off, is dropped. */
    private const val LATE = 3 * 60L

    data class Message(val title: String, val text: String, /** Shows the buttons to answer with */ val ask: Boolean)

    /** null when there is nothing to remind of: a rest day, before the first training day, or when the workout is finished. */
    fun message(kind: Kind, s: Summary): Message? {
        val next = s.next ?: return null
        if (s.setsPlanned == 0) return null
        val sets = if (s.setsPlanned == 1) "1 set" else "${s.setsPlanned} sets"
        return if (kind == Kind.MORNING) Message("Today: ${s.workout}", "$sets. First: ${next.name}, ${next.target}.", ask = false)
        else Message("Have you done your workout?", if (s.setsDone == 0) "${s.workout}, $sets." else "${s.setsDone} of $sets are logged. Next: ${next.name}.", ask = true)
    }

    /** The next time the clock shows this many minutes after midnight. */
    fun next(now: ZonedDateTime, minutes: Int): ZonedDateTime {
        val time = LocalTime.of(minutes / 60, minutes % 60)
        val today = now.with(time).withSecond(0).withNano(0)
        return if (today.isAfter(now)) today else now.plusDays(1).with(time).withSecond(0).withNano(0)
    }

    /** One hour later, but null when that would be the next day. */
    fun again(now: ZonedDateTime): ZonedDateTime? = now.plusMinutes(AGAIN_AFTER).takeIf { it.toLocalDate() == now.toLocalDate() }

    fun tooLate(due: Long, now: Long): Boolean = now - due > LATE * 60_000

    fun clock(minutes: Int): String = "%02d:%02d".format(minutes / 60, minutes % 60)
}
