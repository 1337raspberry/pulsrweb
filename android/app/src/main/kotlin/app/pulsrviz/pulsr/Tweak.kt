package app.pulsrviz.pulsr

// Changing the look by hand: a part at a time, each choice a picture, with the picture itself left in sight. And the looks
// that were kept.

import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.BringIntoViewSpec
import androidx.compose.foundation.gestures.LocalBringIntoViewSpec
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import org.json.JSONArray

private val PANEL = Color(0xFF121212)
private val MARGIN = 14.dp
/** How far in from an edge the row of parts fades out where it goes on. */
private val FADE = 64.dp

/** What the panel takes of the screen: a column at the side, or the lower part where that would leave the picture too little. */
val Extent.isBeside get() = isWide && width >= 560.dp
val Extent.panel: Dp get() = if (isBeside) (width * 0.44f).coerceIn(340.dp, 400.dp) else (height * 0.5f).coerceIn(minOf(300.dp, height * 0.7f), 600.dp)

@Composable fun TweakPanel(pulsr: Pulsr) {
    val extent = LocalExtent.current
    val show = pulsr.show
    var open by remember { mutableStateOf("filter") }
    LaunchedEffect(show.ready) { show.askPalettes() }
    // A part that does nothing in a new look is no place to be.
    LaunchedEffect(show.parts) { if (show.parts.any { it.name == open && !it.works }) open = "base" }
    Box(Modifier.fillMaxSize(), if (extent.isBeside) Alignment.CenterEnd else Alignment.BottomCenter) {
        val sides = if (extent.isBeside) WindowInsetsSides.Top + WindowInsetsSides.End else WindowInsetsSides.Horizontal
        Column(
            (if (extent.isBeside) Modifier.width(extent.panel).fillMaxHeight() else Modifier.fillMaxWidth().height(extent.panel))
                .background(PANEL).windowInsetsPadding(WindowInsets.safeDrawing.only(sides)).padding(top = 10.dp),
            Arrangement.spacedBy(4.dp),
        ) {
            Capped {
                Header(pulsr)
                PartRow(show, open) { open = it }
                show.parts.firstOrNull { it.name == open }?.let { part ->
                    PartTools(pulsr, part)
                    key(part.name) { if (part.name == "things") Things(show, part) else Choosing(show, part) }
                }
            }
        }
    }
}

@Composable private fun Header(pulsr: Pulsr) {
    val show = pulsr.show
    val choices = pulsr.choices
    val look = show.look
    val kept = choices.mine.any { it.text == look?.text }
    val view = LocalView.current
    Row(Modifier.padding(horizontal = MARGIN), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Box(Modifier.size(48.dp).ringed(CircleShape, out = 0.dp).clip(CircleShape).clickable(show.canGoBack, role = Role.Button) { show.back() }.alpha(if (show.canGoBack) 1f else 0.4f), Alignment.Center) { Drawn(Sign.back, 22.dp, "back") }
        NowNamed(pulsr, 18, Modifier.weight(1f))
        Chip(if (kept) "kept" else "keep", if (kept) Sign.check else Sign.heart, on = !kept, enabled = !kept && look != null) {
            pulsr.keep { view.done() }
        }
        Chip("done") { pulsr.tweak(false) }
    }
}

/** The look's name, or the one on its way, or the one that could not be drawn. */
@Composable fun NowNamed(pulsr: Pulsr, size: Int, modifier: Modifier = Modifier) {
    val show = pulsr.show
    val failed = show.failed
    Row(modifier, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        if (show.making.isNotEmpty()) CircularProgressIndicator(Modifier.size(16.dp), Color.White, 1.5.dp)
        Text(show.making.ifEmpty { if (failed != null) "$failed won’t draw on this ${LocalContext.current.thing}" else pulsr.choices.nameOf(show.look) }, maxLines = 1, overflow = TextOverflow.Ellipsis, style = plain(size))
    }
}

