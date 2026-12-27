package com.mrayyan6.gymnivore

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Typeface
import android.text.TextPaint
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews

/**
 * Draws the widget. Every size, text and visibility is set each time, because Android reuses the views of the last drawing.
 * Colours stay in the resources, so they follow light and dark without a new drawing.
 */
object WidgetViews {
    private const val WIDE_FROM_DP = 250

    /** One way to fill the widget. Text sizes in sp, where 0 leaves the row out. */
    private data class Look(
        val pad: Int, val title: Float, val muscles: Float, val label: Boolean, val name: Float, val target: Float, /** The target under the name, with the picture next to them */ val below: Boolean,
        /** Words under the numbers. Without them, number and words share one line. */
        val number: Float, val words: Float, val rings: Boolean, val foot: Float,
    )

    // Biggest first. The first one that fits the height is used, and the next exercise gets the height that is left.
    private val WIDE = listOf(
        Look(14, 32f, 14f, true, 23f, 46f, true, 24f, 13f, true, 13f),
        Look(13, 28f, 13f, true, 20f, 38f, true, 22f, 12f, true, 12f),
        Look(12, 25f, 12f, true, 18f, 32f, true, 21f, 12f, true, 12f),
        Look(10, 23f, 11f, true, 16f, 28f, true, 20f, 11f, true, 11f),
        Look(10, 21f, 11f, true, 15f, 24f, true, 19f, 11f, true, 10f),
        Look(9, 20f, 10.5f, false, 15f, 26f, true, 18f, 10.5f, true, 10f),
        Look(10, 20f, 11f, true, 15f, 24f, false, 18f, 11f, true, 10f),
        Look(8, 18f, 0f, false, 15f, 22f, false, 17f, 11f, false, 11f),
        Look(7, 17f, 0f, false, 14f, 18f, false, 13f, 0f, false, 11f),
        Look(6, 14f, 0f, false, 12f, 16f, false, 11f, 0f, false, 10f),
    )

    /** A look with the other exercises under the next one. `row` is the height of one line in its layout, `extra` the margin under the list and some height for the picture. */
    private class Listed(val look: Look, val layout: Int, val row: Float, val extra: Float) {
        fun lines(height: Int, scale: Float) = ((height - need(look, true, scale) - extra) / row).toInt()
    }

    // Biggest first: 4 by 4, then 4 by 3, then a low 4 by 3 or big letters.
    private val LISTED = listOf(
        Listed(Look(13, 27f, 13f, true, 19f, 36f, true, 21f, 12f, true, 12f), R.layout.widget_row, 25f, 24f),
        Listed(Look(10, 22f, 11f, true, 16f, 26f, true, 18f, 11f, true, 10.5f), R.layout.widget_row_tight, 22f, 8f),
        Listed(Look(9, 21f, 0f, true, 15f, 24f, true, 18f, 11f, true, 10f), R.layout.widget_row_tight, 22f, 8f),
        Listed(Look(8, 20f, 0f, false, 14f, 22f, true, 17f, 10.5f, true, 10f), R.layout.widget_row_tight, 22f, 8f),
    )
    /** Three exercises and "and 4 more". With less room than this the list is not worth it. */
    private const val LINES = 4
    private val SMALL = listOf(
        Look(12, 23f, 12f, true, 18f, 38f, true, 13f, 11f, true, 12f),
        Look(11, 20f, 11f, true, 15f, 28f, true, 12f, 10f, true, 11f),
        Look(10, 18f, 0f, true, 13f, 24f, true, 12f, 10f, true, 10f),
        Look(8, 16f, 0f, false, 13f, 20f, true, 12f, 0f, false, 11f),
        Look(7, 13f, 0f, false, 12f, 16f, true, 11f, 0f, false, 10f),
        Look(6, 12f, 0f, false, 10f, 14f, true, 10f, 0f, false, 0f),
    )

