package app.pulsrviz.pulsr

// The three screens: where the music is, which look, and the controls over the picture.

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.launch
import org.json.JSONArray
import kotlin.math.pow

@Composable fun App(pulsr: Pulsr) {
    val activity = LocalActivity.current as? MainActivity
    val bare = pulsr.place == Place.PICTURE && pulsr.ear.source != null
    LaunchedEffect(bare) { activity?.showBars(!bare) }
    BackHandler(pulsr.place == Place.LOOKS && pulsr.picked) { pulsr.toPicture() }
    BackHandler(bare) { pulsr.toLooks() }
    MaterialTheme(darkColorScheme(primary = Lit, onPrimary = Color.Black, secondaryContainer = Color(0xFF2F4778), onSecondaryContainer = Color.White, surface = Color(0xFF101012), surfaceContainerLow = Color(0xFF101012))) {
        Surface(Modifier.fillMaxSize(), color = Color.Black, contentColor = Color.White) {
            // The picture goes on moving to the music under every screen, which says that it is being heard.
            pulsr.show.view?.let { view -> key(view) { AndroidView({ view }, Modifier.fillMaxSize()) } }
            val broken = pulsr.show.broken
            if (broken != null) Box(Modifier.fillMaxSize().background(Color.Black).safeDrawingPadding().padding(32.dp), Alignment.Center) { Text(broken, style = plain(20)) }
            else when (pulsr.place) {
                Place.START -> StartScreen(pulsr)
                Place.LOOKS -> LooksScreen(pulsr)
                Place.PICTURE -> if (pulsr.ear.source == null) Stopped(pulsr) else PictureScreen(pulsr)
            }
            if (pulsr.sheet != null) Sheets(pulsr)
        }
    }
}

@Composable private fun StartScreen(pulsr: Pulsr) {
    BoxWithConstraints(Modifier.fillMaxSize().background(Brush.verticalGradient(0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.85f))).safeDrawingPadding()) {
        val across = maxWidth > maxHeight
        val ask = @Composable {
            Column(Modifier.widthIn(max = 480.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
                NoteBox(pulsr)
                Text("where is the music?", Modifier.semantics { heading() }, style = plain(30))
                Sources(pulsr)
            }
        }
        // On its side there is no room for one under the other.
        if (across) Row(Modifier.fillMaxSize().padding(24.dp, 20.dp), Arrangement.spacedBy(40.dp)) {
            Title(pulsr, turns = false, Modifier.weight(1f))
            Box(Modifier.weight(1.2f).fillMaxHeight(), Alignment.BottomEnd) { Box(Modifier.verticalScroll(rememberScrollState())) { ask() } }
        } else Column(Modifier.verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(24.dp, 20.dp), Arrangement.SpaceBetween) {
            Title(pulsr, turns = true, Modifier.padding(bottom = 32.dp))
            ask()
        }
    }
}

@Composable private fun Title(pulsr: Pulsr, turns: Boolean, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("pulsr", Modifier.semantics { heading() }, maxLines = 1, style = plain(72))
        if (turns) Glass(onClick = { pulsr.turn(sideways = true) }) {
            Row(Modifier.height(44.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Drawn(Sign.turn, 20.dp)
                Text("better sideways", style = plain(16))
            }
        }
    }
}

/** The looks in their kinds, as pulsr has them. */
private class Kind(val label: String, val looks: List<String>)
private fun kindsIn(context: Context): List<Kind> {
    val list = JSONArray(context.assets.open("looks.json").use { it.readBytes().decodeToString() })
    return List(list.length()) { n -> list.getJSONObject(n).run { getJSONArray("looks").let { looks -> Kind(getString("label"), List(looks.length()) { looks.getString(it) }) } } }
}