@Composable private fun Chip(says: String, sign: ImageVector? = null, on: Boolean = false, enabled: Boolean = true, act: () -> Unit) {
    Surface(act, Modifier.ringed(CircleShape), enabled = enabled, shape = CircleShape, color = if (on) Lit else Color.White.copy(alpha = 0.13f), contentColor = if (on) Color.Black else Color.White) {
        Row(Modifier.height(38.dp).padding(horizontal = 14.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            if (sign != null) Drawn(sign, 17.dp)
            Text(says, maxLines = 1, softWrap = false, style = plain(16))
        }
    }
}

/** The parts. Where the row goes on to a side it fades out there, under an arrow that moves it on. */
@OptIn(ExperimentalFoundationApi::class)
@Composable private fun PartRow(show: Show, open: String, pick: (String) -> Unit) {
    val parts = show.parts
    val row = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val at = parts.indexOfFirst { it.name == open }
    val first = rememberFirst()
    // Again when the row is made longer or shorter, as by turning the screen.
    LaunchedEffect(at) { if (at >= 0) snapshotFlow { row.layoutInfo.viewportSize.width }.collectLatest { if (it > 0) row.centre(at) } }
    Box(Modifier.fillMaxWidth().height(48.dp)) {
        CompositionLocalProvider(LocalBringIntoViewSpec provides MIDDLE) { LazyRow(Modifier.fillMaxSize().selectableGroup(), row, PaddingValues(horizontal = MARGIN), horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            items(parts, { it.name }) { part ->
                val on = part.name == open
                // Pressed in all of the row's height, which is more than the chip's.
                Box((if (on) Modifier.focusRequester(first) else Modifier).height(48.dp).ringed(CircleShape, out = (-3).dp).selectable(on, part.works, Role.Tab) { pick(part.name) }.semantics { if (part.locked) stateDescription = "locked" }.alpha(if (part.works) 1f else 0.35f), Alignment.Center) {
                    Row(Modifier.height(36.dp).background(if (on) Color.White else Color.White.copy(alpha = 0.08f), CircleShape).padding(horizontal = 14.dp), Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
                        val colour = if (on) Color.Black else Color.White
                        Text(part.name, color = colour, maxLines = 1, softWrap = false, style = plain(16))
                        if (part.locked) androidx.compose.material3.Icon(Sign.lock, null, Modifier.size(14.dp), colour)
                    }
                }
            }
        } }
        for (onward in listOf(false, true)) {
            AnimatedVisibility(if (onward) row.canScrollForward else row.canScrollBackward, Modifier.align(if (onward) Alignment.CenterEnd else Alignment.CenterStart), enter = fadeIn(), exit = fadeOut()) {
                More(onward) { scope.launch { row.animateScrollBy((if (onward) 1 else -1) * row.layoutInfo.viewportSize.width * 2 / 3f) } }
            }
        }
    }
}

/** What a remote goes to in the row comes to the middle, clear of the arrows. */
@OptIn(ExperimentalFoundationApi::class)
private val MIDDLE = object : BringIntoViewSpec {
    override fun calculateScrollDistance(offset: Float, size: Float, containerSize: Float) = offset + (size - containerSize) / 2
}

@Composable private fun More(onward: Boolean, act: () -> Unit) {
    val fade = listOf(PANEL.copy(alpha = 0f), PANEL.copy(alpha = 0.9f), PANEL)
    Box(Modifier.width(FADE).fillMaxHeight().background(Brush.horizontalGradient(if (onward) fade else fade.reversed())), if (onward) Alignment.CenterEnd else Alignment.CenterStart) {
        // For a finger alone: a remote moves the row by going along it.
        Box(Modifier.size(48.dp).focusProperties { canFocus = false }.clickable(null, null, role = Role.Button, onClick = act), Alignment.Center) {
            Box(Modifier.size(36.dp).background(Color(0xFF333336), CircleShape), Alignment.Center) { Drawn(if (onward) Sign.right else Sign.left, 22.dp, if (onward) "more parts" else "earlier parts") }
        }
    }
}

/** Rolls this part alone, or holds it while everything else is rolled. */
@Composable private fun PartTools(pulsr: Pulsr, part: Part) {
    val show = pulsr.show
    val view = LocalView.current
    val says = when {
        pulsr.choices.milky && !part.locked -> "seen through milky mode"
        part.name == "base" -> if (part.locked) "the scene and the shape stay" else "start from any look"
        !part.locked -> ""
        part.name.startsWith("filter") -> "both filters stay"
        else -> "stays when the rest is rolled"
    }
    Row(Modifier.padding(horizontal = MARGIN), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Text(says, Modifier.weight(1f).alpha(0.7f), maxLines = 2, overflow = TextOverflow.Ellipsis, style = plain(14))
        Chip("roll this", Sign.dice) {
            view.tick()
            show.rollPart(part.name)
        }
        Chip(if (part.locked) "locked" else "lock", if (part.locked) Sign.lock else Sign.unlock, on = part.locked) { show.lock(part.name, !part.locked) }
    }
}

/** One square of what a part can be, or with no `id` the heading over those that follow. */
private class Cell(val says: String, val id: String? = null, val act: () -> Unit = {}, val content: @Composable () -> Unit = {})

@Composable private fun Choosing(show: Show, part: Part) {
    val context = LocalContext.current
    val cells = remember(part.name, part.groups, show.palettes) { cellsOf(show, part, kindsIn(context)) }
    val at = cells.indexOfFirst { it.id == part.on }
    val shelf = rememberLazyGridState(maxOf(at, 0))
    // In the middle as the part is opened, and brought into sight where a roll lands out of it.
    var opened by remember { mutableStateOf(false) }
    LaunchedEffect(at, cells.size) {
        if (at < 0) return@LaunchedEffect
        shelf.centre(at, atOnce = !opened)
        opened = true
    }
    LazyVerticalGrid(GridCells.Adaptive(80.dp), Modifier.fillMaxSize().selectableGroup(), shelf, footed(6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(cells.size, null, { if (cells[it].id == null) GridItemSpan(maxLineSpan) else GridItemSpan(1) }, { cells[it].id == null }) { n ->
            val cell = cells[n]
            if (cell.id == null) Text(cell.says, Modifier.padding(top = if (n == 0) 0.dp else 6.dp).alpha(0.7f).semantics { heading() }, style = plain(15)) else Tile(cell, cell.id == part.on)
        }
    }
}

private fun cellsOf(show: Show, part: Part, kinds: List<Kind>): List<Cell> = buildList {
    when (part.name) {
        "base" -> for (kind in kinds) {
            add(Cell(kind.label))
            for (look in kind.looks) add(Cell(look, look, { show.base(look) }) { Small("looks/$look.webp", Modifier.fillMaxSize()) })
        }
        "colours" -> for (palette in show.palettes) {
            add(Cell(palette.label))
            for (set in palette.colours) add(Cell(set.name, "${palette.label}/${set.name}", { show.colour(palette.label, set.name) }) { Swatch(set) })
        }
        else -> {
            // What the page calls each part, in its settings and in the folders of pictures.
            val setting = when (part.name) { "sky" -> "backdrop"; "filter 2" -> "filter2"; else -> part.name }
            val folder = if (setting == "filter2") "filter" else setting
            // What is under no heading is "none" alone, and goes in with the first.
            val loose = part.groups.takeIf { it.size > 1 }?.first()?.takeIf { it.label.isEmpty() }?.choices.orEmpty()
            part.groups.drop(if (loose.isEmpty()) 0 else 1).forEachIndexed { n, group ->
                if (group.label.isNotEmpty()) add(Cell(group.label))
                for (name in if (n == 0) loose + group.choices else group.choices) add(Cell(name, name, { show.change(setting, name) }) { Small("parts/$folder/$name.webp", Modifier.fillMaxSize()) })
            }
        }
    }
}

@Composable private fun Tile(cell: Cell, on: Boolean) {
    Column(Modifier.ringed(RoundedCornerShape(14.dp)).selectable(on, role = Role.Button, onClick = cell.act), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp)).border(if (on) 3.dp else 1.dp, if (on) Lit else Color.White.copy(alpha = 0.15f), RoundedCornerShape(12.dp))) {
            Box(Modifier.fillMaxSize().padding(if (on) 3.dp else 1.dp).clip(RoundedCornerShape(if (on) 9.dp else 11.dp))) { cell.content() }
        }
        Text(cell.says, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center, autoSize = TextAutoSize.StepBased(10.sp, 13.sp, 1.sp), style = plain(13))
    }
}