    /** The height a look needs in dp. The fixed numbers are the margins and rings in the layout files. */
    private fun need(look: Look, wide: Boolean, scale: Float): Float {
        fun row(size: Float, margin: Int = 0) = if (size > 0) size * 1.18f * scale + margin else 0f
        val name = (if (look.label) row(12f) else 0f) + row(look.name)
        val next = 8 + if (look.below) name + row(look.target) else maxOf(name, row(look.target))
        val texts = row(look.number) + row(look.words)
        val numbers = if (wide) (if (look.rings) maxOf(38f, texts) else texts) else if (look.rings) 42 + row(look.words) else row(look.number) * 2 + 2
        return look.pad * 2 + row(look.title) + row(look.muscles, 2) + next + 13 + numbers + row(look.foot, 5)
    }

    fun message(context: Context, text: String, width: Int) = RemoteViews(context.packageName, R.layout.widget_message).apply {
        show(R.id.brand, width >= 150)
        setTextViewText(R.id.message, text)
    }

    /** Width and height in dp, as the home screen gives them. 0 when it does not say. */
    fun numbers(context: Context, s: Summary, status: String, width: Int, height: Int): RemoteViews {
        val scale = context.resources.configuration.fontScale
        val wide = width >= WIDE_FROM_DP
        val looks = if (wide) WIDE else SMALL
        // A tall widget lists the other exercises, so everything else gets smaller.
        val others = WidgetText.others(s).size
        val listed = if (wide && others > 0) LISTED.firstOrNull { it.lines(height, scale) >= minOf(others, LINES) } else null
        val look = listed?.look ?: looks.firstOrNull { need(it, wide, scale) <= if (height > 0) height else 110 } ?: looks.last()
        val rows = if (listed != null) WidgetText.rows(s, listed.lines(height, scale)) else emptyList()
        val side = if (wide) 14 else 11
        val room = ((if (width > 0) width else 110) - 2 * side) / scale
        val plate = MUSCLES[s.next?.muscle] ?: MUSCLES[s.muscles.firstOrNull()?.lowercase()] ?: MUSCLES.getValue("back")
        return RemoteViews(context.packageName, if (wide) R.layout.widget_wide else R.layout.widget_small).apply {
            val dp = context.resources.displayMetrics.density
            setViewPadding(R.id.content, (side * dp).toInt(), (look.pad * dp).toInt(), (side * dp).toInt(), (look.pad * dp).toInt())
            setInt(android.R.id.background, "setBackgroundResource", plate.back)
            setInt(R.id.next, "setBackgroundResource", plate.next)
            // The title keeps clear of the refresh button.
            line(R.id.workout, s.workout, fit(s.workout, look.title, 11f, room - 28 / scale))
            muscles(context, s, look.muscles, room)
            next(context, s, look, wide, room - (if (wide) 28 else 20) / scale)
            if (wide) list(context, rows, listed?.layout ?: R.layout.widget_row)
            if (wide) stats(s, look, (room - 12 / scale) / 3 - (if (look.rings) 44 / scale else 0f)) else small(s, look, room)
            val foot = WidgetText.foot(s, status, short = !wide)
            line(R.id.goal, foot, fit(foot, look.foot, 10f, room, PLAIN))
        }
    }

    private fun RemoteViews.next(context: Context, s: Summary, look: Look, wide: Boolean, room: Float) {
        val next = s.next
        val target = next?.target.orEmpty()
        val label = next != null && look.label
        val picture = if (wide && look.below) picture(context, next?.id) else 0
        if (wide) {
            show(R.id.figure, picture != 0)
            if (picture != 0) setImageViewResource(R.id.figure, picture)
        }
        val free = when { picture != 0 -> room - 130 / context.resources.configuration.fontScale; !look.below && next != null -> room - 12 - widthOf(target, look.target, NARROW); else -> room }
        // A long name matters more than the word in front of it.
        val name = if (next != null && !label) "Next: ${next.name}".takeIf { widthOf(it, 11f) <= free } ?: next.name else WidgetText.nextName(s)
        show(R.id.next_label, label)
        // With nothing next, the text can use the room of the target.
        line(R.id.next_name, name, if (next == null) fit(name, (look.name + look.target) / 2, 10f, room) else fit(name, look.name, 11f, free))
        // A long name may use a second line where there is height for it.
        setInt(R.id.next_name, "setMaxLines", if (wide && look.below && look.name > 20) 2 else 1)
        line(R.id.next_target_below, if (look.below) target else "", fit(target, look.target, 12f, free, NARROW))
        line(R.id.next_target, if (look.below) "" else target, look.target)
    }