@Composable private fun LooksScreen(pulsr: Pulsr) {
    val context = LocalContext.current
    val recent = pulsr.choices.recent
    val kinds = remember(recent) { kindsIn(context).let { all -> recent.filter { look -> all.any { look in it.looks } }.let { if (it.isEmpty()) all else listOf(Kind("lately", it)) + all } } }
    val noted = pulsr.ear.note != null
    val grid = rememberLazyGridState()
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.8f)).windowInsetsPadding(androidx.compose.foundation.layout.WindowInsets.safeDrawing)) {
        Row(Modifier.padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("pick a look", Modifier.weight(1f).semantics { heading() }, style = plain(30))
            Link(if (pulsr.picked) "close" else "skip", 17) { pulsr.toPicture() }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp), Arrangement.spacedBy(20.dp)) {
            var at = if (noted) 2 else 1
            for (kind in kinds) {
                val head = at
                at += 1 + kind.looks.size
                Text(kind.label, Modifier.clickable(role = Role.Button) { scope.launch { grid.animateScrollToItem(head) } }.padding(vertical = 10.dp).alpha(0.8f), style = plain(16))
            }
        }
        LazyVerticalGrid(GridCells.Adaptive(150.dp), state = grid, contentPadding = PaddingValues(20.dp, 10.dp, 20.dp, 24.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            val whole: androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
            item(span = whole) { RandomBox(pulsr) }
            if (noted) item(span = whole) { NoteBox(pulsr) }
            for (kind in kinds) {
                item(span = whole) { Text(kind.label, Modifier.padding(top = 12.dp).semantics { heading() }, style = plain(20)) }
                items(kind.looks) { Card(pulsr, it) }
            }
        }
    }
}

@Composable private fun Card(pulsr: Pulsr, look: String) {
    val on = pulsr.show.look?.let { it.whole && it.name == look } == true
    Column(Modifier.clickable(role = Role.Button) { pulsr.pick(look) }.semantics { selected = on }, Arrangement.spacedBy(5.dp)) {
        Picture(look, Modifier.border(if (on) 2.dp else 1.dp, Color.White.copy(alpha = if (on) 1f else 0.2f)))
        Text(look, maxLines = 1, style = plain(15))
    }
}

/** Sets it off changing by itself, with the two things about that worth a thought first. */
@Composable private fun RandomBox(pulsr: Pulsr) {
    val choices = pulsr.choices
    Column(Modifier.widthIn(max = 560.dp)) {
        AnswerBox(main = true, onClick = pulsr::setOff) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Drawn(Sign.dice, 28.dp)
                Column {
                    Text("random", style = plain(22))
                    Text("a new look every ${choices.every.said}", Modifier.alpha(0.75f), style = plain(14))
                }
            }
        }
        Row(Modifier.fillMaxWidth().background(Color.Black.copy(alpha = 0.7f)).border(1.dp, Color.White.copy(alpha = 0.45f)).padding(start = 18.dp, end = 14.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            EveryPicker(choices)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("3D looks", style = plain(16))
                Flip(choices.deep) { choices.deep = it }
            }
        }
    }
}

/** The picture with no sound to move it, and the way to start again. */
@Composable private fun Stopped(pulsr: Pulsr) {
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.2f), Color.Black.copy(alpha = 0.85f)))).safeDrawingPadding().padding(24.dp), Alignment.BottomCenter) {
        Column(Modifier.widthIn(max = 480.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            NoteBox(pulsr)
            Text("not listening. where is the music?", style = plain(24))
            Sources(pulsr)
        }
    }
}

@Composable private fun PictureScreen(pulsr: Pulsr) {
    // What is open from the foot of the screen has it to itself.
    val handling = pulsr.handling && pulsr.sheet == null
    BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding()) {
        val upright = maxHeight > maxWidth
        Column(Modifier.fillMaxSize().padding(16.dp, 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Fading(handling) { TopBar(pulsr, upright) }
                if (pulsr.sheet == null) NoteBox(pulsr)
            }
            Spacer(Modifier.weight(1f))
            Fading(handling) { BottomBar(pulsr, upright) }
        }
        Box(Modifier.align(Alignment.Center)) { Fading(pulsr.nudging && upright) { Nudge(pulsr) } }
    }
}

@Composable private fun Fading(on: Boolean, content: @Composable () -> Unit) = AnimatedVisibility(on, enter = fadeIn(tween(200)), exit = fadeOut(tween(200))) { content() }

/** What is being heard, to press for another, and a stop beside it. */
@Composable private fun TopBar(pulsr: Pulsr, upright: Boolean) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        Glass(onClick = { pulsr.openSheet(Sheet.SOURCES) }) {
            Row(Modifier.height(48.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Meter(pulsr.ear)
                Text(pulsr.ear.source?.short ?: "", style = plain(17))
                Drawn(Sign.down, 18.dp, "change it")
            }
        }
        Glass(onClick = pulsr.ear::stop) {
            Row(Modifier.height(48.dp).padding(start = 12.dp, end = 18.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Drawn(Sign.stop, 22.dp)
                Text("stop", style = plain(17))
            }
        }
        Spacer(Modifier.weight(1f))
        if (!upright) Glass(onClick = { pulsr.turn(sideways = false) }) { Box(Modifier.size(48.dp), Alignment.Center) { Box(Modifier.rotate(90f)) { Drawn(Sign.turn, 20.dp, "turn it upright") } } }
    }
}

