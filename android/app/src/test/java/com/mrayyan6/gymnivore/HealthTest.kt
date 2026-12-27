package com.mrayyan6.gymnivore

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HealthTest {
    private val day = LocalDate.of(2026, 12, 31)
    private val game = Move("workout:1", day, "football", 60.0, 5.1234, null, 499.96)
    private val steps = Move("steps:$day", day, "steps", null, null, 10000, null)

    @Test fun `sends numbers the site accepts, with null for what is missing`() {
        val json = game.json()
        assertEquals("2026-12-31", json.getString("local_date")); assertEquals(5.12, json.getDouble("km"), 0.0); assertEquals(500.0, json.getDouble("kcal"), 0.0); assertTrue(json.isNull("steps"))
        assertTrue(Move.body(listOf(game, steps)).startsWith("[{"))
    }

    @Test fun `counts the same minutes once`() {
        fun total(vararg parts: Part) = Part.total(parts.toList(), 0, 90)
        val match = Part(0, 90, 700.0)
        val pieces = (0L until 90 step 10).map { Part(it, it + 10, 70.0) }
        assertEquals(0.0, total(), 0.0)
        assertEquals(700.0, total(match), 0.001)
        assertEquals("the same record twice", 700.0, total(match, match), 0.001)
        assertEquals("pieces that follow each other all count", 630.0, total(*pieces.toTypedArray()), 0.001)
        assertEquals("in any order", 630.0, total(*pieces.reversed().toTypedArray()), 0.001)
        assertEquals("one long record and its pieces", 700.0, total(*pieces.toTypedArray(), match), 0.001)
        assertEquals("half over each other", 450.0, total(Part(0, 60, 300.0), Part(30, 90, 300.0)), 0.001)
        assertEquals("a break in between adds nothing", 200.0, total(Part(0, 20, 100.0), Part(70, 90, 100.0)), 0.001)
        assertEquals("only the part inside the match", 350.0, total(Part(45, 135, 700.0)), 0.001)
        assertEquals("a record without a length", 5.0, total(Part(10, 10, 5.0), Part(10, 10, 5.0)), 0.001)
    }

    @Test fun `counts every source of steps on its own`() {
        val phone = listOf(Part(0, 10, 900.0), Part(30, 40, 800.0))
        val samsung = listOf(Part(5, 15, 1000.0), Part(5, 15, 1000.0), Part(50, 60, 1000.0), Part(95, 105, 400.0))
        val each = Part.each(mapOf("android" to phone, "com.sec.android.app.shealth" to samsung, "empty" to emptyList()), 0, 100)
        assertEquals("the same record twice counts once, and only the part before midnight", mapOf("android" to 1700L, "com.sec.android.app.shealth" to 2200L), each)
        assertEquals("\n\nSteps of that day by source. Only the highest one counts:\nSamsung Health: 2,200\nThis phone: 1,700", HealthText.sources(each))
        assertEquals("", HealthText.sources(mapOf("android" to 1700L)))
    }

    @Test fun `says what was found`() {
        assertEquals("Found 10,000 steps on Thursday and 1 workout in the last 4 days. Gymnivore has it.", HealthText.found(listOf(steps, game), HealthSync.Result.SENT))
        assertTrue(HealthText.found(emptyList(), HealthSync.Result.NOTHING).startsWith("Nothing is shared yet"))
        assertTrue(HealthText.found(listOf(game), HealthSync.Result.NOT_SENT).contains("could not be reached"))
        assertTrue(HealthText.found(listOf(game), HealthSync.Result.SENT).endsWith("Health Connect has no steps for these days."))
    }

    @Test fun `says how it goes while the app is closed`() {
        val at = java.time.Instant.parse("2026-12-26T09:05:00Z").toEpochMilli()
        fun text(sent: Long, tried: Long, result: HealthSync.Result) = HealthText.alone(HealthSync.Alone(sent, tried, result), java.time.ZoneId.of("Europe/Berlin"))
        assertEquals("\n\nLast sent by itself: Saturday 26 December, 10:05.", text(at, at, HealthSync.Result.SENT))
        assertEquals("nothing new is not a problem", "\n\nLast sent by itself: Saturday 26 December, 10:05.", text(at, at + 3_600_000, HealthSync.Result.NOTHING))
        assertEquals("\n\nLast sent by itself: Saturday 26 December, 10:05. It tried on Saturday 26 December, 11:05, but Health Connect did not answer.", text(at, at + 3_600_000, HealthSync.Result.NOT_READ))
        assertEquals("\n\nIt has not sent anything by itself yet. The first time can take up to 8 hours.", text(0, 0, HealthSync.Result.SENT))
        assertTrue(HealthText.found(listOf(steps), HealthSync.Result.REFUSED).contains("make a new one"))
    }

    @Test fun `says why nothing was found`() {
        fun why(s: Shared) = HealthText.found(emptyList(), HealthSync.Result.NOTHING, s)
        assertTrue(why(Shared(true, true, null, null, 0)).contains("Health Connect is empty"))
        assertTrue(why(Shared(false, true, null, day, 1)).startsWith("Gymnivore may not read steps."))
        assertEquals("Nothing to count in the last 4 days. Health Connect has workouts, but no steps. 2 workouts are left out on purpose: gym training and yoga do not raise your calories, and anything under 10 minutes, or 5 for a run, is too short.", why(Shared(true, true, null, day, 2)))
        assertEquals("Nothing to count in the last 4 days. The last steps in Health Connect are from 31 December. The last workout is from 31 December.", why(Shared(true, true, day, day, 0)))
    }
}