    /** The drawing of the exercise. 0 when this app does not have it, for example for an exercise that was added later. */
    @SuppressLint("DiscouragedApi") // The site sends the name of the exercise, so it cannot be an R.drawable.
    private fun picture(context: Context, id: String?): Int =
        if (id == null || !id.matches(Regex("[a-z_]{1,40}"))) 0 else context.resources.getIdentifier("fig_$id", "drawable", context.packageName)

    /** Three numbers next to each other, each with its ring */
    private fun RemoteViews.stats(s: Summary, look: Look, room: Float) {
        fun stat(box: Int, number: Int, words: Int, texts: Pair<String, String>, inLine: String) {
            val text = if (look.words > 0) texts.first else inLine
            show(box, look.rings)
            line(number, text, fit(text, look.number, 10f, room, NARROW))
            line(words, texts.second, fit(texts.second, look.words, 8.5f, room, PLAIN))
        }
        stat(R.id.sets_box, R.id.sets, R.id.sets_label, WidgetText.sets(s) to WidgetText.setsLabel(s), WidgetText.setsLine(s))
        stat(R.id.kcal_box, R.id.kcal, R.id.kcal_label, WidgetText.kcal(s), WidgetText.kcalLine(s))
        stat(R.id.protein_box, R.id.protein, R.id.protein_label, WidgetText.protein(s), WidgetText.proteinLine(s))
        rings(s)
    }

    /** Three rings with the number inside, or two lines when it is very low */
    private fun RemoteViews.small(s: Summary, look: Look, room: Float) {
        show(R.id.rings, look.rings)
        line(R.id.sets_line, if (look.rings) "" else WidgetText.setsLine(s), fit(WidgetText.setsLine(s), look.number, 9f, room))
        line(R.id.food_line, if (look.rings) "" else WidgetText.food(s), fit(WidgetText.food(s), look.number, 9f, room))
        if (!look.rings) return
        fun put(number: Int, words: Int, text: String, below: String) { line(number, text, fit(text, 14f, 8f, 27f, NARROW)); line(words, below, fit(below, look.words, 8f, room / 3, PLAIN)) }
        put(R.id.sets_in, R.id.sets_under, if (s.setsPlanned == 0) "0" else "${s.setsDone}/${s.setsPlanned}", "sets")
        put(R.id.kcal_in, R.id.kcal_under, if (s.kcalLeft == null) "?" else WidgetText.kcal(s).first, if (s.kcalLeft == null) "no target" else WidgetText.kcal(s).second)
        put(R.id.protein_in, R.id.protein_under, if (s.proteinLeft == null) "?" else WidgetText.protein(s).first, "protein")
        rings(s)
    }

    private fun RemoteViews.rings(s: Summary) {
        val range = WidgetText.kcalRange(s)
        ring(R.id.sets_ring, WidgetText.setsBar(s) ?: 0)
        ring(R.id.kcal_ring, (WidgetText.kcalBar(s) ?: 0).takeIf { range == Range.IN })
        ring(R.id.kcal_ring_low, (WidgetText.kcalBar(s) ?: 0).takeIf { range == Range.LOW })
        ring(R.id.kcal_ring_over, (WidgetText.kcalBar(s) ?: 0).takeIf { range == Range.OVER })
        ring(R.id.protein_ring, WidgetText.proteinBar(s) ?: 0)
    }

    private fun RemoteViews.ring(id: Int, percent: Int?) {
        show(id, percent != null)
        setProgressBar(id, 100, percent ?: 0, false)
    }

