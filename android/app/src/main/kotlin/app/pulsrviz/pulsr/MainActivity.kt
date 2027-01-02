package app.pulsrviz.pulsr

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.KeyEvent
import android.view.KeyboardShortcutGroup
import android.view.KeyboardShortcutInfo
import android.view.Menu
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

enum class Place { START, LOOKS, PICTURE }
enum class Sheet { SOURCES, OPTIONS, ADVANCED, LICENCES }

/** The keys that do something, each with ctrl, by the names a phone lists them under. */
enum class Key(val says: String, val code: Int, val held: Int = KeyEvent.META_CTRL_ON) {
    RANDOM("random", KeyEvent.KEYCODE_R), BACK("back", KeyEvent.KEYCODE_LEFT_BRACKET), AUTO("auto", KeyEvent.KEYCODE_A, KeyEvent.META_CTRL_ON or KeyEvent.META_SHIFT_ON),
    LOOKS("looks", KeyEvent.KEYCODE_L), TWEAK("tweak", KeyEvent.KEYCODE_T), OPTIONS("options", KeyEvent.KEYCODE_O), STOP("stop listening", KeyEvent.KEYCODE_PERIOD),
}

/** What joins the sound, the picture and the person's choices, and which screen is up. */
class Pulsr(private val activity: MainActivity) {
    val choices = Choices(activity)
    val show = Show(activity)
    val ear = Ear(activity, onSound = { sound, behind -> show.hear(sound, behind) }, onStart = ::started, onEnd = ::ended)

    var place by mutableStateOf(Place.START)
        private set
    /** Whether the controls are over the picture. */
    var handling by mutableStateOf(false)
        private set
    /** Whether a look has been picked since the app was opened: until then there is no picture to go to. */
    var picked by mutableStateOf(false)
        private set
    var sheet by mutableStateOf<Sheet?>(null)
        private set
    /** Whether to say, in the middle of the picture, that it is better sideways: once each time the app is opened. */
    var nudging by mutableStateOf(false)
        private set
    private var nudged = false
    private val main = Handler(Looper.getMainLooper())
    private val hide = Runnable { handling = false }
    private val patience = activity.getSystemService(AccessibilityManager::class.java)

    init {
        choices.onChange = { show.follow(choices) }
        show.onReady = {
            show.follow(choices)
            if (ear.source != null) show.start()
        }
        show.onTap = ::tapped
        show.onPasted = ::pasted
        show.open()
    }

    private fun started() {
        sheet = null
        show.start()
        if (place == Place.START) place = Place.LOOKS
        if (place == Place.PICTURE) handle()
        activity.stayAwake(true)
    }

    private fun ended() {
        show.stop()
        tweak(false)
        sheet = null
        place = if (picked) Place.PICTURE else Place.START
        main.removeCallbacks(hide)
        handling = false
        activity.stayAwake(false)
    }

    fun use(source: Source) = activity.withMicrophone { ear.use(source) }

    fun pick(look: String) {
        choices.auto = false
        choices.picked(look)
        show.pick(look)
        toPicture()
    }

    fun put(look: Mine) {
        choices.auto = false
        show.put(look)
        toPicture()
    }

