package com.timoza.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews

class TaskWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { refresh(context) }
    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action in setOf(REFRESH, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_MY_PACKAGE_REPLACED)) refresh(context)
    }
    override fun onDeleted(context: Context, ids: IntArray) { ids.forEach { WidgetStore.remove(context, it) } }
    override fun onDisabled(context: Context) { (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(refreshIntent(context)) }
    companion object {
        private const val REFRESH = "com.timoza.app.REFRESH_WIDGETS"
        private fun refreshIntent(context: Context) = PendingIntent.getBroadcast(context, 0, Intent(context, TaskWidgetProvider::class.java).setAction(REFRESH), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, TaskWidgetProvider::class.java))
            val now = System.currentTimeMillis()
            var next = now + 60000
            ids.forEach { id ->
                val row = WidgetStore.selected(context, id)
                val views = RemoteViews(context.packageName, R.layout.task_widget)
                views.setTextViewText(R.id.widget_title, row?.optString("title") ?: "Choose a TIMOZA task")
                val deadline = row?.optLong("deadline") ?: 0L
                val future = row != null && deadline > now
                views.setViewVisibility(R.id.widget_clock, if (future) View.VISIBLE else View.GONE)
                views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() + deadline - now, null, future)
                views.setChronometerCountDown(R.id.widget_clock, true)
                views.setTextViewText(R.id.widget_status, if (row == null) "Open TIMOZA to refresh your account" else WidgetCountdown.label(deadline, now))
                if (future) next = minOf(next, deadline + 500)
                val launch = PendingIntent.getActivity(context, id, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                val configure = PendingIntent.getActivity(context, id, Intent(context, WidgetConfigureActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                views.setOnClickPendingIntent(R.id.widget_root, launch)
                views.setOnClickPendingIntent(R.id.widget_choose, configure)
                manager.updateAppWidget(id, views)
            }
            if (ids.isNotEmpty()) (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + maxOf(1000, next - now), refreshIntent(context))
        }
    }
}
