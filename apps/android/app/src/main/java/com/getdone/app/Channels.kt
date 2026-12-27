package com.getdone.app

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.provider.Settings
import java.io.File

/** The app's notification channels, which users can tune in the system settings. */
object Channels {
    /** Reminders: a banner at the top of the screen (docs/android/reminders.md#通知). */
    const val DUE = "due-2"

    /** Reminders shown on the reminder card as well: a sound, no banner (docs/android/reminders.md#弹窗提醒). */
    const val DUE_QUIET = "due-quiet-2"

    /** The daily digest: a banner, as reminders (docs/android/reminders.md#提醒). */
    const val DIGEST = "digest-2"

    /** Changes made natively that the server turned down later (docs/android.md#原生发出的改动). */
    const val REFUSED = "refused"

    /** The community plugins' notifications: a banner, as reminders (docs/design/plugins/runtime.md). */
    const val PLUGINS = "plugins-2"

    /** Those shown on the reminder card as well: a sound, no banner, as reminders (docs/android/reminders.md#弹窗提醒). */
    const val PLUGINS_QUIET = "plugins-quiet-2"

    /** The channels that sounded before they moved to the ringtone stream: a channel's sound can't be
     * changed once made, so the ones that sound took new ids and these go (docs/android/reminders.md#通知). */
    private val MOVED = listOf("due", "due-quiet", "digest", "plugins", "plugins-quiet")

    /** Reminders and plugins' notifications sound on the ringtone stream: the channel default follows the
     * media volume on some phones (HyperOS among them), which silences reminders whenever the media is
     * muted. The sound stays the system's default notification sound. */
    private val SOUND = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()

    /** Made at every start, and as the language changes: the names follow the app, the user's settings stay. */
    fun create(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        val speaking = Language.speaking(context)
        fun sounding(id: String, name: String, importance: Int) =
            NotificationChannel(id, name, importance).apply {
                setSound(Settings.System.DEFAULT_NOTIFICATION_URI, SOUND)
            }
        manager.createNotificationChannels(
            listOf(
                sounding(DUE, speaking.getString(R.string.channel_reminders), NotificationManager.IMPORTANCE_HIGH),
                sounding(DUE_QUIET, speaking.getString(R.string.channel_reminders_card), NotificationManager.IMPORTANCE_DEFAULT),
                sounding(DIGEST, speaking.getString(R.string.channel_digest), NotificationManager.IMPORTANCE_HIGH),
                NotificationChannel(REFUSED, speaking.getString(R.string.channel_refused), NotificationManager.IMPORTANCE_DEFAULT),
                sounding(PLUGINS, speaking.getString(R.string.channel_plugins), NotificationManager.IMPORTANCE_HIGH),
                sounding(PLUGINS_QUIET, speaking.getString(R.string.channel_plugins_card), NotificationManager.IMPORTANCE_DEFAULT),
            ),
        )
        MOVED.forEach(manager::deleteNotificationChannel)
        dropPlugin(context, manager)
    }

    /** What `@capacitor/local-notifications` left, which reminders went through before: its alarms,
     * the reminders it kept, the ones it showed and its channel. Once, after the upgrade. */
    private fun dropPlugin(context: Context, manager: NotificationManager) {
        if (!File(context.applicationInfo.dataDir, "shared_prefs/$PLUGIN_STORE.xml").exists()) return
        val alarms = context.getSystemService(AlarmManager::class.java)
        val publisher = Intent().setComponent(ComponentName(context, "com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher"))
        for (id in context.getSharedPreferences(PLUGIN_STORE, Context.MODE_PRIVATE).all.keys) {
            PendingIntent.getBroadcast(context, id.toInt(), publisher, PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_MUTABLE)?.let {
                alarms.cancel(it)
                it.cancel()
            }
        }
        manager.cancelAll()
        manager.deleteNotificationChannel("default")
        context.deleteSharedPreferences(PLUGIN_STORE)
    }

    private const val PLUGIN_STORE = "NOTIFICATION_STORE"
}