    /** Puts on the look that was copied somewhere else, if there is one. */
    fun paste() {
        val copied = activity.getSystemService(ClipboardManager::class.java).primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)
        show.paste(copied?.toString().orEmpty())
    }
    private var linked = false
    /** Puts on the look a link carries. Where no sound has been picked yet, that is asked over it. */
    fun follow(link: String) {
        if ('#' !in link) return
        tweak(false)
        sheet = null
        linked = true
        show.paste(link)
    }
    private fun pasted(how: String) {
        val fromLink = linked
        linked = false
        if (how == "on") {
            choices.auto = false
            toPicture()
        } else activity.say(if (how == "lacking") "that look uses something this app doesn’t have" else if (fromLink) "there’s no look in that link" else "that isn’t a pulsr look. copy one first")
    }

    /** Keeps the look that is on, with a picture of it, and does `after`. */
    fun keep(after: () -> Unit) {
        val look = show.look ?: return
        val take = { show.picture {
            choices.add(look, it)
            after()
        } }
        if (show.tweaking) return take()
        // The controls lie over the picture, and would be in it.
        main.removeCallbacks(hide)
        handling = false
        main.postDelayed({ take() }, CLEAR_MS)
    }

    /** Opens or closes the panel that changes the look by hand. */
    fun tweak(on: Boolean) {
        if (show.tweaking == on) return
        show.tweaking = on
        sheet = null
        nudging = false
        show.follow(choices)
        if (on) hold() else if (place == Place.PICTURE) handle()
    }

    /** One at random. From the looks it goes to the picture with it. */
    fun roll() {
        show.roll()
        if (place != Place.PICTURE) toPicture() else if (!show.tweaking) handle()
    }

    fun goBack() {
        show.back()
        if (!show.tweaking) handle()
    }

    /** Looks at random from here on, the first at once. */
    fun setOff() {
        choices.auto = true
        show.roll()
        toPicture()
    }

    fun toLooks() {
        tweak(false)
        main.removeCallbacks(hide)
        sheet = null
        place = Place.LOOKS
    }

    fun toPicture() {
        picked = true
        place = Place.PICTURE
        handle()
        if (nudged) return
        nudged = true
        nudging = true
        main.postDelayed({ nudging = false }, NUDGE_MS)
    }

    /** Turns the screen, whatever the phone's own lock says: most people have it on. */
    fun turn(sideways: Boolean) {
        nudging = false
        activity.requestedOrientation = if (sideways) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        if (place == Place.PICTURE) handle()
    }

    fun openSheet(next: Sheet) {
        tweak(false)
        hold()
        sheet = next
    }
    fun closeSheet() {
        sheet = null
        if (place == Place.PICTURE) handle()
    }

    /** Something is open over the picture. */
    private val canClose get() = sheet != null || ear.source != null && (show.tweaking || place == Place.LOOKS)
    private fun close() = if (sheet != null) closeSheet() else if (show.tweaking) tweak(false) else toPicture()

    /** What a keyboard can do. Gives whether the key was one of these, pressed where it does something. */
    fun pressed(key: KeyEvent): Boolean {
        if (key.keyCode == KeyEvent.KEYCODE_ESCAPE && key.hasNoModifiers()) return canClose.also { if (it) close() }
        val pressed = Key.entries.firstOrNull { it.code == key.keyCode && key.hasModifiers(it.held) } ?: return false
        val listening = ear.source != null
        val onPicture = listening && place == Place.PICTURE
        val can = when (pressed) {
            Key.RANDOM, Key.AUTO, Key.STOP -> listening
            Key.BACK -> onPicture && show.canGoBack
            Key.LOOKS, Key.TWEAK, Key.OPTIONS -> onPicture
        }
        if (can) when (pressed) {
            Key.RANDOM -> roll()
            Key.BACK -> goBack()
            Key.AUTO -> choices.auto = !choices.auto
            Key.LOOKS -> toLooks()
            Key.TWEAK -> tweak(!show.tweaking)
            Key.OPTIONS -> openSheet(Sheet.OPTIONS)
            Key.STOP -> ear.stop()
        }
        return can
    }

    // The key that brought the controls up, until it is let go: it is not to press one of them as well.
    private var bringing: Int? = null
    /** A remote's keys over the bare picture bring the controls up, and keep them up while it is used. Gives whether the key has done all it is to do. */
    fun steered(key: KeyEvent): Boolean {
        if (key.keyCode == bringing) {
            if (key.action == KeyEvent.ACTION_UP) bringing = null
            return true
        }
        if (key.action != KeyEvent.ACTION_DOWN || key.keyCode !in STEERING || place != Place.PICTURE || ear.source == null || sheet != null || show.tweaking) return false
        if (!handling) bringing = key.keyCode
        handle()
        return bringing != null
    }

    /** While something is open they wait. */
    fun hold() {
        main.removeCallbacks(hide)
        handling = true
    }

    /** Brings the controls up, or keeps them up a while longer. */
    fun handle() {
        handling = true
        main.removeCallbacks(hide)
        // Longer where the phone has been told that its user needs the time.
        main.postDelayed(hide, patience.getRecommendedTimeoutMillis(STAY_MS, AccessibilityManager.FLAG_CONTENT_CONTROLS).toLong())
    }

    private fun tapped() {
        if (place != Place.PICTURE || ear.source == null || show.tweaking) return
        if (handling) {
            main.removeCallbacks(hide)
            handling = false
        } else handle()
    }

    private companion object {
        /** How long the controls take to fade, and a little more. */
        const val CLEAR_MS = 300L
        val STEERING = setOf(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_TAB)
        /** How long the controls stay with nothing pressed, and the line about turning the phone. */
        const val STAY_MS = 5000
        const val NUDGE_MS = 3000L
    }
}

