package app.pulsrviz.pulsr

// The three screens: where the music is, which look, and the controls over the picture.

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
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
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LocalRippleConfiguration
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlin.math.pow
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun App(pulsr: Pulsr) {
    val activity = LocalActivity.current as? MainActivity
    val bare = pulsr.place == Place.PICTURE && pulsr.ear.source != null
    LaunchedEffect(bare) { activity?.showBars(!bare) }
    BackHandler(pulsr.place == Place.LOOKS && pulsr.picked) { pulsr.toPicture() }
    BackHandler(bare) { if (pulsr.show.tweaking) pulsr.tweak(false) else pulsr.toLooks() }
    MaterialTheme(darkColorScheme(primary = Lit, onPrimary = Color.Black, secondaryContainer = Color(0xFF2F4778), onSecondaryContainer = Color.White, surface = Color(0xFF101012), surfaceContainerLow = Color(0xFF101012))) {
        Surface(Modifier.fillMaxSize(), color = Color.Black, contentColor = Color.White) {
            BoxWithConstraints(Modifier.fillMaxSize()) {
                val tv = LocalContext.current.isTv
                val extent = Extent(maxWidth, maxHeight, !tv && LocalConfiguration.current.smallestScreenWidthDp < 600 && activity?.isInMultiWindowMode != true, tv)
                CompositionLocalProvider(LocalExtent provides extent, LocalRippleConfiguration provides UNTINTED) { Everything(pulsr) }
            }
        }
    }
}

@Composable private fun Everything(pulsr: Pulsr) {
    val extent = LocalExtent.current
    val show = pulsr.show
    // While the look is changed by hand the picture has what the panel leaves of the screen. Under every other screen it goes on
    // moving to the music, which says that it is being heard.
    val panel = if (show.tweaking) extent.panel else 0.dp
    val brought = if (pulsr.place == Place.PICTURE && pulsr.ear.source != null && !show.tweaking) Modifier.semantics { onClick("the controls") { pulsr.handle(); true } } else Modifier
    show.view?.let { view -> key(view) { AndroidView({ view }, Modifier.fillMaxSize().padding(bottom = if (extent.isBeside) 0.dp else panel, end = if (extent.isBeside) panel else 0.dp).then(brought)) } }
    val broken = show.broken
    if (broken != null) return Box(Modifier.fillMaxSize().background(Color.Black).safeDrawingPadding().padding(32.dp), Alignment.Center) { Text(broken, style = plain(20)) }
    Crossfade(pulsr.place, animationSpec = tween(250)) { place ->
        when (place) {
            Place.START -> StartScreen(pulsr)
            Place.LOOKS -> LooksScreen(pulsr)
            Place.PICTURE -> Crossfade(if (pulsr.ear.source == null) 0 else if (show.tweaking) 1 else 2, animationSpec = tween(200)) { what ->
                when (what) {
                    0 -> Stopped(pulsr)
                    1 -> TweakPanel(pulsr)
                    else -> PictureScreen(pulsr)
                }
            }
        }
    }
    if (pulsr.sheet != null) Sheets(pulsr)
}

@Composable private fun StartScreen(pulsr: Pulsr) {
    val extent = LocalExtent.current
    BoxWithConstraints(Modifier.fillMaxSize().background(Brush.verticalGradient(0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.85f))).safeDrawingPadding()) {
        val across = extent.isLow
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
            Title(pulsr, turns = extent.turns && !extent.isWide, Modifier.padding(bottom = 32.dp))
            ask()
        }
    }
}

@Composable private fun Title(pulsr: Pulsr, turns: Boolean, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Capped { Text("pulsr", Modifier.semantics { heading() }, maxLines = 1, style = plain(72)) }
        if (turns) Glass(onClick = { pulsr.turn(sideways = true) }) {
            Row(Modifier.height(44.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Drawn(Sign.turn, 20.dp)
                Text("better sideways", style = plain(16))
            }
        }
    }
}

