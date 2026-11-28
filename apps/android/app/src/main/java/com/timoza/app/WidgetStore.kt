package com.timoza.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object WidgetStore {
    private fun prefs(context: Context) = context.getSharedPreferences("timoza_widget_v1", Context.MODE_PRIVATE)
    @Synchronized fun activate(context: Context, owner: String): Boolean {
        val p = prefs(context)
        if (p.getString("owner", "") == owner) return false
        p.edit().clear().putString("owner", owner).commit()
        return true
    }
    @Synchronized fun publish(context: Context, owner: String, tasks: JSONArray): Boolean {
        val p = prefs(context)
        if (p.getString("owner", "") != owner || owner.isBlank()) return false
        return p.edit().putString("tasks", tasks.toString()).commit()
    }
    fun owner(context: Context): String = prefs(context).getString("owner", "") ?: ""
    @Synchronized fun tasks(context: Context): JSONArray = try { JSONArray(prefs(context).getString("tasks", "[]")) } catch (_: Exception) { JSONArray() }
    @Synchronized fun selected(context: Context, widgetId: Int): JSONObject? {
        val taskId = prefs(context).getString("widget_$widgetId", "")
        val rows = tasks(context)
        for (i in 0 until rows.length()) if (rows.getJSONObject(i).optString("id") == taskId) return rows.getJSONObject(i)
        return null
    }
    @Synchronized fun select(context: Context, widgetId: Int, taskId: String, expectedOwner: String = owner(context)): Boolean {
        if (owner(context) != expectedOwner || expectedOwner.isEmpty()) return false
        val rows = tasks(context)
        if ((0 until rows.length()).none { rows.getJSONObject(it).optString("id") == taskId }) return false
        return prefs(context).edit().putString("widget_$widgetId", taskId).commit()
    }
    fun remove(context: Context, widgetId: Int) { prefs(context).edit().remove("widget_$widgetId").commit() }
}