class MainActivity : ComponentActivity() {
    private lateinit var pulsr: Pulsr
    private var allowed: () -> Unit = {}
    private val asks = registerForActivityResult(ActivityResultContracts.RequestPermission()) { yes ->
        if (yes) allowed() else pulsr.ear.note = Ear.REFUSED
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
        pulsr = Pulsr(this)
        setContent { App(pulsr) }
        // Not again when the app is brought back from the list of recent ones, which hands over the same link.
        if (savedInstanceState == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) followed(intent)
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        followed(intent)
    }
    private fun followed(intent: Intent) { intent.takeIf { it.action == Intent.ACTION_VIEW }?.dataString?.let(pulsr::follow) }

    fun withMicrophone(act: () -> Unit) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) return act()
        allowed = act
        asks.launch(Manifest.permission.RECORD_AUDIO)
    }

    // Before the picture, which would take them for its own.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        pulsr.steered(event) || event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 && pulsr.pressed(event) || super.dispatchKeyEvent(event)
    override fun onProvideKeyboardShortcuts(groups: MutableList<KeyboardShortcutGroup>, menu: Menu?, deviceId: Int) {
        super.onProvideKeyboardShortcuts(groups, menu, deviceId)
        groups += KeyboardShortcutGroup("pulsr", Key.entries.map { KeyboardShortcutInfo(it.says, it.code, it.held) } + KeyboardShortcutInfo("close", KeyEvent.KEYCODE_ESCAPE, 0))
    }

    fun openSettings() = startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
    fun say(what: String) = Toast.makeText(this, what, Toast.LENGTH_LONG).show()
    /** A look as text, for another pulsr. Newer phones say themselves that something was copied. */
    fun copy(text: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("pulsr look", text))
        if (Build.VERSION.SDK_INT < 33) say("look copied")
    }
    fun share(text: String, name: String) {
        val link = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, linkTo(text)).putExtra(Intent.EXTRA_TITLE, name)
        runCatching { startActivity(Intent.createChooser(link, null)) }
    }
    fun openPrivacy() { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://pulsrviz.app/privacy.html"))) } }

    fun stayAwake(on: Boolean) = if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

    /** The clock and the phone's own buttons, which are away while the picture has the screen. */
    fun showBars(on: Boolean) = WindowCompat.getInsetsController(window, window.decorView).run {
        systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (on) show(WindowInsetsCompat.Type.systemBars()) else hide(WindowInsetsCompat.Type.systemBars())
    }

    // It listens only while it can be seen, in part too: beside another app in a split screen it goes on.
    override fun onStart() {
        super.onStart()
        pulsr.show.view?.onResume()
        pulsr.ear.wake()
    }
    override fun onStop() {
        super.onStop()
        pulsr.ear.rest()
        pulsr.show.view?.onPause()
    }
    override fun onDestroy() {
        super.onDestroy()
        pulsr.ear.stop()
        pulsr.show.close()
    }
}
