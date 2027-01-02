package app.pulsrviz.pulsr

// Getting about with a remote, a game controller or a keyboard: what is chosen is ringed, and every screen has something
// chosen from the start. Under a finger none of this shows.

import android.content.Context
import android.content.pm.PackageManager
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LocalRippleConfiguration
import androidx.compose.material3.RippleConfiguration
import androidx.compose.material.ripple.RippleAlpha
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.inset
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.RoundedCornerShape

val Context.isTv get() = packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
/** What the app is on, as it is called in a sentence. */
val Context.thing get() = if (isTv) "tv" else "phone"

/** Rings what can be pressed while a remote or a keyboard has it chosen, `out` from its edge: white, on a dark line that shows
 *  it up over a pale picture. It goes before what makes the thing one to press. */
@Composable fun Modifier.ringed(shape: Shape = RoundedCornerShape(8.dp), out: Dp = 4.dp): Modifier {
    var chosen by remember { mutableStateOf(false) }
    return onFocusChanged { chosen = it.isFocused }.drawWithContent {
        drawContent()
        if (chosen) inset(-out.toPx()) {
            val round = shape.createOutline(size, layoutDirection, this)
            drawOutline(round, Color.Black.copy(alpha = 0.6f), style = Stroke(6.dp.toPx()))
            drawOutline(round, Color.White, style = Stroke(3.dp.toPx()))
        }
    }
}

/** For what a screen is to have chosen as it comes up, where there is no finger to choose with. */
@Composable fun rememberFirst(): FocusRequester {
    val first = remember { FocusRequester() }
    val input = LocalInputModeManager.current
    LaunchedEffect(Unit) {
        if (input.inputMode != InputMode.Keyboard) return@LaunchedEffect
        // What is in a list is there only once the list has been laid out.
        repeat(TRIES) {
            withFrameNanos {}
            if (runCatching { first.requestFocus() }.getOrDefault(false)) return@LaunchedEffect
        }
    }
    return first
}
private const val TRIES = 20

@OptIn(ExperimentalMaterial3Api::class)
private fun tint(chosen: Float) = RippleConfiguration(rippleAlpha = RippleAlpha(draggedAlpha = 0.16f, focusedAlpha = chosen, hoveredAlpha = 0.08f, pressedAlpha = 0.1f))
/** No tint on what is chosen, as the ring says it. */
@OptIn(ExperimentalMaterial3Api::class)
val UNTINTED = tint(0f)
/** Material's own menus and rows of buttons have no ring, and the tint they show it by is lost across a room at its usual strength. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Tinted(content: @Composable () -> Unit) = CompositionLocalProvider(LocalRippleConfiguration provides tint(0.35f), content = content)