@Composable private fun Swatch(set: Palette.Colours) {
    Row(Modifier.fillMaxSize().background(colourOf(set.background)).padding(12.dp), Arrangement.spacedBy(5.dp), Alignment.Bottom) {
        set.stops.forEachIndexed { n, stop -> Box(Modifier.weight(1f).height(BARS[n % BARS.size]).background(colourOf(stop), RoundedCornerShape(3.dp))) }
    }
}
private val BARS = listOf(26.dp, 48.dp, 34.dp, 42.dp)
private fun colourOf(hex: String) = Color(hex.drop(1).toLong(16) or 0xFF000000)

@Composable private fun Things(show: Show, part: Part) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(footed(0.dp))) {
        for (thing in part.things) Row(Modifier.fillMaxWidth().height(52.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(thing.name, Modifier.weight(1f), style = plain(18))
            Step(Sign.minus, "fewer ${thing.name}", thing.count > 0) { show.change(thing.name, thing.count - 1) }
            Text("${thing.count}", Modifier.width(40.dp).alpha(if (thing.count == 0) 0.4f else 1f), textAlign = TextAlign.Center, style = plain(18).copy(fontFeatureSettings = "tnum"))
            Step(Sign.plus, "more ${thing.name}", thing.count < thing.most) { show.change(thing.name, thing.count + 1) }
        }
    }
}

