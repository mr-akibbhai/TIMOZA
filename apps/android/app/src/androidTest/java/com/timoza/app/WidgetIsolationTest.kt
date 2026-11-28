package com.timoza.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class WidgetIsolationTest {
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val first = "71663ba0-b201-469f-8be1-8addb30bc32e"
    private val second = "9bab1919-28c0-4c81-8fe9-d148922b9abb"
    private fun row() = JSONArray().put(JSONObject().put("id", "33a127e8-69c6-4f65-907f-1c0cdf13f862").put("title", "Fixture task").put("deadline", 1900000000000L))
    @Test fun accountSwitchClearsSelectionsAndRejectsStalePublish() {
        assertEquals("com.timoza.app", context.packageName)
        WidgetStore.activate(context, ""); WidgetStore.activate(context, first)
        assertTrue(WidgetStore.publish(context, first, row()))
        WidgetStore.select(context, 1, "33a127e8-69c6-4f65-907f-1c0cdf13f862")
        assertNotNull(WidgetStore.selected(context, 1))
        WidgetStore.activate(context, second)
        assertNull(WidgetStore.selected(context, 1))
        assertFalse(WidgetStore.select(context, 1, "33a127e8-69c6-4f65-907f-1c0cdf13f862", first))
        assertFalse(WidgetStore.publish(context, first, row()))
        assertEquals(0, WidgetStore.tasks(context).length())
    }
    @Test fun missingOrCompletedTaskLeavesNoStaleTitle() {
        WidgetStore.activate(context, ""); WidgetStore.activate(context, first)
        WidgetStore.publish(context, first, row()); WidgetStore.select(context, 2, "33a127e8-69c6-4f65-907f-1c0cdf13f862")
        WidgetStore.publish(context, first, JSONArray())
        assertNull(WidgetStore.selected(context, 2))
    }
    @Test fun logoutClearsProjection() {
        WidgetStore.activate(context, first); WidgetStore.publish(context, first, row())
        WidgetStore.activate(context, "")
        assertEquals(0, WidgetStore.tasks(context).length())
    }
    @Test fun restoringTheSameAccountPreservesSelection() {
        WidgetStore.activate(context, ""); WidgetStore.activate(context, first)
        WidgetStore.publish(context, first, row()); WidgetStore.select(context, 3, "33a127e8-69c6-4f65-907f-1c0cdf13f862")
        WidgetStore.activate(context, first)
        assertNotNull(WidgetStore.selected(context, 3))
    }
}
