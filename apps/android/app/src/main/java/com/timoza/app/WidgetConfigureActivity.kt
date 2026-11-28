package com.timoza.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView

class WidgetConfigureActivity : Activity() {
    private var account = ""
    override fun onResume() { super.onResume(); if (account != WidgetStore.owner(this)) finish() }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        setResult(RESULT_CANCELED)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        if (AppWidgetManager.getInstance(this).getAppWidgetInfo(id)?.provider != ComponentName(this, TaskWidgetProvider::class.java)) { finish(); return }
        val rows = WidgetStore.tasks(this)
        account = WidgetStore.owner(this)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 36, 24, 24) }
        layout.addView(TextView(this).apply { text = if (rows.length() == 0) "Open TIMOZA and create or sync an active task, then configure the widget again." else "Choose the task for this TIMOZA widget"; textSize = 18f })
        val list = ListView(this)
        list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, (0 until rows.length()).map { rows.getJSONObject(it).getString("title") })
        list.setOnItemClickListener { _, _, position, _ ->
            if (!WidgetStore.select(this, id, rows.getJSONObject(position).getString("id"), account)) { finish(); return@setOnItemClickListener }
            TaskWidgetProvider.refresh(this)
            setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)); finish()
        }
        layout.addView(list); setContentView(layout)
    }
}
