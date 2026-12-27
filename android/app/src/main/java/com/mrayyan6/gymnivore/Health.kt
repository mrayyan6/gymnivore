package com.mrayyan6.gymnivore

import android.content.Context
import android.content.pm.PackageManager
import android.health.connect.HealthConnectManager
import android.health.connect.HealthPermissions
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.TimeRangeFilter
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord
import android.health.connect.datatypes.DataOrigin
import android.health.connect.datatypes.DistanceRecord
import android.health.connect.datatypes.ExerciseSessionRecord
import android.health.connect.datatypes.ExerciseSessionType
import android.health.connect.datatypes.Record
import android.health.connect.datatypes.StepsRecord
import android.health.connect.datatypes.TotalCaloriesBurnedRecord
import android.os.Build
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

/** What one workout or one day of steps looks like for the site. `key` stays the same, so sending it again changes one row. */
data class Move(val key: String, val date: LocalDate, val kind: String, val minutes: Double?, val km: Double?, val steps: Long?, val kcal: Double?) {
    fun json(): JSONObject = JSONObject().put("key", key).put("local_date", date.toString()).put("kind", kind)
        .put("minutes", minutes?.let { round(it, 10) } ?: JSONObject.NULL).put("km", km?.let { round(it, 100) } ?: JSONObject.NULL).put("steps", steps ?: JSONObject.NULL).put("kcal", kcal?.let { round(it, 10) } ?: JSONObject.NULL)

    companion object {
        private fun round(n: Double, parts: Int) = Math.round(n * parts) / parts.toDouble()
        fun body(list: List<Move>): String = JSONArray(list.map(Move::json)).toString()
    }
}

/** A distance or an amount of energy between two moments, in milliseconds */
data class Part(val start: Long, val end: Long, val amount: Double) {
    companion object {
        /** Adds up what lies between `from` and `to`. An app can share the same minutes twice, so time that was counted already does not count again. */
        fun total(parts: List<Part>, from: Long, to: Long): Double {
            var counted = from
            var sum = 0.0
            for (p in parts.sortedWith(compareBy<Part> { it.start }.thenByDescending { it.end })) {
                val end = maxOf(p.end, p.start + 1)
                val fresh = minOf(end, to) - maxOf(p.start, counted)
                if (fresh <= 0) continue
                sum += p.amount * fresh / (end - p.start)
                counted = minOf(end, to)
            }
            return sum
        }

        /** The total of each source on its own */
        fun each(parts: Map<String, List<Part>>, from: Long, to: Long): Map<String, Long> = parts.mapValues { (_, list) -> Math.round(total(list, from, to)) }.filterValues { it > 0 }
    }
}

/** What Health Connect has at all, to explain why nothing was found. `leftOut` are workouts of the last days that do not count, like gym training. */
data class Shared(val maySteps: Boolean, val mayWorkouts: Boolean, val lastSteps: LocalDate?, val lastWorkout: LocalDate?, val leftOut: Int)

/** Reads steps and workouts that Samsung Health and other apps share through Health Connect, which is part of Android 14 and newer. Reads only. */
object Health {
    /** Today and the days before it, because a watch can hand its numbers over late. */
    private const val DAYS = 4L
    /** Health Connect gives an app at most the 30 days before it was allowed. */
    private const val LOOK_BACK = 29L
    /** Shorter walks are mostly found by the phone itself, and are in the steps already. */
    private const val SHORTEST = 10
    private const val SHORTEST_RUN = 5
    private const val DAY_MINUTES = 1440
    private const val PAGE = 5000

    val possible: Boolean get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    @get:RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    val permissions: Array<String> get() = arrayOf(
        HealthPermissions.READ_STEPS, HealthPermissions.READ_EXERCISE, HealthPermissions.READ_DISTANCE, HealthPermissions.READ_ACTIVE_CALORIES_BURNED, HealthPermissions.READ_TOTAL_CALORIES_BURNED, BACKGROUND,
    )