@Composable private fun Step(sign: ImageVector, says: String, enabled: Boolean, act: () -> Unit) =
    Box(Modifier.size(48.dp).ringed(CircleShape, out = (-2).dp).clip(CircleShape).clickable(enabled, role = Role.Button, onClick = act).alpha(if (enabled) 1f else 0.3f), Alignment.Center) {
        Box(Modifier.size(38.dp).background(Color.White.copy(alpha = 0.13f), CircleShape), Alignment.Center) { Drawn(sign, 20.dp, says) }
    }

/** The margins of what scrolls down to the foot of the panel. */
@Composable private fun footed(top: Dp) = PaddingValues(MARGIN, top, MARGIN, 24.dp + WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom).asPaddingValues().calculateBottomPadding())

/** Puts one of the row in the middle of it, clear of both ends. */
private suspend fun LazyListState.centre(at: Int) {
    val first = layoutInfo.visibleItemsInfo.isEmpty()
    snapshotFlow { layoutInfo.visibleItemsInfo.isNotEmpty() }.first { it }
    if (layoutInfo.visibleItemsInfo.none { it.index == at }) scrollToItem(at)
    val one = layoutInfo.visibleItemsInfo.firstOrNull { it.index == at } ?: return
    val by = one.offset + one.size / 2f - (layoutInfo.viewportStartOffset + layoutInfo.viewportEndOffset) / 2f
    if (first) scrollBy(by) else animateScrollBy(by)
}

/** Puts one in the middle at once, or goes there where it is out of sight. */
private suspend fun LazyGridState.centre(at: Int, atOnce: Boolean) {
    snapshotFlow { layoutInfo.visibleItemsInfo.isNotEmpty() }.first { it }
    fun seen() = layoutInfo.visibleItemsInfo.firstOrNull { it.index == at }
    val inSight = seen()?.let { it.offset.y >= layoutInfo.viewportStartOffset && it.offset.y + it.size.height <= layoutInfo.viewportEndOffset } == true
    if (!atOnce && inSight) return
    if (seen() == null) { if (atOnce) scrollToItem(at) else animateScrollToItem(at) }
    val one = seen() ?: return
    val by = one.offset.y + one.size.height / 2f - (layoutInfo.viewportStartOffset + layoutInfo.viewportEndOffset) / 2f
    if (atOnce) scrollBy(by) else animateScrollBy(by)
}

