package com.mrayyan6.gymnivore

import java.time.LocalDateTime
import java.time.ZoneId
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SummaryTest {
    private val full = """{"goal":"Back and shoulders","next":{"name":"Lat pulldown","target":"40 kg x 10"},"workout":"Upper body","muscles":["Abs","Chest","Back"],"sets_done":4,"sets_planned":16,
        "kcal_left":1200,"protein_left":50,"week_done":2,"week_planned":4,"updated_at":"2026-12-24T11:00:00.123+00:00"}"""

    private fun with(vararg changes: Pair<String, Any?>): Summary {
        val json = JSONObject(full)
        for ((key, value) in changes) json.put(key, value ?: JSONObject.NULL)
        return Summary.parse(json.toString())!!
    }

    @Test fun `reads every field`() {
        assertEquals(Summary("Upper body", listOf("Abs", "Chest", "Back"), Summary.Next("Lat pulldown", "40 kg x 10"), 4, 16, 1200, 50, "Back and shoulders", 2, 4), Summary.parse(full))
    }

    @Test fun `reads the picture and the colour of the next exercise, also when they are missing`() {
        val next = JSONObject().put("name", "Plank").put("target", "45 seconds")
        assertEquals(Summary.Next("Plank", "45 seconds"), with("next" to next).next)
        assertEquals(Summary.Next("Plank", "45 seconds", "plank", "abs"), with("next" to next.put("id", "plank").put("muscle", "abs")).next)
    }

    @Test fun `lists the other exercises, open ones first, and counts what does not fit`() {
        val item = { name: String, done: Boolean -> JSONObject().put("name", name).put("target", "3 sets").put("muscle", "back").put("done", done) }
        val s = with("list" to org.json.JSONArray(listOf(item("Plank", true), item("Lat pulldown", false), item("Cable row", false), item("Curl", false))))
        assertEquals(listOf("Cable row", "Curl", "Plank"), WidgetText.rows(s, 5).map { it.name })
        assertEquals(listOf("Cable row", "and 2 more"), WidgetText.rows(s, 2).map { it.name })
        assertEquals(emptyList<String>(), WidgetText.rows(s, 0).map { it.name })
        assertEquals(emptyList<Summary.Item>(), Summary.parse(full)!!.list)
    }

    @Test fun `says when training starts instead of 0 of 0`() {
        val s = with("workout" to "Starts Monday", "next" to null, "sets_done" to 0, "sets_planned" to 0, "week_done" to 0, "week_planned" to 0)
        assertEquals("Rest until then", WidgetText.nextName(s)); assertEquals("No workouts this week", WidgetText.week(s))
    }

    @Test fun `null stays null and never becomes zero or the word null`() {
        val s = with("kcal_left" to null, "protein_left" to null, "goal" to null, "next" to null)
        assertNull(s.kcalLeft); assertNull(s.proteinLeft); assertNull(s.goal); assertNull(s.next)
        assertEquals("Not set" to "calories target", WidgetText.kcal(s))
        assertEquals("No food targets", WidgetText.food(s))
        assertEquals("2 of 4 workouts this week", WidgetText.goal(s))
        assertEquals("2 of 4 this week", WidgetText.goalShort(s))
        assertEquals("No calorie target", WidgetText.kcalLine(s))
        assertEquals("No protein target", WidgetText.proteinLine(s))
    }

    @Test fun `bars show what was eaten, and stay away without a target`() {
        val s = with("kcal_target" to 2500, "protein_target" to 100, "kcal_left" to 1250, "protein_left" to 40)
        assertEquals(50, WidgetText.kcalBar(s)); assertEquals(60, WidgetText.proteinBar(s)); assertEquals(25, WidgetText.setsBar(s))
        val over = with("kcal_target" to 2500, "protein_target" to 100, "kcal_left" to -200, "protein_left" to -5)
        assertEquals(100, WidgetText.kcalBar(over)); assertEquals(100, WidgetText.proteinBar(over))
        // An older site sends no targets, and a target can be missing or zero.
        for (none in listOf(Summary.parse(full)!!, with("kcal_target" to null, "protein_target" to null), with("kcal_target" to 0, "protein_target" to 0))) {
            assertNull(WidgetText.kcalBar(none)); assertNull(WidgetText.proteinBar(none))
        }
        assertNull(WidgetText.setsBar(with("sets_done" to 0, "sets_planned" to 0)))
    }

    @Test fun `calories are low, fine or over around the target`() {
        for ((left, range) in listOf(2600 to Range.LOW, 201 to Range.LOW, 200 to Range.IN, 0 to Range.IN, -200 to Range.IN, -201 to Range.OVER)) assertEquals(range, WidgetText.kcalRange(with("kcal_left" to left)))
    }

    @Test fun `puts the week and the time in one line, old numbers first`() {
        val s = Summary.parse(full)!!
        assertEquals("2 of 4 workouts this week. Updated 18:05. Goal: back and shoulders", WidgetText.foot(s, "Updated 18:05", short = false))
        assertEquals("2 of 4 this week. 18:05", WidgetText.foot(s.copy(goal = null), "Updated 18:05", short = true))
        assertEquals("Updated 18:05. Refreshing. 2 of 4 this week", WidgetText.foot(s.copy(goal = null), "Updated 18:05. Refreshing", short = true))
        assertEquals("Updated 18:05. Offline. 2 of 4 this week", WidgetText.foot(s.copy(goal = null), "Updated 18:05. Offline", short = true))
        assertEquals("From 24 Dec, 18:05. 2 of 4 workouts this week", WidgetText.foot(s.copy(goal = null), "From 24 Dec, 18:05", short = false))
    }

    @Test fun `refuses anything that is not a summary`() {
        for (body in listOf("", "null", "[]", "<html>Sign in to this wifi</html>", """{"error":"No access"}""", """{"workout":"Legs"}""")) assertNull(body, Summary.parse(body))
    }

    @Test fun `writes the numbers`() {
        val s = Summary.parse(full)!!
        assertEquals("Abs, chest, back", WidgetText.muscles(s))
        assertEquals("4 of 16", WidgetText.sets(s))
        assertEquals("4 of 16 sets done", WidgetText.setsLine(s))
        assertEquals("1,200 kcal left", WidgetText.kcalLine(s))
        assertEquals("1,200" to "kcal left", WidgetText.kcal(s))
        assertEquals("50 g" to "protein left", WidgetText.protein(s))
        assertEquals("1,200 kcal left, 50 g left", WidgetText.food(s))
        assertEquals("2 of 4 workouts this week. Goal: back and shoulders", WidgetText.goal(s))
    }

    @Test fun `says over when more was eaten`() {
        val s = with("kcal_left" to -200, "protein_left" to -5)
        assertEquals("200" to "kcal over", WidgetText.kcal(s))
        assertEquals("5 g" to "protein over", WidgetText.protein(s))
        assertEquals("200 kcal over, 5 g over", WidgetText.food(s))
    }

    @Test fun `explains why there is no next exercise`() {
        assertEquals("All sets logged", WidgetText.nextName(with("next" to null, "sets_done" to 16)))
        assertEquals("Workout finished", WidgetText.nextName(with("next" to null)))
        val rest = with("next" to null, "sets_done" to 0, "sets_planned" to 0)
        assertEquals("Nothing planned", WidgetText.nextName(rest))
        assertEquals("0 sets planned", WidgetText.setsLine(rest))
    }

    private val zone = ZoneId.of("Europe/Berlin")
    private fun at(text: String) = LocalDateTime.parse(text).atZone(zone).toInstant().toEpochMilli()

    @Test fun `shows the time, and the date too when the numbers are from another day`() {
        val then = at("2026-12-24T18:05")
        assertEquals("Updated 18:05", WidgetText.status(Outcome.OK, then, at("2026-12-24T18:20"), zone))
        assertEquals("Updated 18:05. Offline", WidgetText.status(Outcome.OFFLINE, then, at("2026-12-24T23:59"), zone))
        assertEquals("From 24 Dec, 18:05. Offline", WidgetText.status(Outcome.OFFLINE, then, at("2026-12-25T00:01"), zone))
        assertEquals("Updated 18:05. Open Gymnivore", WidgetText.status(Outcome.REFUSED, then, at("2026-12-24T19:00"), zone))
    }

    @Test fun `cleans a pasted token and refuses half of one`() {
        val token = "aB3_-".repeat(9).take(43)
        assertEquals(token, Token.clean("  $token\n"))
        assertNull(Token.clean(token.dropLast(1)))
        assertNull(Token.clean(""))
        assertNull(Token.clean("$token\u00e9"))
    }
}
