package app.pulsrviz.pulsr

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.ByteArrayInputStream

/** A look, as the page tells of it: see `look` at the head of src/phone/controls.js. */
data class Look(val text: String, val name: String, val whole: Boolean, val called: String)
data class Drawn(val fps: Int = 0, val width: Int = 0, val height: Int = 0)

/**
 * pulsr's own page in a web view, which draws the picture, and what it says about it. Everything that goes between the
 * two is listed at the head of src/phone/controls.js. The page comes out of the app under a made-up https address,
 * because WebGPU is only given to a secure one.
 */
class Show(private val context: Context) {
    var view by mutableStateOf<WebView?>(null)
        private set
    var ready by mutableStateOf(false)
        private set
    /** Why nothing can be drawn on this phone. */
    var broken by mutableStateOf<String?>(null)
        private set
    var look by mutableStateOf<Look?>(null)
        private set
    /** The look still being made, or none. */
    var making by mutableStateOf("")
        private set
    var canGoBack by mutableStateOf(false)
        private set
    var drawn by mutableStateOf(Drawn())
        private set
    /** The look that could not be drawn and was taken off again, until the next one is on. */
    var failed by mutableStateOf<String?>(null)
        private set
    var onReady: () -> Unit = {}
    var onTap: () -> Unit = {}

    private val main = Handler(Looper.getMainLooper())
    private val set = HashMap<String, String>()
    // The newest look that was seen to be drawn, to go back to when another brings the page down.
    private var good: Look? = null
    private var lookAt = 0L
    private var putBack: Look? = null
    private val fallen = ArrayDeque<Long>()

    private val shelf = WebViewAssetLoader.Builder().setDomain(HOST).addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(context)).build()

    @SuppressLint("SetJavaScriptEnabled", "RequiresFeature")
    fun open() {
        ready = false
        making = ""
        set.clear()
        val made = WebView(context)
        made.settings.javaScriptEnabled = true
        made.settings.domStorageEnabled = true
        made.setBackgroundColor(Color.BLACK)
        made.isVerticalScrollBarEnabled = false
        made.isHorizontalScrollBarEnabled = false
        made.webViewClient = Client()
        made.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                Log.i(TAG, "page: ${message.message()}")
                // The page goes on, but nothing is drawn any more.
                if (DEVICE_LOST in message.message()) main.post { if (view === made) fell() }
                return true
            }
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            broken = "android system webview is too old for this. it updates in the play store"
            return
        }
        WebViewCompat.addWebMessageListener(made, "pulsrApp", setOf("https://$HOST")) { from, message, _, _, _ -> if (from === view) message.data?.let(::told) }
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        view = made
        made.loadUrl("https://$HOST/page/index.html")
    }

    fun close() {
        view?.destroy()
        view = null
    }

    private inner class Client : WebViewClient() {
        // Nothing is ever fetched from outside: what is not in the app is not there.
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val found = if (request.url.host == HOST) shelf.shouldInterceptRequest(request.url) else null
            if (found?.data != null) return found
            Log.i(TAG, "page asked for ${request.url}, which is not there")
            return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != HOST
        override fun onRenderProcessGone(gone: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.w(TAG, "the page's process is gone, crashed: ${detail.didCrash()}")
            main.post { if (view === gone) fell() }
            return true
        }
    }

    /** The page has stopped drawing: it is opened again, with the last look that was seen to work. */
    private fun fell() {
        val now = SystemClock.uptimeMillis()
        fallen.addLast(now)
        while (fallen.first() < now - 60_000) fallen.removeFirst()
        val culprit = look?.takeIf { it != good }
        Log.w(TAG, "fell on ${culprit?.text ?: making.ifEmpty { "nothing new" }}, back to ${good?.called}")
        failed = making.ifEmpty { culprit?.called }
        // Time and again in a minute it is not the look, and its own first one is all that is left to try.
        putBack = good.takeIf { fallen.size < 3 }
        if (fallen.size > 5) {
            broken = "the picture keeps stopping on this phone"
            return
        }
        val old = view
        open()
        old?.destroy()
    }

    private fun told(text: String) {
        val said = JSONObject(text)
        when (val part = said.keys().next()) {
            "ready" -> {
                ready = true
                onReady()
                putBack?.let { say("put(${JSONObject.quote(it.text)})") }
                putBack = null
            }
            "broken" -> broken = said.getString(part)
            "look" -> said.getJSONObject(part).let {
                look = Look(it.getString("text"), it.getString("name"), it.getBoolean("whole"), it.getString("called"))
                lookAt = SystemClock.uptimeMillis()
            }
            "making" -> making = said.getString(part)
            "back" -> canGoBack = said.getBoolean(part)
            "drawn" -> said.getJSONObject(part).let {
                drawn = Drawn(it.getInt("fps"), it.getInt("width"), it.getInt("height"))
                if (drawn.fps > 2 && SystemClock.uptimeMillis() - lookAt > SEEN_MS && look != good) {
                    good = look
                    failed = null
                }
            }
            "tap" -> onTap()
        }
    }

    private fun say(call: String) {
        if (!ready) return
        if (BuildConfig.DEBUG) Log.i(TAG, "asked: $call")
        view?.evaluateJavascript("window.phone.$call; 0", null)
    }
    /** Says it only where it is another than the last. */
    private fun put(name: String, value: String) {
        if (!ready || set.put(name, value) == value) return
        say("$name($value)")
    }

    fun follow(choices: Choices) {
        put("flat", "${!choices.deep}")
        put("wild", "${choices.wild}")
        put("chill", "${choices.chill}")
        put("milky", "${choices.milky}")
        put("share", "${choices.fineness.share}")
        put("auto", "{ mode: '${if (choices.auto) "random" else "off"}', every: ${choices.every.count}, unit: '${choices.every.unit}' }")
    }
    fun start() = say("start()")
    fun stop() = say("stop()")
    fun pick(look: String) = say("pick(${JSONObject.quote(look)})")
    fun roll() = say("roll()")
    fun back() = say("back()")
    fun front() = say("front()")
    fun hear(sound: String, behind: Float) { if (ready) view?.evaluateJavascript("window.hear&&hear('$sound',$behind)", null) }

    private companion object {
        const val HOST = "pulsr.invalid"
        /** How three.js says that the graphics driver has given up. */
        const val DEVICE_LOST = "Device Lost"
        /** How long a look has to be up before it counts as one that works. */
        const val SEEN_MS = 1500L
    }
}
