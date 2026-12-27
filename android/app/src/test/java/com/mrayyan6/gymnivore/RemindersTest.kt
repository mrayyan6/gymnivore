package com.mrayyan6.gymnivore

import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RemindersTest {
    private val day = Summary("Back and triceps", listOf("Abs", "Back"), Summary.Next("Hanging knee raise", "5 kg x 10", "knee_raise", "abs"), 0, 20, 2000, 100, null, 0, 4)

    @Test fun `says what is planned in the morning`() =
        assertEquals(Reminders.Message("Today: Back and triceps", "20 sets. First: Hanging knee raise, 5 kg x 10.", false), Reminders.message(Kind.MORNING, day))

    @Test fun `asks in the evening, and knows what is logged`() {
        assertEquals(Reminders.Message("Have you done your workout?", "Back and triceps, 20 sets.", true), Reminders.message(Kind.EVENING, day))
        assertEquals("8 of 20 sets are logged. Next: Hanging knee raise.", Reminders.message(Kind.AGAIN, day.copy(setsDone = 8))?.text)
    }

    @Test fun `stays silent on rest days, before the start and after the workout`() {
        val quiet = listOf(day.copy(workout = "Rest day", next = null, setsPlanned = 0), day.copy(workout = "Starts Monday", next = null, setsPlanned = 0), day.copy(next = null, setsDone = 20), day.copy(next = null, setsDone = 8))
        for (s in quiet) for (kind in Kind.entries) assertNull(Reminders.message(kind, s))
    }

    @Test fun `finds the next time, also when the clocks change`() {
        val now = ZonedDateTime.parse("2026-12-28T09:00:00+01:00[Europe/Berlin]")
        assertEquals("2026-12-29T09:00+01:00[Europe/Berlin]", Reminders.next(now, 540).toString())
        assertEquals("2026-12-28T09:01+01:00[Europe/Berlin]", Reminders.next(now, 541).toString())
        assertEquals("2026-12-28T21:00+01:00[Europe/Berlin]", Reminders.next(now, 1260).toString())
        assertEquals("2026-12-28T23:59+01:00[Europe/Berlin]", Reminders.next(now, HealthJob.NIGHT).toString())
        assertEquals("rings once a night", "2026-12-29T23:59+01:00[Europe/Berlin]", Reminders.next(now.withHour(23).withMinute(59), HealthJob.NIGHT).toString())
        assertEquals("2027-03-28T09:00+01:00[Europe/London]", Reminders.next(ZonedDateTime.parse("2027-03-27T21:00:00Z[Europe/London]"), 540).toString())
    }

    @Test fun `asks again after an hour, but not after midnight`() {
        assertEquals(22, Reminders.again(ZonedDateTime.parse("2026-12-28T21:05:00+01:00"))?.hour)
        assertNull(Reminders.again(ZonedDateTime.parse("2026-12-28T23:05:00+01:00")))
        assertTrue(Reminders.tooLate(0, 4 * 3_600_000L)); assertFalse(Reminders.tooLate(0, 3_600_000L))
        assertEquals("09:05", Reminders.clock(545))
    }
}
