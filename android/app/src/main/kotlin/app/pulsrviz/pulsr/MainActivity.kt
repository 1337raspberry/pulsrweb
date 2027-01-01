package app.pulsrviz.pulsr

import android.Manifest
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.WindowManager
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

    init {
        choices.onChange = { show.follow(choices) }
        show.onReady = {
            show.follow(choices)
            if (ear.source != null) show.start()
        }
        show.onTap = ::tapped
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

    /** Looks at random from here on, the first at once. */
    fun setOff() {
        choices.auto = true
        show.roll()
        toPicture()
    }

    fun toLooks() {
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
        main.removeCallbacks(hide)
        handling = true
        sheet = next
    }
    fun closeSheet() {
        sheet = null
        if (place == Place.PICTURE) handle()
    }

    /** Brings the controls up, or keeps them up a while longer. */
    fun handle() {
        handling = true
        main.removeCallbacks(hide)
        main.postDelayed(hide, STAY_MS)
    }

    private fun tapped() {
        if (place != Place.PICTURE || ear.source == null) return
        if (handling) {
            main.removeCallbacks(hide)
            handling = false
        } else handle()
    }

    private companion object {
        /** How long the controls stay with nothing pressed, and the line about turning the phone. */
        const val STAY_MS = 5000L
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
    }

    fun withMicrophone(act: () -> Unit) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) return act()
        allowed = act
        asks.launch(Manifest.permission.RECORD_AUDIO)
    }

    fun openSettings() = startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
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
