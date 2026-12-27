package com.mrayyan6.gymnivore

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.RemoteViews
import java.time.ZoneId

class GymWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = refresh(context)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(context, manager, id)

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == REFRESH) refresh(context) else super.onReceive(context, intent)
    }

    /** Shows the last answer first, then asks for a new one as a job. */
    private fun refresh(context: Context) {
        val app = context.applicationContext
        if (widgetIds(app).isEmpty()) return
        val ready = Store(app).hasToken
        drawAll(app, busy = ready)
        if (ready) FetchJob.schedule(app)
    }

    companion object {
        private const val REFRESH = "com.mrayyan6.gymnivore.REFRESH"

        fun refreshIntent(context: Context): Intent = Intent(context, GymWidget::class.java).setAction(REFRESH)

        private fun widgetIds(context: Context): IntArray = AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, GymWidget::class.java))

        fun drawAll(context: Context, busy: Boolean = false) {
            val manager = AppWidgetManager.getInstance(context)
            for (id in widgetIds(context)) draw(context, manager, id, busy)
        }

        private fun draw(context: Context, manager: AppWidgetManager, id: Int, busy: Boolean = false) {
            val store = Store(context)
            val summary = store.answer?.let(Summary::parse)
            // Upright, a widget is as wide as the smallest width and as high as the largest height.
            val size = manager.getAppWidgetOptions(id)
            val width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            val height = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
            val views = when {
                !store.hasToken -> WidgetViews.message(context, context.getString(R.string.add_token), width)
                summary == null -> WidgetViews.message(context, if (busy) context.getString(R.string.loading) else WidgetText.empty(store.outcome, store.why), width)
                else -> {
                    // The time stays while refreshing, because without internet that can take hours.
                    val time = WidgetText.status(if (busy) Outcome.OK else store.outcome, store.fetchedAt, System.currentTimeMillis(), ZoneId.systemDefault())
                    val status = if (busy) "$time. ${context.getString(R.string.refreshing)}" else time
                    WidgetViews.numbers(context, summary, status, width, height)
                }
            }
            views.setOnClickPendingIntent(android.R.id.background, if (store.hasToken) openApp(context) else openSetup(context, id))
            views.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(context, 0, refreshIntent(context), FLAGS))
            manager.updateAppWidget(id, views)
        }

        private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

        /** The same intent as the app icon, so an open app comes back instead of starting again. */
        private fun openApp(context: Context): PendingIntent {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClass(context, OpenActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
            return PendingIntent.getActivity(context, 0, intent, FLAGS)
        }

        private fun openSetup(context: Context, id: Int): PendingIntent {
            val intent = Intent(context, SetupActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return PendingIntent.getActivity(context, id, intent, FLAGS)
        }
    }
}
