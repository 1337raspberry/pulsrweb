package app.pulsrviz.pulsr

// What more than one screen uses: the lettering, the signs, the boxes that ask where the music is.

import android.graphics.BitmapFactory
import android.os.Build
import android.util.LruCache
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.InputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Light lettering all through, as on the site. */
fun plain(size: Int) = TextStyle(fontSize = size.sp, lineHeight = (size * 1.3).sp, fontWeight = FontWeight.Light)

/** What is switched on. */
val Lit = Color(0xFF7AA3F7)
private val GLASS = Color.Black.copy(alpha = 0.62f)
private val EDGE = Color.White.copy(alpha = 0.22f)

/** Signs of the app's own, drawn in lines on a square of 24. */
object Sign {
    val mic = drawn("M9 5.5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3")
    val phone = drawn("M8.5 3h7a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3zM3.5 9v6M20.5 9v6M11 18h2")
    val tv = drawn("M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM8.5 19.5h7")
    val dice = drawn("M6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01")
    val back = drawn("M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9")
    val auto = drawn("M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4")
    val looks = drawn("M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z")
    val options = drawn("M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h11M19 17h1M17 15v4")
    val stop = drawn("M7 7h10v10H7z", filled = true)
    val down = drawn("M7 10l5 5 5-5")
    val left = drawn("M14 7l-5 5 5 5")
    val right = drawn("M10 7l5 5-5 5")
    val plus = drawn("M12 6v12M6 12h12")
    val minus = drawn("M6 12h12")
    val share = drawn("M12 15V4M8 7.5L12 3.5l4 4M6.5 11H5v9.5h14V11h-1.5")
    val check = drawn("M5 12.5l4.5 4.5L19 7.5")
    val heart = drawn("M12 20S4.5 15.4 4.5 10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10C19.5 15.4 12 20 12 20z")
    val lock = drawn("M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3")
    val unlock = drawn("M6 11h12v9H6zM8.5 11V7a3.5 3.5 0 0 1 6.8-1.2")
    val wand = drawn("M4.5 19.5L14 10M17 3.5v5M14.5 6h5M19.5 12v4M17.5 14h4M8.5 3.5v4M6.5 5.5h4")
    val turn = drawn("M4.5 11h15a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-6A1.5 1.5 0 0 1 4.5 11zM10 7.5a5 5 0 0 1 7.5-3.5M17.8 1.5V4.3H15")

    private fun drawn(path: String, filled: Boolean = false): ImageVector = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        .addPath(addPathNodes(path), fill = if (filled) SolidColor(Color.White) else null, stroke = SolidColor(Color.White), strokeLineWidth = 1.6f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        .build()
}

@Composable fun Drawn(sign: ImageVector, size: Dp, says: String? = null) = Icon(sign, says, Modifier.size(size))

/** What the controls over the picture stand on. */
@Composable fun Glass(shape: Shape = CircleShape, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, tint: Color = GLASS, content: @Composable () -> Unit) {
    if (onClick == null) Surface(modifier, shape, tint, Color.White, border = BorderStroke(1.dp, EDGE), content = content)
    else Surface(onClick, modifier.ringed(shape), shape = shape, color = tint, contentColor = Color.White, border = BorderStroke(1.dp, EDGE), content = content)
}

/** A box with an answer in it. The one to lead with is filled in, or with a remote the one it has chosen. */
@Composable fun AnswerBox(main: Boolean = false, modifier: Modifier = Modifier, onClick: () -> Unit, content: @Composable () -> Unit) {
    var chosen by remember { mutableStateOf(false) }
    val filled = if (LocalInputModeManager.current.inputMode == InputMode.Keyboard) chosen else main
    Surface(onClick, modifier.onFocusChanged { chosen = it.isFocused }.fillMaxWidth(), color = if (filled) Color.White else Color.Black.copy(alpha = 0.7f), contentColor = if (filled) Color.Black else Color.White,
        border = BorderStroke(1.dp, Color.White.copy(alpha = if (filled) 1f else 0.45f))) { Box(Modifier.padding(horizontal = 18.dp, vertical = 14.dp)) { content() } }
}

private fun Source.sign(tv: Boolean) = if (this == Source.ROOM) Sign.mic else if (tv) Sign.tv else Sign.phone
fun Source.short(tv: Boolean) = if (this == Source.ROOM) "my mic" else if (tv) "this tv" else "this phone"
private fun Source.label(tv: Boolean) = if (this == Source.ROOM) "in this room, use my mic" else if (tv) "on this tv in another app" else "on my phone in another app"
private fun Source.blurb(tv: Boolean) = if (this == Source.ROOM) "pulsr listens to the room. anything playing out loud works, headphones don’t"
    else (if (tv) "" else "headphones work. ") + "android asks for the microphone to do it, but it isn’t the mic that gets used"

/** Where is the music? A television seldom has a microphone, so there its own sound comes first. */
@Composable fun Sources(pulsr: Pulsr) {
    val tv = LocalExtent.current.isTv
    val first = rememberFirst()
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for (source in if (tv) Source.entries.reversed() else Source.entries) {
            val now = pulsr.ear.source
            val leads = source == (now ?: if (tv) Source.PHONE else Source.ROOM)
            AnswerBox(main = leads, if (leads) Modifier.focusRequester(first) else Modifier, onClick = { pulsr.use(source) }) {
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Drawn(source.sign(tv), 26.dp)
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(source.label(tv), style = plain(19))
                        Text(if (source == now) "listening now" else source.blurb(tv), Modifier.alpha(0.75f), style = plain(14))
                    }
                }
            }
        }
    }
}