/** The looks in their kinds, as pulsr has them. */
class Kind(val label: String, val looks: List<String>)
private var kinds: List<Kind>? = null
fun kindsIn(context: android.content.Context): List<Kind> = kinds ?: JSONArray(context.assets.open("looks.json").use { it.readBytes().decodeToString() }).each { Kind(it.getString("label"), it.getJSONArray("looks").words()) }.also { kinds = it }

/** In a menu, the two ways a look goes to someone else: a link by way of any app, and its text to paste. A television has neither. */
@Composable private fun Sending(text: String, name: String, close: () -> Unit) {
    val activity = LocalActivity.current as? MainActivity ?: return
    if (LocalExtent.current.isTv) return
    DropdownMenuItem({ Text("share", style = plain(16)) }, {
        close()
        activity.share(text, name)
    })
    DropdownMenuItem({ Text("copy", style = plain(16)) }, {
        close()
        activity.copy(text)
    })
}

/** The name of the look that is on, over the picture, and what can be done with it. */
@Composable fun NowOn(pulsr: Pulsr, modifier: Modifier = Modifier) {
    val look = pulsr.show.look
    val view = LocalView.current
    var asking by remember { mutableStateOf(false) }
    // The look the menu was opened on, as another may come on by itself meanwhile.
    var about by remember { mutableStateOf(look) }
    val close = {
        asking = false
        pulsr.handle()
    }
    Box(modifier) {
        Glass(onClick = {
            about = look
            asking = look != null
            pulsr.hold()
        }) {
            Row(Modifier.height(40.dp).padding(start = 14.dp, end = 10.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                NowNamed(pulsr, 17, Modifier.weight(1f, fill = false))
                Drawn(Sign.down, 16.dp)
            }
        }
        Tinted { DropdownMenu(asking, close) { about?.let { one ->
            val kept = pulsr.choices.mine.any { it.text == one.text }
            DropdownMenuItem({ Text(if (kept) "kept" else "keep", style = plain(16)) }, {
                close()
                pulsr.keep {
                    view.done()
                    pulsr.handle()
                }
            }, enabled = !kept && one == look)
            Sending(one.text, pulsr.choices.nameOf(one), close)
        } } }
    }
}

/** One of the looks made here. A long press sends it to someone, renames it or takes it away. */
@OptIn(ExperimentalFoundationApi::class)
@Composable fun MineCard(pulsr: Pulsr, look: Mine) {
    val choices = pulsr.choices
    val on = pulsr.show.look?.text == look.text
    var asking by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf(false) }
    Box {
        Column(Modifier.ringed().combinedClickable(role = Role.Button, onLongClickLabel = if (LocalExtent.current.isTv) "rename or remove" else "share, copy, rename or remove", onLongClick = { asking = true }) { pulsr.put(look) }.semantics { selected = on }, Arrangement.spacedBy(5.dp)) {
            val image = pictureFrom(look.id) { choices.picture(look).inputStream() }
            Framed(image, Modifier.aspectRatio(16f / 10).border(if (on) 2.dp else 1.dp, Color.White.copy(alpha = if (on) 1f else 0.2f)))
            Text(look.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = plain(15))
        }
        Tinted { DropdownMenu(asking, { asking = false }) {
            Sending(look.text, look.name) { asking = false }
            DropdownMenuItem({ Text("rename", style = plain(16)) }, {
                asking = false
                renaming = true
            })
            DropdownMenuItem({ Text("remove", color = Color(0xFFFF8A80), style = plain(16)) }, {
                asking = false
                choices.remove(look)
            })
        } }
    }
    if (renaming) Renaming(look, { renaming = false }) { choices.rename(look, it) }
}

@Composable private fun Renaming(look: Mine, close: () -> Unit, save: (String) -> Unit) {
    var name by remember { mutableStateOf(look.name) }
    Tinted { AlertDialog(close, {
        TextButton({
            save(name)
            close()
        }) { Text("save", style = plain(17)) }
    }, dismissButton = { TextButton(close) { Text("never mind", style = plain(17)) } },
        title = { Text("call it what?", style = plain(22)) },
        text = { OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth().semantics { contentDescription = "name" }, singleLine = true, textStyle = plain(18)) }) }
}