@Composable private fun LooksScreen(pulsr: Pulsr) {
    val context = LocalContext.current
    val recent = pulsr.choices.recent
    val mine = pulsr.choices.mine
    val all = remember { kindsIn(context) }
    // A look may have been taken out since.
    val lately = remember(recent) { recent.filter { look -> all.any { look in it.looks } } }
    val noted = pulsr.ear.note != null
    val grid = rememberLazyGridState()
    val scope = rememberCoroutineScope()
    val first = rememberFirst()
    Column(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.8f)).windowInsetsPadding(androidx.compose.foundation.layout.WindowInsets.safeDrawing)) {
        Capped { Row(Modifier.padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("pick a look", Modifier.weight(1f).semantics { heading() }, style = plain(30))
            if (!LocalExtent.current.isTv) {
                Link("paste", 17) { pulsr.paste() }
                Spacer(Modifier.width(22.dp))
            }
            Link(if (pulsr.picked) "close" else "skip", 17) { pulsr.toPicture() }
        } }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp), Arrangement.spacedBy(20.dp)) {
            var at = (if (noted) 2 else 1) + listOf(mine.size, lately.size).filter { it > 0 }.sumOf { it + 1 }
            for (kind in all) {
                val head = at
                at += 1 + kind.looks.size
                Text(kind.label, Modifier.ringed().clickable(role = Role.Button) { scope.launch { grid.animateScrollToItem(head) } }.padding(vertical = 10.dp).alpha(0.8f), style = plain(16))
            }
        }
        LazyVerticalGrid(GridCells.Adaptive(150.dp), state = grid, contentPadding = PaddingValues(20.dp, 10.dp, 20.dp, 24.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            val whole: androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
            item(span = whole) { Box { RandomBox(pulsr, Modifier.focusRequester(first)) } }
            if (noted) item(span = whole) { NoteBox(pulsr) }
            if (mine.isNotEmpty()) {
                item(span = whole) { Head("mine") }
                items(mine.size) { n -> key(mine[n].id) { MineCard(pulsr, mine[n]) } }
            }
            for (kind in if (lately.isEmpty()) all else listOf(Kind("lately", lately)) + all) {
                item(span = whole) { Head(kind.label) }
                items(kind.looks) { Card(pulsr, it) }
            }
        }
    }
}

@Composable private fun Head(says: String) = Text(says, Modifier.padding(top = 12.dp).semantics { heading() }, style = plain(20))

@Composable private fun Card(pulsr: Pulsr, look: String) {
    val on = pulsr.show.look?.let { it.whole && it.name == look } == true
    Column(Modifier.ringed().clickable(role = Role.Button) { pulsr.pick(look) }.semantics { selected = on }, Arrangement.spacedBy(5.dp)) {
        Picture(look, Modifier.border(if (on) 2.dp else 1.dp, Color.White.copy(alpha = if (on) 1f else 0.2f)))
        Text(look, maxLines = 1, style = plain(15))
    }
}

