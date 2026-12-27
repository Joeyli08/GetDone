package com.getdone.app

import android.content.Context
import android.content.Intent
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/** Keeps the home screen's long-press quick add shortcut in sync with the app's current icon.
 * Some launchers keep showing the static shortcut's cached icon after an update; publishing the same
 * shortcut dynamically with the current icon makes them redraw it (docs/android.md#快速添加小窗). */
object Shortcuts {
    private const val ICON_VERSION = "blue-frame-teal-plus"

    fun refresh(context: Context) {
        val prefs = context.getSharedPreferences("getdone.shortcuts", Context.MODE_PRIVATE)
        if (prefs.getString("icon", null) == ICON_VERSION) return
        val shortcut = ShortcutInfoCompat.Builder(context, "quick_add")
            .setShortLabel(context.getString(R.string.quick_add))
            .setIcon(IconCompat.createWithResource(context, R.drawable.ic_shortcut_add_quick))
            .setIntent(Intent(Intent.ACTION_VIEW).setClass(context, QuickAddActivity::class.java).setPackage(context.packageName))
            .build()
        try {
            ShortcutManagerCompat.setDynamicShortcuts(context, listOf(shortcut))
            prefs.edit().putString("icon", ICON_VERSION).apply()
        } catch (e: Exception) {
            // A launcher that refuses dynamic shortcuts still has the static one.
        }
    }
}
