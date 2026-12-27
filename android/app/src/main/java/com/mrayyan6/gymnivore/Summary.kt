package com.mrayyan6.gymnivore

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import org.json.JSONException
import org.json.JSONObject

/** One day, exactly as the server sends it. */
data class Summary(
    val workout: String,
    val muscles: List<String>,
    val next: Next?,
    val setsDone: Int,
    val setsPlanned: Int,
    val kcalLeft: Int?,
    val proteinLeft: Int?,
    val goal: String?,
    val weekDone: Int,
    val weekPlanned: Int,
    /** Only for the bars. null without a target. */
    val kcalTarget: Int? = null,
    val proteinTarget: Int? = null,
    /** Every exercise of the day. May be empty. */
    val list: List<Item> = emptyList(),
) {
    data class Item(val name: String, val target: String, val muscle: String, val done: Boolean)
    /** `id` picks the picture and `muscle` the colour. Both may be missing. */
    data class Next(val name: String, val target: String, val id: String? = null, val muscle: String? = null)

    companion object {
        /** null when the answer is not a summary, for example a login page of a public wifi. */
        fun parse(body: String): Summary? = try {
            val json = JSONObject(body)
            val muscles = json.optJSONArray("muscles")
            Summary(
                workout = json.getString("workout"),
                muscles = List(muscles?.length() ?: 0) { muscles!!.getString(it) },
                next = json.optJSONObject("next")?.let { Next(it.getString("name"), it.getString("target"), it.textOrNull("id"), it.textOrNull("muscle")) },
                setsDone = json.getInt("sets_done"),
                setsPlanned = json.getInt("sets_planned"),
                kcalLeft = json.intOrNull("kcal_left"),
                proteinLeft = json.intOrNull("protein_left"),
                goal = if (json.isNull("goal")) null else json.getString("goal").ifBlank { null },
                weekDone = json.getInt("week_done"),
                weekPlanned = json.getInt("week_planned"),
                kcalTarget = json.intOrNull("kcal_target"),
                proteinTarget = json.intOrNull("protein_target"),
                list = json.optJSONArray("list")?.let { rows -> List(rows.length()) { i -> rows.getJSONObject(i).let { Item(it.getString("name"), it.getString("target"), it.optString("muscle"), it.optBoolean("done")) } } }.orEmpty(),
            )
        } catch (_: JSONException) {
            null
        }

        private fun JSONObject.intOrNull(key: String): Int? = if (isNull(key)) null else getInt(key)
        private fun JSONObject.textOrNull(key: String): String? = if (isNull(key)) null else getString(key)
    }
}

/** What happened the last time the widget asked the server. */
enum class Outcome { OK, OFFLINE, REFUSED }

/** Calories against the target: too little, close enough, or too much */
enum class Range { LOW, IN, OVER }

/** The texts on the widget. The Scriptable widget uses the same words. */
object WidgetText {
    /** The site sends "Starts Monday" on the days before the first training day. */
    private fun starts(s: Summary) = s.workout.startsWith("Starts ")
    fun muscles(s: Summary): String = sentence(s.muscles.joinToString(", "))
    fun nextName(s: Summary): String = s.next?.name ?: when {
        s.setsPlanned == 0 -> if (starts(s)) "Rest until then" else "Nothing planned"
        s.setsDone < s.setsPlanned -> "Workout finished"
        else -> "All sets logged"
    }
    fun setsLabel(s: Summary): String = if (s.setsPlanned == 0) "sets planned" else "sets done"
    fun sets(s: Summary): String = if (s.setsPlanned == 0) "0" else "${s.setsDone} of ${s.setsPlanned}"

    /** A number and the words under it */
    fun kcal(s: Summary): Pair<String, String> = left(s.kcalLeft, "", "kcal", "calories")
    fun protein(s: Summary): Pair<String, String> = left(s.proteinLeft, " g", "protein", "protein")

    private fun left(n: Int?, unit: String, name: String, unset: String): Pair<String, String> =
        if (n == null) "Not set" to "$unset target" else String.format(Locale.UK, "%,d", abs(n)) + unit to "$name ${if (n < 0) "over" else "left"}"

    /** One line each, for the small widget */
    fun setsLine(s: Summary): String = "${sets(s)} ${setsLabel(s)}"
    fun kcalLine(s: Summary): String = if (s.kcalLeft == null) "No calorie target" else kcal(s).let { (number, label) -> "$number $label" }
    fun proteinLine(s: Summary): String = if (s.proteinLeft == null) "No protein target" else protein(s).let { (number, label) -> "$number $label" }

    /** Today's exercises without the next one, open ones first */
    fun others(s: Summary): List<Summary.Item> = s.list.filter { it.name != s.next?.name }.sortedBy { it.done }