/** Sets it off changing by itself, with the two things about that worth a thought first. */
@Composable private fun RandomBox(pulsr: Pulsr, first: Modifier) {
    val choices = pulsr.choices
    Column(Modifier.widthIn(max = 560.dp)) {
        AnswerBox(main = true, first, onClick = pulsr::setOff) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Drawn(Sign.dice, 28.dp)
                Column {
                    Text("random", style = plain(22))
                    Text("a new look every ${choices.every.said}", Modifier.alpha(0.75f), style = plain(14))
                }
            }
        }
        Row(Modifier.fillMaxWidth().background(Color.Black.copy(alpha = 0.7f)).border(1.dp, Color.White.copy(alpha = 0.45f)).padding(start = 18.dp, end = 14.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            EveryPicker(choices, Modifier.weight(1f, fill = false).padding(end = 12.dp))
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
    val extent = LocalExtent.current
    Box(Modifier.fillMaxSize().safeDrawingPadding()) {
        Column(Modifier.fillMaxSize().padding(16.dp, 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Fading(handling) { Capped { TopBar(pulsr) } }
                // Chosen only along with the controls, or it would be left ringed over the bare picture.
                if (pulsr.sheet == null) Box(Modifier.focusProperties { canFocus = handling }) { NoteBox(pulsr) }
            }
            Spacer(Modifier.weight(1f))
            Fading(handling) { Capped { BottomBar(pulsr) } }
        }
        Box(Modifier.align(Alignment.Center)) { Fading(pulsr.nudging && extent.turns && !extent.isWide) { Nudge(pulsr) } }
    }
}

@Composable private fun Fading(on: Boolean, content: @Composable () -> Unit) = AnimatedVisibility(on, enter = fadeIn(tween(200)), exit = fadeOut(tween(200))) { content() }

private val TWEAK = Color(0xE0314674)

/** What is being heard, to press for another, and a stop beside it. */
@Composable private fun TopBar(pulsr: Pulsr) {
    val extent = LocalExtent.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        Glass(onClick = { pulsr.openSheet(Sheet.SOURCES) }) {
            Row(Modifier.height(48.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Meter(pulsr.ear)
                Text(pulsr.ear.source?.short(extent.isTv) ?: "", style = plain(17))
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
        if (extent.turns && extent.isWide) Glass(onClick = { pulsr.turn(sideways = false) }) { Box(Modifier.size(48.dp), Alignment.Center) { Box(Modifier.rotate(90f)) { Drawn(Sign.turn, 20.dp, "turn it upright") } } }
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

@Composable private fun BottomBar(pulsr: Pulsr) {
    val extent = LocalExtent.current
    val view = LocalView.current
    val show = pulsr.show
    val choices = pulsr.choices
    val first = rememberFirst()
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            NowOn(pulsr, Modifier.weight(1f, fill = false))
            val locked = show.locked
            Glass(tint = TWEAK, onClick = { pulsr.tweak(true) }, modifier = Modifier.semantics { contentDescription = if (locked > 0) "tweak, $locked locked" else "tweak" }) {
                Row(Modifier.height(40.dp).padding(start = 12.dp, end = 16.dp).clearAndSetSemantics {}, Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
                    Drawn(if (locked > 0) Sign.lock else Sign.wand, 18.dp)
                    Text("tweak", maxLines = 1, softWrap = false, style = plain(17))
                }
            }
            if (extent.turns && !extent.isWide) Glass(onClick = { pulsr.turn(sideways = true) }) { Box(Modifier.size(40.dp), Alignment.Center) { Drawn(Sign.turn, 20.dp, "turn it sideways") } }
        }
        Glass(RoundedCornerShape(28.dp)) {
            Row(Modifier.widthIn(max = 440.dp).padding(horizontal = 8.dp)) {
                Press(pulsr, Sign.back, "back", enabled = show.canGoBack) { show.back() }
                Press(pulsr, Sign.dice, "random", Modifier.focusRequester(first)) {
                    view.tick()
                    show.roll()
                }
                Press(pulsr, Sign.auto, if (choices.auto) "every ${choices.every.short}" else "auto", on = choices.auto) { choices.auto = !choices.auto }
                Press(pulsr, Sign.looks, "looks") { pulsr.toLooks() }
                Press(pulsr, Sign.options, "options") { pulsr.openSheet(Sheet.OPTIONS) }
            }
        }
    }
}

@Composable private fun androidx.compose.foundation.layout.RowScope.Press(pulsr: Pulsr, sign: androidx.compose.ui.graphics.vector.ImageVector, label: String, modifier: Modifier = Modifier, on: Boolean = false, enabled: Boolean = true, act: () -> Unit) {
    val colour = if (on) Lit else Color.White
    Column(
        modifier.weight(1f).ringed(RoundedCornerShape(20.dp), out = (-4).dp).clickable(enabled, role = Role.Button) {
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
