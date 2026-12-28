package com.getdone.app

import android.Manifest
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.media.AudioAttributes
import android.media.MediaScannerConnection
import android.media.SoundPool
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.widget.Toast
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.getdone.app.reminders.Badge
import com.getdone.app.reminders.Card
import com.getdone.app.reminders.Reminders
import com.getdone.app.widget.Agenda
import com.getdone.app.widget.AgendaWidgetReceiver
import com.getdone.app.widget.CardWidgetReceiver
import com.getdone.app.widget.Cards
import com.getdone.app.widget.Countdown
import com.getdone.app.widget.Filter
import com.getdone.app.widget.Look
import com.getdone.app.widget.MonthWidgetReceiver
import com.getdone.app.widget.NextWidgetReceiver
import com.getdone.app.widget.TimelineWidgetReceiver
import com.getdone.app.widget.WeekWidgetReceiver
import com.getdone.app.widget.Widget
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.cert.CertificateException
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.net.ssl.SSLPeerUnverifiedException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** The app's own page while it is there, AppActivity's and not the quick add card's: the reminder card hands it the
 * tasks it moves, kept here until there is one. */
private var appPage: GetDonePlugin? = null
private val moves = mutableListOf<JSObject>()
private val movesLock = Any()

/** In the cache, the attachments' files written to be opened or saved. */
private const val ATTACHMENTS = "attachments"

/** The launch screens by theme, then by light or dark as set (docs/ui.md#启动画面). */
private val LAUNCH = mapOf(
    "glass" to mapOf("system" to R.style.AppTheme_NoActionBarLaunch, "light" to R.style.Launch_Glass_Light, "dark" to R.style.Launch_Glass_Dark),
    "default" to mapOf("system" to R.style.AppTheme_NoActionBarLaunch, "light" to R.style.Launch_Default_Light, "dark" to R.style.Launch_Default_Dark),
    "plain" to mapOf("system" to R.style.Launch_Plain, "light" to R.style.Launch_Plain_Light, "dark" to R.style.Launch_Plain_Dark),
    "paper" to mapOf("system" to R.style.Launch_Paper, "light" to R.style.Launch_Paper_Light, "dark" to R.style.Launch_Paper_Dark),
)

/** What the web app asks of Android beyond the stock plugins: see `apps/web/src/mobile.ts`. Its
 * permission `calendar` is checked and asked for with the plugin's own `checkPermissions` and
 * `requestPermissions`; `notifications`, which Android asks for only from 13 on, with
 * `reminderSettings` and `allowNotifications`. */
@CapacitorPlugin(
    name = "GetDone",
    permissions = [
        Permission(alias = "calendar", strings = [Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR]),
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS]),
        Permission(alias = "storage", strings = [Manifest.permission.WRITE_EXTERNAL_STORAGE]),
    ],
)
class GetDonePlugin : Plugin() {
    /** Whether a call waits for an activity's result: Capacitor answers only the latest, another would leave it
     * unanswered. Each `@ActivityCallback` clears it. */
    @Volatile private var waiting = false

    /** The APK downloaded for the user to save, and whether it came from the place after the first, while
     * the page asks where it goes. */
    @Volatile private var apkToSave: Pair<File, Boolean>? = null

    /** The app's own done sounds (`apps/web/src/ui/sound-shapes.ts`), written into `res/raw` at build time,
     * and the pool playing them on the ringtone stream: the media volume neither silences nor sets them
     * (docs/ui/settings.md). */
    private val doneSoundFiles = mapOf(
        "ding" to R.raw.done_ding,
        "crisp" to R.raw.done_crisp,
        "drop" to R.raw.done_drop,
        "wood" to R.raw.done_wood,
        "bubble" to R.raw.done_bubble,
        "chord" to R.raw.done_chord,
    )
    private val doneSoundIds = mutableMapOf<String, Int>()
    private val doneSoundsLoaded = ConcurrentHashMap.newKeySet<Int>()
    @Volatile private var waitingSound: String? = null
    private var soundPool: SoundPool? = null

    /** Calendar access as the calendars can be read: granted, the system's app ops may still turn it down
     * (`DeviceCalendar.allowed`), and then the user is to allow it in the system's settings. */
    override fun getPermissionStates(): MutableMap<String, PermissionState> = super.getPermissionStates().also {
        if (it["calendar"] == PermissionState.GRANTED && !DeviceCalendar.allowed(context)) it["calendar"] = PermissionState.DENIED
    }

    override fun startActivityForResult(call: PluginCall, intent: Intent, callbackName: String) {
        if (waiting) return call.reject(Language.speaking(context).getString(R.string.sheet_open), "busy")
        waiting = true
        try {
            super.startActivityForResult(call, intent, callbackName)
        } catch (e: Exception) {
            waiting = false
            throw e
        }
    }