    /** What a tall widget lists under the next exercise, with a last line for what does not fit. */
    fun rows(s: Summary, room: Int): List<Summary.Item> {
        val others = others(s)
        if (room <= 0 || others.size <= room) return others.take(maxOf(room, 0))
        val shown = others.take(room - 1)
        return shown + Summary.Item("and ${others.size - shown.size} more", "", "", others.drop(shown.size).all { it.done })
    }

    /** Both in one line, for the lowest widget */
    fun food(s: Summary): String {
        fun part(n: Int?, unit: String) = n?.let { String.format(Locale.UK, "%,d %s %s", abs(it), unit, if (it < 0) "over" else "left") }
        return listOfNotNull(part(s.kcalLeft, "kcal"), part(s.proteinLeft, "g")).joinToString(", ").ifEmpty { "No food targets" }
    }

    /** How full a bar is, from 0 to 100. null means there is nothing to compare with, so no bar. */
    /** Up to this much under or over the target is fine. The same as KCAL_RANGE in widgets/scriptable/Gymnivore.js */
    private const val KCAL_RANGE = 200
    fun kcalRange(s: Summary): Range = (s.kcalLeft ?: 0).let { if (it > KCAL_RANGE) Range.LOW else if (it < -KCAL_RANGE) Range.OVER else Range.IN }

    fun setsBar(s: Summary): Int? = percent(s.setsDone, s.setsPlanned)
    fun kcalBar(s: Summary): Int? = eaten(s.kcalLeft, s.kcalTarget)
    fun proteinBar(s: Summary): Int? = eaten(s.proteinLeft, s.proteinTarget)

    private fun eaten(left: Int?, target: Int?): Int? = if (left == null || target == null) null else percent(target - left, target)
    private fun percent(part: Int, whole: Int): Int? = if (whole <= 0) null else (part * 100L / whole).toInt().coerceIn(0, 100)

    fun week(s: Summary): String = if (s.weekPlanned == 0 && s.weekDone == 0) "No workouts this week" else "${s.weekDone} of ${s.weekPlanned} workouts this week"
    fun goal(s: Summary): String = if (s.goal == null) week(s) else "${week(s)}. Goal: ${s.goal.replaceFirstChar(Char::lowercase)}"
    fun weekShort(s: Summary): String = if (s.weekPlanned == 0 && s.weekDone == 0) "Free week" else "${s.weekDone} of ${s.weekPlanned} this week"
    fun goalShort(s: Summary): String = listOfNotNull(weekShort(s), s.goal).joinToString(", ")

    /** Week and time in one line, for sizes without a header. Old numbers and problems come first, because the end can be cut off. */
    fun foot(s: Summary, status: String, short: Boolean): String {
        val good = !status.startsWith("From") && ". " !in status
        val week = if (short) weekShort(s) else week(s)
        val goal = s.goal?.let { ". Goal: ${it.replaceFirstChar(Char::lowercase)}" }.orEmpty()
        return (if (good) "$week. ${if (short) status.removePrefix("Updated ") else status}" else "$status. $week") + goal
    }

    /** The time comes first, because a small widget cuts the end off. Numbers from another day carry their date, so an old workout never looks like today's. */
    fun status(outcome: Outcome, fetchedAt: Long, now: Long, zone: ZoneId): String {
        val then = Instant.ofEpochMilli(fetchedAt).atZone(zone)
        val today: LocalDate = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val sameDay = then.toLocalDate() == today
        val time = DateTimeFormatter.ofPattern(if (sameDay) "HH:mm" else "d MMM, HH:mm", Locale.UK).format(then)
        val updated = if (sameDay) "Updated $time" else "From $time"
        return when (outcome) {
            Outcome.OK -> updated
            Outcome.OFFLINE -> "$updated. Offline"
            Outcome.REFUSED -> "$updated. Open Gymnivore"
        }
    }

    /** Shown when there are no numbers yet. */
    fun empty(outcome: Outcome, why: String = ""): String = when (outcome) {
        Outcome.OK -> "Loading"
        Outcome.OFFLINE -> "Gymnivore could not be reached${if (why.isEmpty()) "" else " ($why)"}. Tap refresh to try again."
        Outcome.REFUSED -> "No numbers for today yet. Open Gymnivore once, or check that the token is still active."
    }

    private fun sentence(text: String) = text.take(1) + text.drop(1).lowercase(Locale.UK)
}

object Token {
    private val SHAPE = Regex("[A-Za-z0-9_-]{43,100}")
    /** Pasting often adds spaces or a line break. null when it cannot be a token. */
    fun clean(text: String): String? = text.filterNot(Char::isWhitespace).takeIf(SHAPE::matches)
}