    fun allowed(context: Context): Boolean = possible && listOf(HealthPermissions.READ_STEPS, HealthPermissions.READ_EXERCISE).any { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    /** May it read while the app is closed? Without this everything looks connected, but only opening the app sends steps. */
    fun quietly(context: Context): Boolean = context.checkSelfPermission(BACKGROUND) == PackageManager.PERMISSION_GRANTED
    /** Older versions of Health Connect do not know this permission, and never let a closed app read. */
    fun canAskQuietly(context: Context): Boolean = try { context.packageManager.getPermissionInfo(BACKGROUND, 0); true } catch (_: PackageManager.NameNotFoundException) { false }

    /** null when nothing could be read. Never call it on the main thread. */
    fun read(context: Context, zone: ZoneId = ZoneId.systemDefault()): List<Move>? {
        if (!possible || !allowed(context)) return null
        val manager = context.getSystemService(HealthConnectManager::class.java) ?: return null
        val today = LocalDate.now(zone)
        return try {
            (0 until DAYS).mapNotNull { steps(context, manager, today.minusDays(it), zone) } + workouts(context, manager, today.minusDays(DAYS - 1).atStartOfDay(zone).toInstant(), zone)
        } catch (_: Exception) {
            null
        }
    }

    /** Looks further back and at everything, only for the message on the screen. null when Health Connect does not answer. */
    fun shared(context: Context, zone: ZoneId = ZoneId.systemDefault()): Shared? {
        if (!possible) return null
        val manager = context.getSystemService(HealthConnectManager::class.java) ?: return null
        val may = { permission: String -> context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED }
        val today = LocalDate.now(zone)
        val range = TimeInstantRangeFilter.Builder().setStartTime(today.minusDays(LOOK_BACK).atStartOfDay(zone).toInstant()).setEndTime(Instant.now()).build()
        return try {
            val steps = if (may(HealthPermissions.READ_STEPS)) newest(context, manager, StepsRecord::class.java, range, 1).firstOrNull() else null
            val workouts = if (may(HealthPermissions.READ_EXERCISE)) newest(context, manager, ExerciseSessionRecord::class.java, range, 100) else emptyList()
            val days = workouts.map { it.startTime.atZone(zone).toLocalDate() }
            Shared(may(HealthPermissions.READ_STEPS), may(HealthPermissions.READ_EXERCISE), steps?.startTime?.atZone(zone)?.toLocalDate(), days.firstOrNull(), days.count { it > today.minusDays(DAYS) })
        } catch (_: Exception) {
            null
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T : Record> newest(context: Context, manager: HealthConnectManager, type: Class<T>, range: TimeRangeFilter, count: Int): List<T> {
        val ask = ReadRecordsRequestUsingFilters.Builder(type).setTimeRangeFilter(range).setAscending(false).setPageSize(count).build()
        return wait<ReadRecordsResponse<T>> { manager.readRecords(ask, context.mainExecutor, it) }.records
    }

    /** The source with the most steps counts. The phone and Samsung Health both count the same walk, and Android's own total can mix them, so they are never added up. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun steps(context: Context, manager: HealthConnectManager, day: LocalDate, zone: ZoneId): Move? =
        sources(context, manager, day, zone).values.maxOrNull()?.takeIf { it > 0 }?.let { Move("steps:$day", day, "steps", null, null, it, null) }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun sources(context: Context, manager: HealthConnectManager, day: LocalDate, zone: ZoneId): Map<String, Long> {
        if (context.checkSelfPermission(HealthPermissions.READ_STEPS) != PackageManager.PERMISSION_GRANTED) return emptyMap()
        val from = day.atStartOfDay(zone).toInstant()
        val to = day.plusDays(1).atStartOfDay(zone).toInstant()
        val range = TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build()
        val parts = records(context, manager, StepsRecord::class.java, range).groupBy({ it.metadata.dataOrigin.packageName.orEmpty() }, { Part(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), it.count.toDouble()) })
        return Part.each(parts, from.toEpochMilli(), to.toEpochMilli())
    }

    /** The steps of one day for each app that shared them, for the message on the screen. */
    fun sources(context: Context, day: LocalDate, zone: ZoneId = ZoneId.systemDefault()): Map<String, Long> {
        if (!possible) return emptyMap()
        val manager = context.getSystemService(HealthConnectManager::class.java) ?: return emptyMap()
        return try { sources(context, manager, day, zone) } catch (_: Exception) { emptyMap() }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun workouts(context: Context, manager: HealthConnectManager, from: Instant, zone: ZoneId): List<Move> {
        if (context.checkSelfPermission(HealthPermissions.READ_EXERCISE) != PackageManager.PERMISSION_GRANTED) return emptyList()
        val range = TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(Instant.now()).build()
        return once(records(context, manager, ExerciseSessionRecord::class.java, range)).mapNotNull { session ->
            val kind = kind(session.exerciseType) ?: return@mapNotNull null
            val minutes = java.time.Duration.between(session.startTime, session.endTime).seconds / 60.0
            // A workout that nobody stopped would be refused by the server, and all steps with it.
            if (minutes < (if (kind == "run") SHORTEST_RUN else SHORTEST) || minutes > DAY_MINUTES) return@mapNotNull null
            Move("workout:${session.metadata.id}", session.startTime.atZone(zone).toLocalDate(), kind, minutes, distance(context, manager, session), null, energy(context, manager, session))
        }.take(30)
    }

    /** A match that a watch and a phone both recorded counts once: the longer record stays. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun once(sessions: List<ExerciseSessionRecord>): List<ExerciseSessionRecord> {
        val kept = mutableListOf<ExerciseSessionRecord>()
        for (s in sessions.sortedByDescending { it.endTime.epochSecond - it.startTime.epochSecond }) if (kept.none { s.startTime < it.endTime && it.startTime < s.endTime }) kept += s
        return kept
    }

    /** The records of one kind, from every app or only from the one that counted the workout */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T : Record> records(context: Context, manager: HealthConnectManager, type: Class<T>, range: TimeRangeFilter, from: DataOrigin? = null): List<T> {
        val ask = ReadRecordsRequestUsingFilters.Builder(type).setTimeRangeFilter(range).setPageSize(PAGE).apply { if (from != null) addDataOrigins(from) }.build()
        return wait<ReadRecordsResponse<T>> { manager.readRecords(ask, context.mainExecutor, it) }.records
    }

    /** The total of one kind during a workout, only from the app that counted the workout */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T : Record> during(context: Context, manager: HealthConnectManager, type: Class<T>, session: ExerciseSessionRecord, part: (T) -> Part): Double {
        val range = TimeInstantRangeFilter.Builder().setStartTime(session.startTime).setEndTime(session.endTime).build()
        return Part.total(records(context, manager, type, range, session.metadata.dataOrigin).map(part), session.startTime.toEpochMilli(), session.endTime.toEpochMilli())
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun distance(context: Context, manager: HealthConnectManager, session: ExerciseSessionRecord): Double? {
        if (context.checkSelfPermission(HealthPermissions.READ_DISTANCE) != PackageManager.PERMISSION_GRANTED) return null
        return during(context, manager, DistanceRecord::class.java, session) { Part(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), it.distance.inMeters) }.div(1000).takeIf { it > 0 }
    }

    /** The active calories, or the calories of the workout when only those are shared. Health Connect counts in small calories. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun energy(context: Context, manager: HealthConnectManager, session: ExerciseSessionRecord): Double? {
        val may = { permission: String -> context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED }
        val active = if (may(HealthPermissions.READ_ACTIVE_CALORIES_BURNED)) during(context, manager, ActiveCaloriesBurnedRecord::class.java, session) { Part(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), it.energy.inCalories) } else 0.0
        val small = if (active > 0) active else if (may(HealthPermissions.READ_TOTAL_CALORIES_BURNED)) during(context, manager, TotalCaloriesBurnedRecord::class.java, session) { Part(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), it.energy.inCalories) } else 0.0
        return (small / 1000).takeIf { it > 0 }
    }

    /** null for gym work, which the normal calorie target already has, and for calm things like yoga. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    fun kind(type: Int): String? = when (type) {
        ExerciseSessionType.EXERCISE_SESSION_TYPE_SOCCER -> "football"
        ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING, ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING_TREADMILL -> "run"
        ExerciseSessionType.EXERCISE_SESSION_TYPE_WALKING, ExerciseSessionType.EXERCISE_SESSION_TYPE_HIKING -> "walk"
        ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING, ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING_STATIONARY -> "cycle"
        ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_POOL, ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_OPEN_WATER -> "swim"
        ExerciseSessionType.EXERCISE_SESSION_TYPE_WEIGHTLIFTING, ExerciseSessionType.EXERCISE_SESSION_TYPE_STRENGTH_TRAINING, ExerciseSessionType.EXERCISE_SESSION_TYPE_CALISTHENICS,
        ExerciseSessionType.EXERCISE_SESSION_TYPE_YOGA, ExerciseSessionType.EXERCISE_SESSION_TYPE_PILATES, ExerciseSessionType.EXERCISE_SESSION_TYPE_STRETCHING, ExerciseSessionType.EXERCISE_SESSION_TYPE_GUIDED_BREATHING -> null
        else -> "other"
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T> wait(ask: (OutcomeReceiver<T, android.health.connect.HealthConnectException>) -> Unit): T {
        val done = CompletableFuture<T>()
        ask(object : OutcomeReceiver<T, android.health.connect.HealthConnectException> {
            override fun onResult(result: T) { done.complete(result) }
            override fun onError(error: android.health.connect.HealthConnectException) { done.completeExceptionally(error) }
        })
        return done.get(15, TimeUnit.SECONDS)
    }
}

/** Reads and sends, and remembers how it went for the screen. */
object HealthSync {
    private const val PAUSE = 60 * 60_000L
    private fun prefs(context: Context) = context.getSharedPreferences("health", Context.MODE_PRIVATE)

    /** REFUSED means that the token is missing or was cancelled, so trying again does not help. */
    enum class Result { SENT, NOTHING, NOT_READ, NOT_SENT, REFUSED }
    /** How it went without the app being opened: the last time it worked, and the last time it was tried. 0 is never. */
    data class Alone(val sentAt: Long, val triedAt: Long, val result: Result)

    fun alone(context: Context): Alone = prefs(context).run { Alone(getLong("by_itself_at", 0), getLong("tried_at", 0), Result.entries.getOrElse(getInt("tried", 0)) { Result.SENT }) }

    /** `force` when the user opened the app. Otherwise it waits until `pause` is over since the last time. Never call it on the main thread. */
    @Synchronized fun run(context: Context, force: Boolean = false, pause: Long = PAUSE): Result {
        val now = System.currentTimeMillis()
        // Not in the range also when the clock was set back.
        if (!Health.allowed(context) || (!force && now - prefs(context).getLong("sent_at", 0) in 0 until pause)) return Result.NOTHING
        val result = send(context)
        val edit = prefs(context).edit()
        if (result == Result.SENT) edit.putLong("sent_at", now)
        // Without that permission it can only have worked because the app was still on the screen.
        if (!force && Health.quietly(context)) { edit.putLong("tried_at", now).putInt("tried", result.ordinal); if (result == Result.SENT) edit.putLong("by_itself_at", now) }
        edit.apply()
        return result
    }

    private fun send(context: Context): Result {
        val token = Store(context).token() ?: return if (Store(context).hasToken) Result.NOT_SENT else Result.REFUSED
        val found = Health.read(context) ?: return Result.NOT_READ
        if (found.isEmpty()) return Result.NOTHING
        return Server.send(context.getString(R.string.site), token, Move.body(found))
    }
}