    private fun RemoteViews.list(context: Context, rows: List<Summary.Item>, layout: Int) {
        removeAllViews(R.id.list)
        show(R.id.list, rows.isNotEmpty())
        for (item in rows) addView(R.id.list, RemoteViews(context.packageName, layout).apply {
            val dot = MUSCLES[item.muscle]?.dot
            setViewVisibility(R.id.row_dot, if (dot == null) View.INVISIBLE else View.VISIBLE)
            if (dot != null) setImageViewResource(R.id.row_dot, dot)
            setTextViewText(R.id.row_name, item.name)
            setTextViewText(R.id.row_target, if (item.done && item.target.isNotEmpty()) context.getString(R.string.done_mark) else item.target)
            setFloat(R.id.row_name, "setAlpha", if (item.done || item.target.isEmpty()) 0.6f else 1f)
        })
    }

    /** Every muscle with its plate. When they do not all fit, the names as plain text. */
    private fun RemoteViews.muscles(context: Context, s: Summary, size: Float, room: Float) {
        removeAllViews(R.id.muscles)
        show(R.id.muscles, size > 0 && s.muscles.isNotEmpty())
        if (size == 0f || s.muscles.isEmpty()) return
        // A chip is its name, a plate, the gap after the plate and the gap after the name.
        if (s.muscles.map { widthOf(it, size, PLAIN) + 24 }.sum() - 10 <= room) for (name in s.muscles) addView(R.id.muscles, chip(context, name, MUSCLES[name.lowercase()]?.dot ?: 0, size))
        else WidgetText.muscles(s).let { addView(R.id.muscles, chip(context, it, 0, fit(it, size, 9f, room, PLAIN))) }
    }

    private fun chip(context: Context, text: String, plate: Int, size: Float) = RemoteViews(context.packageName, R.layout.widget_chip).apply {
        line(R.id.chip, text, size)
        setTextViewCompoundDrawablesRelative(R.id.chip, plate, 0, 0, 0)
    }

    private class Plate(val dot: Int, val next: Int, val back: Int)

    /** The muscle ids from src/data/exercises.ts. In the summary their names start with a capital. */
    private val MUSCLES = mapOf(
        "chest" to Plate(R.drawable.plate_chest, R.drawable.next_chest, R.drawable.widget_chest), "back" to Plate(R.drawable.plate_back, R.drawable.next_back, R.drawable.widget_back),
        "shoulders" to Plate(R.drawable.plate_shoulders, R.drawable.next_shoulders, R.drawable.widget_shoulders), "biceps" to Plate(R.drawable.plate_biceps, R.drawable.next_biceps, R.drawable.widget_biceps),
        "triceps" to Plate(R.drawable.plate_triceps, R.drawable.next_triceps, R.drawable.widget_triceps), "forearms" to Plate(R.drawable.plate_forearms, R.drawable.next_forearms, R.drawable.widget_forearms),
        "abs" to Plate(R.drawable.plate_abs, R.drawable.next_abs, R.drawable.widget_abs), "legs" to Plate(R.drawable.plate_legs, R.drawable.next_legs, R.drawable.widget_legs),
    )

    private fun RemoteViews.show(id: Int, on: Boolean) = setViewVisibility(id, if (on) View.VISIBLE else View.GONE)

    /** An empty text or size 0 leaves the line out. */
    private fun RemoteViews.line(id: Int, text: String, size: Float) {
        show(id, text.isNotEmpty() && size > 0)
        setTextViewText(id, text)
        if (size > 0) setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, size)
    }

    private val PLAIN = Typeface.create("sans-serif", Typeface.NORMAL)
    private val BOLD = Typeface.create("sans-serif", Typeface.BOLD)
    private val NARROW = Typeface.create("sans-serif-condensed", Typeface.BOLD)

    /** Width in dp at normal letter size. A little extra, because the phone can use another font. */
    private fun widthOf(text: String, size: Float, font: Typeface = BOLD) = TextPaint().apply { textSize = size * 10; typeface = font }.measureText(text) / 10 * 1.04f

    /** The biggest size that fits on one line, but never below the smallest. */
    private fun fit(text: String, size: Float, smallest: Float, room: Float, font: Typeface = BOLD): Float {
        if (size == 0f) return 0f
        val width = widthOf(text, size, font)
        return if (width <= room) size else (size * room / width).coerceAtLeast(minOf(smallest, size))
    }
}
