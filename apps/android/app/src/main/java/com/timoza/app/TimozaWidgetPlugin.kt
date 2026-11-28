package com.timoza.app

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.JSObject
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.ActivityCallback
import androidx.activity.result.ActivityResult
import android.app.Activity
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

@CapacitorPlugin(name = "TimozaWidget")
class TimozaWidgetPlugin : Plugin() {
    @PluginMethod fun saveText(call: PluginCall) {
        val name = call.getString("name") ?: ""
        val text = call.getString("text") ?: ""
        val mime = call.getString("mime") ?: ""
        if (!name.matches(Regex("[A-Za-z0-9._-]{1,120}")) || text.length > 25 * 1024 * 1024 || mime !in setOf("application/json", "text/csv", "text/plain")) { call.reject("Invalid export"); return }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name)
        startActivityForResult(call, intent, "saveResult")
    }
    @ActivityCallback private fun saveResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK) { call.resolve(); return }
        try {
            val uri = result.data?.data ?: throw IllegalArgumentException()
            val output = context.contentResolver.openOutputStream(uri) ?: throw IllegalArgumentException()
            output.bufferedWriter(Charsets.UTF_8).use { it.write(call.getString("text") ?: "") }
            call.resolve()
        } catch (_: Exception) { call.reject("The export could not be saved") }
    }
    @PluginMethod fun activateAccount(call: PluginCall) {
        try {
            val owner = call.getString("userId") ?: ""
            if (owner.isNotEmpty()) require(UUID.fromString(owner).toString().equals(owner, ignoreCase = true))
            val changed = WidgetStore.activate(context, owner)
            TaskWidgetProvider.refresh(context)
            val result = JSObject(); result.put("changed", changed); call.resolve(result)
        } catch (_: Exception) { call.reject("Invalid widget account") }
    }
    @PluginMethod fun publish(call: PluginCall) {
        try {
            val owner = call.getString("userId") ?: throw IllegalArgumentException()
            require(UUID.fromString(owner).toString().equals(owner, ignoreCase = true))
            val tasks = call.getArray("tasks") ?: throw IllegalArgumentException()
            require(tasks.length() <= 2000)
            val clean = JSONArray()
            val ids = mutableSetOf<String>()
            for (i in 0 until tasks.length()) {
                val row = tasks.getJSONObject(i)
                val id = row.getString("id"); require(UUID.fromString(id).toString().equals(id, ignoreCase = true) && ids.add(id))
                val title = row.getString("title"); require(title.isNotBlank() && title.length <= 240)
                val deadline = row.getLong("deadline"); require(deadline in -8640000000000000L..8640000000000000L)
                clean.put(JSONObject().put("id", id).put("title", title).put("deadline", deadline))
            }
            if (!WidgetStore.publish(context, owner, clean)) { call.reject("Widget account changed"); return }
            TaskWidgetProvider.refresh(context)
            call.resolve()
        } catch (_: Exception) { call.reject("Invalid widget snapshot") }
    }
}