/** Three bars that move to the sound, for whether anything is heard. */
@Composable private fun Meter(ear: Ear) {
    Row(Modifier.height(20.dp), Arrangement.spacedBy(3.dp), Alignment.CenterVertically) {
        for (share in listOf(0.6f, 1f, 0.75f)) {
            // Read as it is drawn, so that nothing round it is laid out anew many times a second.
            Box(Modifier.width(3.dp).height(20.dp).graphicsLayer { scaleY = 0.2f + 0.8f * ear.level.pow(0.6f) * share; alpha = if (ear.level > 0.001f) 1f else 0.4f }.background(Lit, CircleShape))
        }
    }
}

@Composable private fun BottomBar(pulsr: Pulsr, upright: Boolean) {
    val show = pulsr.show
    val choices = pulsr.choices
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Glass {
                Row(Modifier.height(40.dp).padding(horizontal = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    if (show.making.isNotEmpty()) CircularProgressIndicator(Modifier.size(16.dp), Color.White, 1.5.dp)
                    val failed = show.failed
                    Text(show.making.ifEmpty { if (failed != null) "$failed won’t draw on this phone" else show.look?.called ?: "" }, maxLines = 1, overflow = TextOverflow.Ellipsis, style = plain(17))
                }
            }
            if (upright) Glass(onClick = { pulsr.turn(sideways = true) }) { Box(Modifier.size(40.dp), Alignment.Center) { Drawn(Sign.turn, 20.dp, "turn it sideways") } }
        }
        Glass(RoundedCornerShape(28.dp)) {
            Row(Modifier.widthIn(max = 440.dp).padding(horizontal = 8.dp)) {
                Press(pulsr, Sign.back, "back", enabled = show.canGoBack) { show.back() }
                Press(pulsr, Sign.dice, "random") { show.roll() }
                Press(pulsr, Sign.auto, if (choices.auto) "every ${choices.every.short}" else "auto", on = choices.auto) { choices.auto = !choices.auto }
                Press(pulsr, Sign.looks, "looks") { pulsr.toLooks() }
                Press(pulsr, Sign.options, "options") { pulsr.openSheet(Sheet.OPTIONS) }
            }
        }
    }
}

@Composable private fun androidx.compose.foundation.layout.RowScope.Press(pulsr: Pulsr, sign: androidx.compose.ui.graphics.vector.ImageVector, label: String, on: Boolean = false, enabled: Boolean = true, act: () -> Unit) {
    val colour = if (on) Lit else Color.White
    Column(
        Modifier.weight(1f).clickable(enabled, role = Role.Button) {
            pulsr.handle()
            act()
        }.height(66.dp).alpha(if (enabled) 1f else 0.4f).semantics { selected = on },
        Arrangement.Center, Alignment.CenterHorizontally,
    ) {
        androidx.compose.material3.Icon(sign, null, Modifier.size(24.dp), colour)
        Text(label, Modifier.padding(top = 5.dp), colour, maxLines = 1, style = plain(13))
    }
}

/** Large and in the middle, the first time a picture is up: a phone that turns over and over. */
@Composable private fun Nudge(pulsr: Pulsr) {
    val turn by rememberInfiniteTransition().animateFloat(0f, -90f, infiniteRepeatable(tween(900, 400), RepeatMode.Reverse))
    Glass(RoundedCornerShape(36.dp), onClick = { pulsr.turn(sideways = true) }) {
        Column(Modifier.padding(30.dp), Arrangement.spacedBy(22.dp), Alignment.CenterHorizontally) {
            Box(Modifier.size(110.dp), Alignment.Center) { Box(Modifier.size(50.dp, 92.dp).graphicsLayer { rotationZ = turn }.border(1.5.dp, Color.White, RoundedCornerShape(9.dp))) }
            Text("most looks are better\nin landscape", textAlign = TextAlign.Center, style = plain(24))
        }
    }
}
