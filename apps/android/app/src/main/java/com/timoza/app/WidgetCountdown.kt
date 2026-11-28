package com.timoza.app

object WidgetCountdown {
    fun label(deadline: Long, now: Long): String {
        val seconds = kotlin.math.abs(deadline - now) / 1000
        val days = seconds / 86400
        val hours = seconds % 86400 / 3600
        val minutes = seconds % 3600 / 60
        return (if (deadline <= now) "Overdue · " else "Remaining · ") + "${days}d ${hours}h ${minutes}m"
    }
}