    /** Does `work`, which is to `what`, off the bridge's thread: resolves `call` with what it gives, or
     * rejects it with what to tell the user, and the kind of failure as its code (`forUser`, `kind`). */
    private fun work(call: PluginCall, what: Int, work: suspend () -> JSObject) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                call.resolve(work())
            } catch (e: Exception) {
                val speaking = Language.speaking(context)
                call.reject(forUser(speaking, speaking.getString(what), e), kind(e), e)
            }
        }
    }

    /** Hands over the reminders and the daily digests, as JSON in the shapes `apps/web/src/domain/reminders.ts`
     * gives, with how they say what they are of and when the digest comes, to fetch them anew with
     * (docs/android/reminders.md#提醒). The first time there are some, asks for notifications first: one shown
     * before they are allowed is lost, not shown once they are. */
    @PluginMethod
    fun setReminders(call: PluginCall) {
        val some = call.getString("reminders") != "[]" || (call.getString("notices") ?: "[]") != "[]" || JSONObject(call.getString("digest")!!).getJSONArray("list").length() > 0
        if (some && mayAsk() && Reminders.ask(context)) requestPermissionForAlias("notifications", call, "asked") else hand(call)
    }

    @PermissionCallback
    private fun asked(call: PluginCall) = hand(call)

    private fun hand(call: PluginCall) {
        // Neither `notices` and `made`, `seq` nor `badge` from a build of the web app before them, which an older server has.
        val card = Reminders.update(context, call.getString("reminders")!!, call.getString("digest")!!, call.getString("notices") ?: "[]", call.data.optLong("made"), call.data.takeIf { it.has("seq") }?.getLong("seq"), call.getInt("again"), call.getString("telling"), call.getString("digestTime"), call.getString("badge") ?: "[]")
        Handler(Looper.getMainLooper()).post { Card.show(context, card) }
        call.resolve()
    }

    /** Whether notifications can be asked for: only from Android 13 on, and only until allowed. */
    private fun mayAsk() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notifications") != PermissionState.GRANTED

    /** Signed out: no reminders, none put off, none shown. */
    @PluginMethod
    fun clearReminders(call: PluginCall) {
        Reminders.noticed(context, call.data.optLong("made"))
        Reminders.clear(context)
        Handler(Looper.getMainLooper()).post { Card.close() }
        call.resolve()
    }

    /** What reminders are allowed: `notify`, to show; `exact`, to come on time; whether the reminder
     * card is `card` on and `overlay`, allowed to draw over other apps; and whether their notifications
     * are `ongoing`, `insistent` and set as alarm clocks. */
    @PluginMethod
    fun reminderSettings(call: PluginCall) {
        call.resolve(
            JSObject()
                .put("notify", context.getSystemService(NotificationManager::class.java).areNotificationsEnabled())
                .put("exact", Reminders.exact(context))
                .put("card", Reminders.cardOn(context))
                .put("ongoing", Reminders.ongoingOn(context))
                .put("insistent", Reminders.insistentOn(context))
                .put("alarmClock", Reminders.alarmClockOn(context))
                .put("badge", Badge.here(context))
                .put("overlay", Settings.canDrawOverlays(context))
                .put("quiet", quiet()),
        )
    }

    /** Whether the channel reminders go through is turned down, by the user or by the system as the app came:
     * no banner, or neither sound nor vibration (docs/android/reminders.md#通知). */
    private fun quiet(): Boolean {
        val manager = context.getSystemService(NotificationManager::class.java)
        fun below(channel: String, importance: Int) =
            manager.getNotificationChannel(channel)!!.let { it.importance < importance || it.sound == null && !it.shouldVibrate() }
        return below(Channels.DUE, NotificationManager.IMPORTANCE_HIGH) || Reminders.cardOn(context) && below(Channels.DUE_QUIET, NotificationManager.IMPORTANCE_DEFAULT)
    }

    /** Asks for notifications, where Android asks; whether they are allowed. */
    @PluginMethod
    fun allowNotifications(call: PluginCall) {
        if (mayAsk()) requestPermissionForAlias("notifications", call, "answered") else answered(call)
    }

    @PermissionCallback
    private fun answered(call: PluginCall) {
        call.resolve(JSObject().put("notify", context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()))
    }

    /** The system page that allows exact alarms, on Android 12: before, they are always allowed, and from 13 on
     * the app holds USE_EXACT_ALARM. */
    @PluginMethod
    fun openExactAlarmSettings(call: PluginCall) {
        context.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        call.resolve()
    }

    /** Where reminders' sound and vibration are chosen (docs/android/reminders.md#通知): the reminders' channel; the
     * app's page, listing them all, with the card on, which posts through a channel of its own too, or
     * with notifications off, when a channel's page hides its sound. */
    @PluginMethod
    fun openReminderSound(call: PluginCall) {
        val intent =
            if (Reminders.cardOn(context) || !context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            } else {
                Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_CHANNEL_ID, Channels.DUE)
            }
        context.startActivity(intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        call.resolve()
    }

    /** The page's colour and whether it is dark, once the page has told them. */
    private var page: Pair<Int, Boolean>? = null

    /** Shows the system bars as over the page (docs/android.md#结构). */
    @PluginMethod
    fun setSystemBars(call: PluginCall) {
        val look = Color.parseColor(call.getString("color")!!) to call.getBoolean("dark")!!
        activity.runOnUiThread {
            page = look
            paintBars()
            call.resolve()
        }
    }

    /** Their icons light over a dark page; and the window the page's colour, which shows where
     * Capacitor leaves room for the bars rather than the page going under them. */
    private fun paintBars() {
        val (color, dark) = page ?: return
        val window = activity.window
        window.decorView.setBackgroundColor(color)
        WindowCompat.getInsetsController(window, window.decorView).run {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    // Capacitor's SystemBars puts the bars back as the system's on each change of configuration
    // (turning the phone, say): again once it has.
    override fun handleOnConfigurationChanged(newConfig: Configuration) {
        super.handleOnConfigurationChanged(newConfig)
        activity.window.decorView.post(::paintBars)
    }

    /** The next start's launch screen in the app's theme, light or dark as set (docs/ui.md#启动画面): from Android
     * 13, which can be told ahead; glass and plugins' themes as the default. */
    @PluginMethod
    fun setLaunchLook(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && activity is AppActivity) {
            val styles = LAUNCH[call.getString("theme")] ?: LAUNCH.getValue("default")
            activity.splashScreen.setSplashScreenTheme(styles[call.getString("scheme")] ?: styles.getValue("system"))
        }
        call.resolve()
    }

    /** Turns the reminder card on or off: off, the one up goes, what is on it left in the notification shade. */
    @PluginMethod
    fun setCard(call: PluginCall) {
        val on = call.getBoolean("on")!!
        Reminders.setCard(context, on)
        if (!on) Handler(Looper.getMainLooper()).post { Card.close() }
        call.resolve()
    }

    /** Has reminders' notifications from now on stay, or not, when notifications are cleared. */
    @PluginMethod
    fun setOngoing(call: PluginCall) {
        Reminders.setOngoing(context, call.getBoolean("on")!!)
        call.resolve()
    }

    /** Has reminders set as alarm clocks from now on, or as exact alarms. */
    @PluginMethod
    fun setAlarmClock(call: PluginCall) {
        Reminders.setAlarmClock(context, call.getBoolean("on")!!)
        call.resolve()
    }

    /** Has reminders' notifications from now on sound until seen, or once. */
    @PluginMethod
    fun setInsistent(call: PluginCall) {
        Reminders.setInsistent(context, call.getBoolean("on")!!)
        call.resolve()
    }

    /** The system page that allows drawing over other apps, which the reminder card needs. */
    @PluginMethod
    fun openOverlaySettings(call: PluginCall) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        call.resolve()
    }

    /** Signing in as `user`, before the token is written: the changes made natively for anyone else go. */
    @PluginMethod
    fun signIn(call: PluginCall) {
        val user = call.getString("user")!!
        work(call, R.string.deleting_others_changes) {
            Changes.signIn(context, user)
            JSObject()
        }
    }

    /** The changes made natively for `user` and not sent yet, as JSON `[{id, ops}]`, which the app takes
     * in; anyone else's go (docs/android.md#原生发出的改动). */
    @PluginMethod
    fun takeChanges(call: PluginCall) {
        val user = call.getString("user")!!
        work(call, R.string.reading_changes) { JSObject().put("changes", Changes.takeOver(context, user)) }
    }

    /** Signed out: the changes made natively and not sent yet go. */
    @PluginMethod
    fun forgetChanges(call: PluginCall) = work(call, R.string.deleting_changes) {
        Changes.forget(context)
        JSObject()
    }

    /** The widgets on the home screen, in the order they were put there: `{widgets: [{id, kind, filter?,
     * inherits?, card?}]}`, `kind` one of `next`, `agenda`, `week`, `timeline`, `month` and `card`, `filter` what it
     * lists as the app picked it, none for all, `inherits` there as the version with one list for all of
     * them was left, to list what “待办” did, and `card` the one a card widget shows, `{plugin, name}`, once picked
     * (docs/android/widgets.md#小组件的设置). */
    @PluginMethod
    fun widgets(call: PluginCall) {
        val kinds = listOf(
            "next" to NextWidgetReceiver::class.java,
            "agenda" to AgendaWidgetReceiver::class.java,
            "week" to WeekWidgetReceiver::class.java,
            "timeline" to TimelineWidgetReceiver::class.java,
            "month" to MonthWidgetReceiver::class.java,
            "card" to CardWidgetReceiver::class.java,
        )
        val placed = kinds.flatMap { (kind, receiver) -> Widget.ids(context, receiver).map { it to kind } }.sortedBy { it.first }
        val widgets = JSONArray(
            placed.map { (id, kind) ->
                val prefs = Widget.of(context, id)
                val card = Cards.chosen(context, id)?.let { (plugin, name) -> JSONObject().put("plugin", plugin).put("name", name) }
                JSONObject().put("id", id).put("kind", kind).putOpt("filter", Widget.chosen(prefs)).putOpt("inherits", Widget.inherits(prefs).takeIf { it }).putOpt("card", card)
            },
        )
        call.resolve(JSObject().put("widgets", widgets))
    }

    /** Has the widget `id` list what `filter`, the app's JSON of it, lets through, its fetches asking for
     * the `folders`, `tags` and `within` as the `next` tool takes them; none for all. */
    @PluginMethod
    fun setWidgetFilter(call: PluginCall) {
        val id = call.getInt("id")!!
        val chosen = call.getString("filter")
        val filter = Filter.of(call.data)
        work(call, R.string.setting_widget_filter) {
            Widget.choose(context, id, chosen, filter)
            JSObject()
        }
    }

    /** Has the “插件卡片” widget `id` show card `name` of `plugin` (docs/android/widgets.md#插件卡片). */
    @PluginMethod
    fun setWidgetCard(call: PluginCall) {
        val id = call.getInt("id")!!
        val plugin = call.getString("plugin")!!
        val name = call.getString("name")!!
        work(call, R.string.setting_widget_card) {
            Cards.choose(context, id, plugin, name)
            JSObject()
        }
    }

    /** Hands the widgets their lists, `lists`, as JSON `[{filter?, folders?, except_folders?, tags?, except_tags?, within?, tasks?, agenda?}]`: one
     * for each `filter` the widgets list, as `setWidgetFilter` takes it, with the “待办” widgets' `tasks`
     * in the shape of the `next` tool's, and the others' `agenda` of the `agenda` tool's; and the cards, `cards`,
     * as JSON in the shape of the `cards` tool's data, with the plugins on the device, `names`, their names by ID; as of
     * the change `seq`. At `nextStart`, as the `next` tool's `next_start` gives it, the widgets fetch their lists
     * themselves. */
    @PluginMethod
    fun updateWidgets(call: PluginCall) {
        val lists = JSONArray(call.getString("lists")!!)
        // Not `call.getLong`: that gives nothing for a number small enough to arrive as an Int.
        val seq = call.data.getLong("seq")
        val nextStart = call.getString("nextStart")
        // None from a page from before the widgets drew plugins' badges, which a server not updated yet serves.
        val plugins = call.getArray("plugins")?.toString() ?: "[]"
        // Nor from one from before the card widget.
        val cards = call.getString("cards")
        val names = call.getString("names")
        work(call, R.string.updating_widgets) {
            // Of the session they were made in: once it ends (`Widget.ended`), a hand-over under way takes no more.
            val token = Server.token(context) ?: return@work JSObject()
            Widget.setPlugins(context, plugins, token)
            var kept = false
            for (list in (0 until lists.length()).map(lists::getJSONObject)) {
                val chosen = list.optString("filter").ifEmpty { null }
                val filter = Filter.of(list)
                list.optJSONArray("tasks")?.let { kept = Widget.show(context, chosen, filter, it.toString(), seq, token) || kept }
                list.optJSONObject("agenda")?.let { kept = Agenda.show(context, chosen, filter, it.toString(), seq, token) || kept }
            }
            if (kept) Widget.startAt(context, nextStart, seq, token)
            cards?.let { Cards.show(context, it, names!!, seq, token) }
            JSObject()
        }
    }

    /** Empties the widgets: signed out. */
    @PluginMethod
    fun clearWidgets(call: PluginCall) = work(call, R.string.updating_widgets) {
        Widget.forget(context)
        JSObject()
    }

    /** Hands the widgets what is written with each day: see `Agenda.label`. */
    @PluginMethod
    fun updateDays(call: PluginCall) {
        val days = call.getString("days")!!
        work(call, R.string.updating_days) {
            Agenda.label(context, days)
            JSObject()
        }
    }

    /** How the widgets look: see `Look`. */
    @PluginMethod
    fun widgetLook(call: PluginCall) {
        call.resolve(JSObject.fromJSONObject(Widget.look(context).json()))
    }

    /** The palettes of the theme colour, with the folders' colours, for the widgets, the notifications
     * and the reminder card: `colors`, as `Palettes.from` reads them. */
    @PluginMethod
    fun updateColors(call: PluginCall) {
        val colors = call.getString("colors")!!
        work(call, R.string.updating_colors) {
            Widget.setPalettes(context, colors)
            JSObject()
        }
    }

    /** Which tasks' due dates the widgets write as the days left, as the app's “倒数日” has it: all, `on`,
     * or those with one of `tags`. */
    @PluginMethod
    fun updateCountdown(call: PluginCall) {
        // No `tags` from an older web app.
        val countdown = Countdown(call.getBoolean("on")!!, call.getArray("tags")?.toList<String>().orEmpty().toSet())
        work(call, R.string.updating_countdown) {
            Widget.setCountdown(context, countdown)
            JSObject()
        }
    }

    /** The web app's language, `language` as its `Language` has it, which the widgets, the notifications
     * and the app's own screens speak too (docs/design/languages.md#用哪种). */
    @PluginMethod
    fun setLanguage(call: PluginCall) {
        val language = call.getString("language")!!
        work(call, R.string.setting_language) {
            Widget.setLanguage(context, language)
            Channels.create(context)
            JSObject()
        }
    }

    @PluginMethod
    fun setWidgetLook(call: PluginCall) = work(call, R.string.setting_look) {
        Widget.setLook(context, Look.from(call.data))
        JSObject()
    }

    /** Where the tasks with a deadline are written in the system calendar: `target`, `own` or the
     * id of one of the device's calendars, or nothing. See `DeviceCalendar`. */
    @PluginMethod
    fun calendar(call: PluginCall) = work(call, R.string.reading_calendar_settings) {
        JSObject().put(
            "target",
            when (val t = DeviceCalendar.target(context)) {
                null -> null
                DeviceCalendar.Target.Own -> "own"
                is DeviceCalendar.Target.Device -> t.id
            },
        )
    }

    @PluginMethod
    fun calendars(call: PluginCall) = work(call, R.string.reading_calendars) { JSObject().put("calendars", DeviceCalendar.calendars(context)) }

    @PluginMethod
    fun setCalendar(call: PluginCall) {
        val target = when (val t = call.data.opt("target")) {
            null -> null
            "own" -> DeviceCalendar.Target.Own
            else -> DeviceCalendar.Target.Device((t as Number).toLong())
        }
        work(call, R.string.setting_calendar) {
            DeviceCalendar.setTarget(context, target)
            JSObject()
        }
    }

    @PluginMethod
    fun updateCalendar(call: PluginCall) {
        val events = call.getString("events")!!
        work(call, R.string.updating_calendar) {
            DeviceCalendar.update(context, events)
            JSObject()
        }
    }

    @PluginMethod
    fun clearCalendar(call: PluginCall) = work(call, R.string.clearing_calendar) {
        DeviceCalendar.clear(context)
        JSObject()
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        call.resolve()
    }

    /** This APK's version, and its native version, which builds of the web app may need. */
    @PluginMethod
    fun appInfo(call: PluginCall) {
        call.resolve(JSObject().put("version", BuildConfig.VERSION_NAME).put("native", BuildConfig.NATIVE))
    }

    /** The web app has started: the build being tried works. */
    @PluginMethod
    fun webReady(call: PluginCall) {
        WebUpdate.ready(context)
        (activity as? AppActivity)?.let { app ->
            Widget.pageStarting(false)
            app.runOnUiThread { app.launched(bridge.webView) }
        }
        call.resolve()
    }

    /** Shows the keyboard for the field the page has focused: a page cannot itself, but on a tap. As
     * soon as the window has the focus, should it not yet, coming to the front. */
    @PluginMethod
    fun showKeyboard(call: PluginCall) {
        activity.runOnUiThread {
            val page = bridge.webView
            page.requestFocus()
            WindowCompat.getInsetsController(activity.window, page).show(WindowInsetsCompat.Type.ime())
            call.resolve()
        }
    }

    /** What another app shared, when it opened the quick add card: `text` and `files`, each a `path`
     * in the cache, `name` and `type`; or, past `max` bytes and not of type `shrunk`, `name` and
     * `tooLarge`; or why it could not be read, `error`. Nothing else, or once taken
     * (docs/android.md#快速添加小窗). */
    @PluginMethod
    fun takeShared(call: PluginCall) = work(call, R.string.reading_shared) {
        (activity as? QuickAddActivity)?.takeShared(call.data.getLong("max"), call.getString("shrunk")) ?: JSObject()
    }

    /** Takes the quick add card from sight, back to the app it was opened over, saying `toast` there: its page goes
     * on behind with what was added in it, then closes it. */
    @PluginMethod
    fun hideCard(call: PluginCall) {
        Toast.makeText(context, call.getString("toast")!!, Toast.LENGTH_SHORT).show()
        activity.moveTaskToBack(true)
        call.resolve()
    }

    /** Closes the quick add card, back to the app it was opened over should it still show. With its task: on
     * ColorOS a black GetDone was seen among the recent apps after it closed, which `excludeFromRecents` should
     * have kept out. */
    @PluginMethod
    fun closeCard(call: PluginCall) {
        activity.finishAndRemoveTask()
        call.resolve()
    }

    /** What the quick add card, out of sight, would have shown of how what was added in it failed: in a
     * notification. */
    @PluginMethod
    fun notifyRefused(call: PluginCall) {
        Changes.notifyRefused(context, "card-${System.currentTimeMillis()}", null, call.getString("text")!!)
        call.resolve()
    }

    /** Opens the app at `url`, `getdone://…` as the widgets do, and closes the quick add card. */
    @PluginMethod
    fun openApp(call: PluginCall) {
        activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(call.getString("url")!!), context, AppActivity::class.java))
        activity.finishAndRemoveTask()
        call.resolve()
    }

    /** Downloads the build of the web app on `server`, the one signed in to, for the next start: see
     * `WebUpdate`. */
    @PluginMethod
    fun updateWeb(call: PluginCall) {
        val server = call.getString("server")!!
        work(call, R.string.downloading_version) { JSObject().put("staged", WebUpdate.update(context, server)) }
    }

    /** Downloads the APK at `url`, or at `elsewhere` should that fail or be slow (`downloadFirst`), and
     * asks where to save it, offering `name`, writing it there: resolves `saved`, what the file is called,
     * or nothing when the user cancelled, and `elsewhere`, whether it came from the place after the first.
     * Tells `installProgress` listeners the `percent` come as it grows, should the size be known, and none
     * when it is not. */
    @PluginMethod
    fun saveApk(call: PluginCall) {
        val urls = listOfNotNull(call.getString("url")!!, call.getString("elsewhere"))
        val name = call.getString("name") ?: "GetDone.apk"
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val (bytes, from) = downloadFirst(urls) { percent -> notifyListeners("installProgress", JSObject().apply { if (percent != null) put("percent", percent) }) }
                val dir = File(context.cacheDir, "update").apply { mkdirs() }
                // A file of its own, which nothing else writes while the user saves it.
                val apk = File.createTempFile("GetDone-", ".apk", dir)
                apk.writeBytes(bytes)
                Handler(Looper.getMainLooper()).post {
                    if (waiting) {
                        apk.delete()
                        call.reject(Language.speaking(context).getString(R.string.sheet_open), "busy")
                        return@post
                    }
                    apkToSave = apk to (from > 0)
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/vnd.android.package-archive")
                        .putExtra(Intent.EXTRA_TITLE, name)
                    startActivityForResult(call, intent, "apkSaved")
                }
            } catch (e: Exception) {
                val speaking = Language.speaking(context)
                call.reject(forUser(speaking, speaking.getString(R.string.downloading_version), e), kind(e), e)
            }
        }
    }

    @ActivityCallback
    private fun apkSaved(call: PluginCall?, result: ActivityResult) {
        waiting = false
        val saved = apkToSave
        apkToSave = null
        if (call == null) {
            saved?.first?.delete()
            return
        }
        val uri = result.data?.data
        if (uri == null || saved == null) {
            saved?.first?.delete()
            return call.resolve(JSObject())
        }
        work(call, R.string.saving_update) {
            try {
                openWrite(uri).use { out -> saved.first.inputStream().use { it.copyTo(out) } }
                JSObject().put("saved", name(uri) ?: call.getString("name") ?: "GetDone.apk").put("elsewhere", saved.second)
            } finally {
                saved.first.delete()
            }
        }
    }

    /** Local mode (`Local`): the server's address, the session's token, the local user and the epoch,
     * as the app's start left them. Should the server not have started, it tries again, and rejects
     * with code `locked` while an earlier process of the app still has the data; with code `blocked`
     * while the system keeps the app from reaching it. */
    @PluginMethod
    fun openLocal(call: PluginCall) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                call.resolve(Local.open(context).also { Local.reach(context, it.getString("url")!!) })
            } catch (e: Local.StartFailed) {
                call.reject(e.message, if (e.locked) "locked" else null)
            } catch (e: Local.Blocked) {
                call.reject(e.message, "blocked")
            } catch (e: Exception) {
                val speaking = Language.speaking(context)
                call.reject(forUser(speaking, speaking.getString(R.string.opening_local), e), kind(e), e)
            }
        }
    }

    /** Starts local mode's server here, to enter it: the local user, whose data it has. */
    @PluginMethod
    fun startLocal(call: PluginCall) = work(call, R.string.starting_local) { JSObject().put("user", Local.start(context).getString("user")) }

    /** Enters local mode, or leaves it, from the next start: see `restart`. */
    @PluginMethod
    fun setLocalMode(call: PluginCall) = work(call, R.string.switching_local) {
        Local.set(context, call.getBoolean("on")!!)
        JSObject()
    }

    /** Ends the app's process and opens the app again. */
    @PluginMethod
    fun restart(call: PluginCall) {
        Restart.start(activity)
        call.resolve()
    }

    /** Looks on the local network for the computer with id `computer` for at most `ms`: `server`, where
     * it is, if found (docs/local/lan.md#地址变了). */
    @PluginMethod
    fun findComputer(call: PluginCall) {
        Computers.find(context, call.getString("computer")!!, call.getInt("ms")!!.toLong()) { server ->
            call.resolve(if (server == null) JSObject() else JSObject().put("server", server))
        }
    }

    /** Whether connecting to `url` fails for the certificate the server shows: one not trusted, out of
     * date or for another name (docs/web.md#出错). As CapacitorHttp connects, through the system's proxy.
     * An address as typed may be no URL at all, which `URL` throws `MalformedURLException` for. */
    @PluginMethod
    fun certificateInvalid(call: PluginCall) {
        CoroutineScope(Dispatchers.IO).launch {
            val invalid = try {
                val c = URL(call.getString("url")!!).openConnection() as HttpURLConnection
                try {
                    c.requestMethod = "HEAD"
                    c.connectTimeout = 10_000
                    c.readTimeout = 10_000
                    c.responseCode
                    false
                } finally {
                    c.disconnect()
                }
            } catch (e: IOException) {
                e is SSLPeerUnverifiedException || generateSequence<Throwable>(e) { it.cause }.any { it is CertificateException }
            }
            call.resolve(JSObject().put("invalid", invalid))
        }
    }

    /** Scans a QR code that starts with `prefix`: `text`, or nothing when the user went back. */
    @PluginMethod
    fun scanQr(call: PluginCall) {
        startActivityForResult(call, Intent(context, ScanActivity::class.java).putExtra(ScanActivity.PREFIX, call.getString("prefix")), "scanned")
    }

    @ActivityCallback
    private fun scanned(call: PluginCall?, result: ActivityResult) {
        waiting = false
        val text = result.data?.getStringExtra(ScanActivity.TEXT)
        call?.resolve(if (text == null) JSObject() else JSObject().put("text", text))
    }

    /** Asks where to save a backup, offering `name`, and writes it there: `saved`, the file's name, or
     * nothing when the user cancelled. Through a file in the cache, which the server writes. */
    @PluginMethod
    fun backupLocal(call: PluginCall) {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"))
        startActivityForResult(call, intent, "backupTo")
    }

    /** Without `call`, lost should the app have been ended meanwhile, no one waits for the backup. */
    @ActivityCallback
    private fun backupTo(call: PluginCall?, result: ActivityResult) {
        waiting = false
        if (call == null) return
        val uri = result.data?.data ?: return call.resolve()
        work(call, R.string.backing_up) {
            val file = File.createTempFile("backup-", ".tar", context.cacheDir)
            try {
                Local.backup(context, file)
                openWrite(uri).use { out -> file.inputStream().use { it.copyTo(out) } }
            } finally {
                file.delete()
            }
            JSObject().put("saved", name(uri) ?: call.getString("name") ?: "backup.tar")
        }
    }

    /** Writes exported data (`data` in base64) as `name` into the system's Download/GetDone folder:
     * `saved`, the file's name (a number added when one of that name is there), and `folder`, where it
     * is. Android 10 and on need no permission for it; Android 8 and 9 are asked for storage first. */
    @PluginMethod
    fun saveExport(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storageForExport")
            return
        }
        writeExport(call)
    }

    @PermissionCallback
    private fun storageForExport(call: PluginCall) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject(Language.speaking(context).getString(R.string.storage_for_export))
            return
        }
        writeExport(call)
    }

    private fun writeExport(call: PluginCall) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val name = call.getString("name") ?: throw IllegalArgumentException("missing name")
                if (name.isEmpty() || name.contains('/') || name.contains('\\') || name.any { it.code < 0x20 || it.code in 0x7f..0x9f }) {
                    throw IllegalArgumentException("invalid name")
                }
                val bytes = Base64.decode(call.getString("data") ?: throw IllegalArgumentException("missing data"), Base64.DEFAULT)
                val saved = writeToDownloads(name, bytes)
                call.resolve(JSObject().put("saved", saved).put("folder", EXPORT_FOLDER))
            } catch (e: Exception) {
                val speaking = Language.speaking(context)
                call.reject(forUser(speaking, speaking.getString(R.string.saving_export), e), kind(e), e)
            }
        }
    }

    /** `bytes` as `name` in Download/GetDone, a number added when that name is taken: the name saved as. */
    private fun writeToDownloads(name: String, bytes: ByteArray): String {
        val relative = "${Environment.DIRECTORY_DOWNLOADS}/$EXPORT_DIR"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            val taken = mutableSetOf<String>()
            resolver.query(
                collection,
                arrayOf(MediaStore.Downloads.DISPLAY_NAME),
                "${MediaStore.Downloads.RELATIVE_PATH} = ?",
                arrayOf("$relative/"),
                null,
            )?.use { cursor ->
                while (cursor.moveToNext()) cursor.getString(0)?.let(taken::add)
            }
            val saved = freeName(name, taken)
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, saved)
                put(MediaStore.Downloads.MIME_TYPE, "application/x-tar")
                put(MediaStore.Downloads.RELATIVE_PATH, relative)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(collection, values) ?: throw IOException("cannot create $saved")
            try {
                (resolver.openOutputStream(uri) ?: throw IOException("cannot open $saved")).use { it.write(bytes) }
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } catch (e: Exception) {
                runCatching { resolver.delete(uri, null, null) }
                throw e
            }
            return saved
        }
        @Suppress("DEPRECATION")
        val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), EXPORT_DIR)
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("cannot create ${dir.path}")
        val saved = freeName(name, dir.list()?.toSet().orEmpty())
        val file = File(dir, saved)
        file.writeBytes(bytes)
        MediaScannerConnection.scanFile(context, arrayOf(file.path), arrayOf("application/x-tar"), null)
        return saved
    }

    /** `name`, or with a number before its extension when `taken` already has it, as the desktop app does. */
    private fun freeName(name: String, taken: Set<String>): String {
        if (name !in taken) return name
        val dot = name.lastIndexOf('.')
        val stem = if (dot > 0) name.substring(0, dot) else name
        val extension = if (dot > 0) name.substring(dot) else ""
        var n = 2
        while (true) {
            val candidate = "$stem ($n)$extension"
            if (candidate !in taken) return candidate
            n++
        }
    }

    /** Asks for a backup, and prepares it to replace the data: `picked`, whether the user picked one.
     * Through a file in the cache, which the server reads. Works without the server, which may have
     * failed to start. */
    @PluginMethod
    fun prepareRestore(call: PluginCall) {
        startActivityForResult(call, Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), "restoreFrom")
    }

    @ActivityCallback
    private fun restoreFrom(call: PluginCall?, result: ActivityResult) {
        waiting = false
        if (call == null) return
        val uri = result.data?.data ?: return call.resolve(JSObject().put("picked", false))
        work(call, R.string.reading_backup) {
            val file = File.createTempFile("restore-", null, context.cacheDir)
            try {
                context.contentResolver.openInputStream(uri)!!.use { input -> file.outputStream().use { input.copyTo(it) } }
                Local.prepare(context, file)
            } finally {
                file.delete()
            }
            JSObject().put("picked", true)
        }
    }

    /** The user's go-ahead: the backup prepared replaces the data when the app starts next. */
    @PluginMethod
    fun commitRestore(call: PluginCall) = work(call, R.string.restoring) {
        Local.commit(context)
        JSObject()
    }

    /** The directory of attachment `id`'s file, to open or save: the id read as one, a single part of
     * the path whatever the page sends. */
    private fun directory(id: String) = File(context.cacheDir, "$ATTACHMENTS/${UUID.fromString(id)}")

    /** The file in it, under the name the attachment goes by. */
    private fun attachment(id: String, name: String) = File(directory(id), fileName(context, name))

    /** Before the bridge loads the page: the attachments opened in the last run go, as the app's page loads,
     * not the quick add card's, which would take away a file just handed to another app; and what the page's
     * launch screen says it is up with is put in, to be there as it loads (docs/ui.md#启动画面). */
    override fun load() {
        if (activity !is QuickAddActivity) File(context.cacheDir, ATTACHMENTS).deleteRecursively()
        (activity as? AppActivity)?.hearLaunch(bridge.webView, bridge.localUrl)
        pool()
        if (activity is AppActivity) synchronized(movesLock) {
            appPage = this
            for (move in moves) notifyListeners(MOVED, move, true)
            moves.clear()
        }
    }

    override fun handleOnDestroy() {
        synchronized(movesLock) { if (appPage === this) appPage = null }
        soundPool?.release()
        soundPool = null
        doneSoundIds.clear()
        doneSoundsLoaded.clear()
        waitingSound = null
        super.handleOnDestroy()
    }

    companion object {
        private const val MOVED = "moved"
        private const val EXPORT_DIR = "GetDone"
        private const val EXPORT_FOLDER = "Download/GetDone"

        /** Has the app's page move `task`, of the time `occurrence` of a repeating one, to be due on `date`: the
         * rules are the page's (docs/android/reminders.md#弹窗提醒). Retained until the page listens; with no page
         * running, the app opens at the task, its page then moving it. */
        fun move(context: Context, task: String, occurrence: Occurrence?, date: LocalDate) {
            val move = JSObject().put("task", task).put("date", date.toString()).put("occurrence", occurrence?.json())
            val running = synchronized(movesLock) {
                val page = appPage
                if (page != null) page.notifyListeners(MOVED, move, true) else moves += move
                page != null
            }
            if (!running) {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("getdone://task/$task"), context, AppActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
    }

    /** One short, crisp tick when the user completes, adds or deletes a task (docs/ui.md#交互细节): the
     * system's tick effect, a short one-shot on older versions. */
    @PluginMethod
    fun tick(call: PluginCall) {
        val vibrator = context.getSystemService(Vibrator::class.java)
        if (vibrator?.hasVibrator() == true) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(VibrationEffect.createOneShot(12, 180))
            }
        }
        call.resolve()
    }

    /** The pool playing the done sounds on the ringtone stream, loading them the first time. */
    private fun pool() = soundPool ?: SoundPool.Builder()
        .setMaxStreams(4)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build(),
        )
        .build()
        .also { pool ->
            soundPool = pool
            for ((name, file) in doneSoundFiles) doneSoundIds[name] = pool.load(context, file, 1)
            pool.setOnLoadCompleteListener { sounds, id, status ->
                if (status != 0) return@setOnLoadCompleteListener
                doneSoundsLoaded.add(id)
                val waiting = waitingSound ?: return@setOnLoadCompleteListener
                if (doneSoundFiles.entries.any { it.key == waiting && doneSoundIds[it.key] == id }) {
                    waitingSound = null
                    sounds.play(id, 1f, 1f, 0, 0, 1f)
                }
            }
        }

    /** One of the app's own done sounds, `sound`, on the ringtone stream, so the media volume doesn't
     * silence or set it (docs/ui/settings.md). */
    @PluginMethod
    fun doneSound(call: PluginCall) {
        val pool = pool()
        val name = call.getString("sound")
        val id = name?.let(doneSoundIds::get)
        if (name == null || id == null) {
            call.reject("unknown sound")
            return
        }
        if (id in doneSoundsLoaded) pool.play(id, 1f, 1f, 0, 0, 1f) else waitingSound = name
        call.resolve()
    }

    /** The app's page, by the id `page` it goes by, watched from now on for getting stuck (`Safety`). */
    @PluginMethod
    fun watch(call: PluginCall) {
        (activity as? AppActivity)?.shownPage = call.getString("page")
        call.resolve()
    }

    /** Of the app's `pages`, those found stuck or whose renderer went (`Safety`). */
    @PluginMethod
    fun troubled(call: PluginCall) =
        call.resolve(JSObject().apply { put("pages", JSArray(Safety.of(context, call.getArray("pages")!!.toList<String>().toSet()))) })

    /** Writes the `first` piece of an attachment's file, or the next, base64 `data`: the bridge takes
     * no whole file (docs/android.md#附件). Beside the file until the `last`, which puts it in place
     * whole: an app reading the file never gets part of it. */
    @PluginMethod
    fun writeAttachment(call: PluginCall) = work(call, R.string.reading_attachment) {
        val id = call.getString("id")!!
        val file = attachment(id, call.getString("name")!!)
        val part = File(directory(id).path + ".part")
        val data = Base64.decode(call.getString("data")!!, Base64.DEFAULT)
        if (call.getBoolean("first")!!) {
            file.parentFile!!.mkdirs()
            part.writeBytes(data)
        } else {
            part.appendBytes(data)
        }
        if (call.getBoolean("last")!! && !part.renameTo(file)) throw UserError(Language.speaking(context).getString(R.string.attachment_not_written))
        JSObject()
    }

    /** Hands the file written to an app for its `type`, allowed to read it. */
    @PluginMethod
    fun openAttachment(call: PluginCall) = work(call, R.string.opening_attachment) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", attachment(call.getString("id")!!, call.getString("name")!!))
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, call.getString("type"))
        try {
            context.startActivity(intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            throw UserError(Language.speaking(context).getString(R.string.no_app_for_file))
        }
        JSObject()
    }

    /** Asks where to save the file written, offering its name, and copies it there: `saved`, the
     * file's name, or nothing when the user cancelled. */
    @PluginMethod
    fun saveAttachment(call: PluginCall) {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type"))
            .putExtra(Intent.EXTRA_TITLE, fileName(context, call.getString("name")!!))
        startActivityForResult(call, intent, "saveTo")
    }

    @ActivityCallback
    private fun saveTo(call: PluginCall?, result: ActivityResult) {
        waiting = false
        if (call == null) return
        val uri = result.data?.data ?: return call.resolve()
        work(call, R.string.saving_attachment) {
            val file = attachment(call.getString("id")!!, call.getString("name")!!)
            openWrite(uri).use { out -> file.inputStream().use { it.copyTo(out) } }
            JSObject().put("saved", name(uri) ?: call.getString("name") ?: uri.lastPathSegment.orEmpty())
        }
    }

    /** What the user sees a document called, or null when the provider cannot say. */
    private fun name(uri: Uri): String? =
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        }

    /** Opens a document returned by the system's picker for writing, trying the modes providers
     * support in turn: some Downloads providers reject "wt", and returning null is not an exception. */
    private fun openWrite(uri: Uri): OutputStream =
        context.contentResolver.openOutputStream(uri, "wt")
            ?: context.contentResolver.openOutputStream(uri, "w")
            ?: context.contentResolver.openOutputStream(uri)
            ?: throw IOException("cannot open $uri for writing")

    /** Offers what a plugin shares (docs/design/plugins/runtime.md#这台设备), its `title`, `text` and the files written (`files`,
     * each `{id, name, type}`), to the apps that take them, in the system's sheet: WebView has no Web Share. Answers as
     * the sheet goes, shared or not. */
    @PluginMethod
    fun share(call: PluginCall) {
        try {
            val files = call.getArray("files")!!.toList<JSONObject>()
            val uris = files.map { FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", attachment(it.getString("id"), it.getString("name"))) }
            val several = uris.size > 1
            val intent = Intent(if (several) Intent.ACTION_SEND_MULTIPLE else Intent.ACTION_SEND)
                .setType(if (uris.isEmpty()) "text/plain" else files.map { it.getString("type") }.distinct().singleOrNull() ?: "*/*")
            call.getString("title")?.let { intent.putExtra(Intent.EXTRA_SUBJECT, it).putExtra(Intent.EXTRA_TITLE, it) }
            // As ACTION_SEND_MULTIPLE has its extras: lists.
            call.getString("text")?.let { if (several) intent.putStringArrayListExtra(Intent.EXTRA_TEXT, arrayListOf(it)) else intent.putExtra(Intent.EXTRA_TEXT, it) }
            if (several) intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris)) else uris.firstOrNull()?.let { intent.putExtra(Intent.EXTRA_STREAM, it) }
            uris.firstOrNull()?.let { first ->
                intent.clipData = ClipData.newRawUri(null, first).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            // Not to GetDone's own quick add, which takes no files of its own.
            val chooser = Intent.createChooser(intent, null)
                .putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(ComponentName(context, QuickAddActivity::class.java)))
            startActivityForResult(call, chooser, "shared")
        } catch (e: Exception) {
            val speaking = Language.speaking(context)
            call.reject(forUser(speaking, speaking.getString(R.string.sharing), e), kind(e), e)
        }
    }

    @ActivityCallback
    private fun shared(call: PluginCall?, result: ActivityResult) {
        waiting = false
        call?.resolve()
    }

    /** Puts `text` on the clipboard: WebView before Chromium 118 refuses a page's writes, even as the user taps. */
    @PluginMethod
    fun copy(call: PluginCall) = work(call, R.string.copying) {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(null, call.getString("text")))
        JSObject()
    }

    /** The text on the clipboard, for a plugin the user asked to read it (docs/design/plugins/runtime.md#这台设备): WebView
     * never lets a page read it. */
    @PluginMethod
    fun paste(call: PluginCall) {
        val clip = context.getSystemService(ClipboardManager::class.java).primaryClip
        // Its text only: not a file's content, which coerceToText would read.
        call.resolve(JSObject().apply { clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.let { put("text", it.toString()) } })
    }
}