/** What went wrong, or what would help, with something to press for it. */
@Composable fun NoteBox(pulsr: Pulsr) {
    val note = pulsr.ear.note ?: return
    val activity = LocalActivity.current as? MainActivity
    Column(Modifier.widthIn(max = 440.dp).background(Color.Black.copy(alpha = 0.8f)).border(1.dp, Color.White.copy(alpha = 0.45f)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(note.text, style = plain(16))
        // On the start screen both sources are there to press already.
        val offer = note.offer?.takeIf { pulsr.ear.source != null }
        if (note.settings || pulsr.ear.source != null) FlowRow(horizontalArrangement = Arrangement.spacedBy(22.dp)) {
            if (note.settings) Link("open settings") { activity?.openSettings() }
            if (offer != null) Link(if (offer == Source.ROOM) "use my mic" else if (LocalExtent.current.isTv) "hear this tv" else "hear this phone") { pulsr.use(offer) }
            Link("never mind", faint = true) { pulsr.ear.dismissNote() }
        }
    }
}

@Composable fun Link(says: String, size: Int = 16, faint: Boolean = false, onClick: () -> Unit) =
    Text(says, Modifier.ringed().clickable(role = Role.Button, onClick = onClick).padding(vertical = 12.dp).alpha(if (faint) 0.7f else 1f), style = plain(size).copy(textDecoration = TextDecoration.Underline))

/** The size of the screen, or of the app's window on it, which every screen is laid out by: it may be turned, folded or shared
 *  with another app. `turns` is whether the app may turn the screen, which a large one and a shared one refuse and a television cannot. */
data class Extent(val width: Dp, val height: Dp, val turns: Boolean, val isTv: Boolean) {
    val isWide get() = width > height
    /** Too low for one thing under the other. */
    val isLow get() = isWide && height < 560.dp
}
val LocalExtent = staticCompositionLocalOf { Extent(0.dp, 0.dp, false, false) }

/** Holds large lettering to what bars of one height have room for. */
@Composable fun Capped(content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, minOf(density.fontScale, 1.35f)), content = content)
}

/** A light touch back as something is rolled, and another for what is done. */
fun View.tick() { performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
fun View.done() { performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS) }

/** The picture of a look, out of the app. */
@Composable fun Picture(look: String, modifier: Modifier = Modifier) = Small("looks/$look.webp", modifier.aspectRatio(16f / 10))

/** A picture out of the app's own files, or a plain box where there is none. */
@Composable fun Small(path: String, modifier: Modifier = Modifier) {
    val assets = LocalContext.current.assets
    Framed(pictureFrom(path) { assets.open(path) }, modifier)
}

@Composable fun Framed(image: ImageBitmap?, modifier: Modifier = Modifier) =
    Box(modifier.background(Color.White.copy(alpha = 0.08f))) { image?.let { Image(it, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop) } }

/** A picture read away from the main thread, and held on to by `name`. */
@Composable fun pictureFrom(name: String, open: () -> InputStream): ImageBitmap? = key(name) {
    produceState(Pictures.kept[name]) {
        if (value == null) value = withContext(Dispatchers.IO) { runCatching { open().use { BitmapFactory.decodeStream(it)?.asImageBitmap() } }.getOrNull() }?.also { Pictures.kept.put(name, it) }
    }.value
}
private object Pictures {
    /** So many bytes of them. */
    val kept = object : LruCache<String, ImageBitmap>(40_000_000) { override fun sizeOf(key: String, value: ImageBitmap) = value.width * value.height * 4 }
}

@Composable fun Quiet(says: String, size: Int = 13) = Text(says, color = LocalContentColor.current.copy(alpha = 0.65f), style = plain(size))
