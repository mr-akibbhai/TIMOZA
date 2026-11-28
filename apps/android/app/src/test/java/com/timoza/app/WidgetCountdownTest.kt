package com.timoza.app
import org.junit.Assert.*
import org.junit.Test
class WidgetCountdownTest {
    @Test fun futureCountdownUsesWallTime() { assertEquals("Remaining · 1d 2h 3m", WidgetCountdown.label(93780000, 0)) }
    @Test fun expiredIsOverdue() { assertEquals("Overdue · 0d 1h 0m", WidgetCountdown.label(0, 3600000)) }
    @Test fun clockJumpRecalculates() { assertTrue(WidgetCountdown.label(10000, 5000).startsWith("Remaining")); assertTrue(WidgetCountdown.label(10000, 15000).startsWith("Overdue")) }
}
