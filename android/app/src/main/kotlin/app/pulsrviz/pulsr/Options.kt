package app.pulsrviz.pulsr

// What comes up from the foot of the picture: the sources, how looks change by themselves, and a little under advanced.

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Sheets(pulsr: Pulsr) {
    ModalBottomSheet(pulsr::closeSheet, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = pulsr.sheet == Sheet.SOURCES || LocalExtent.current.isLow), contentColor = Color.White, containerColor = Color(0xF0101012), scrimColor = Color.Transparent) {
        val up = when (pulsr.sheet) { Sheet.ADVANCED -> Sheet.OPTIONS; Sheet.LICENCES -> Sheet.ADVANCED; else -> null }
        BackHandler(up != null) { pulsr.openSheet(up!!) }
        // A sheet is a window of its own, so a keyboard is heard here as well as in the activity.
        val keys = remember { FocusRequester() }
        // With a remote it is whatever is chosen in the sheet that hears them, and back would go to this first instead of out.
        val remote = LocalInputModeManager.current.inputMode == InputMode.Keyboard
        LaunchedEffect(Unit) { if (!remote) keys.requestFocus() }
        Column(Modifier.onPreviewKeyEvent { it.type == KeyEventType.KeyDown && pulsr.pressed(it.nativeKeyEvent) }.focusRequester(keys).focusable(!remote).verticalScroll(remember(pulsr.sheet) { androidx.compose.foundation.ScrollState(0) }).padding(start = 24.dp, end = 24.dp, bottom = 24.dp), Arrangement.spacedBy(6.dp)) {
            when (pulsr.sheet) {
                Sheet.SOURCES -> Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text("where is the music?", style = plain(26))
                    Sources(pulsr)
                    AnswerBox(onClick = pulsr.ear::stop) { Text("stop listening", style = plain(19)) }
                }
                Sheet.OPTIONS -> Options(pulsr)
                Sheet.ADVANCED -> Advanced(pulsr)
                Sheet.LICENCES -> Licences(pulsr)
                null -> {}
            }
        }
    }
}

/** What the sheet is, with the way back to the one it came from, and out. */
@Composable private fun Top(pulsr: Pulsr, says: String, up: Sheet? = null) = Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
    val first = rememberFirst()
    if (up != null) Box(Modifier.offset((-14).dp).size(48.dp).ringed(CircleShape, out = 0.dp).focusRequester(first).clip(CircleShape).clickable(role = Role.Button) { pulsr.openSheet(up) }, Alignment.Center) { Drawn(Sign.left, 26.dp, "back") }
    Text(says, Modifier.weight(1f).semantics { heading() }, style = plain(26))
    Link("done", 17) { pulsr.closeSheet() }
}

/** A thing and what it is now, one at each end. */
@Composable private fun Pair(label: String, value: String) = Row(Modifier.fillMaxWidth().heightIn(min = 40.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    Text(label, style = plain(17))
    Quiet(value, 17)
}

@Composable private fun Options(pulsr: Pulsr) {
    val choices = pulsr.choices
    // Off to the side, where a remote going down the list would pass it by.
    val often = remember { FocusRequester() }
    val tv = LocalExtent.current.isTv
    Top(pulsr, "options")
    Quiet("random", 15)
    Choice("auto", "a new random look every so often", choices.auto, Modifier.focusRequester(rememberFirst()).focusProperties { down = often }) { choices.auto = it }
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Text("how often", Modifier.padding(end = 16.dp), style = plain(17))
        EveryPicker(choices, Modifier.weight(1f, fill = false).focusRequester(often))
    }
    Choice("3D looks", if (tv) "random ones can be whole worlds. older tvs struggle" else "random ones can be whole worlds. they use the most battery, and older phones struggle", choices.deep, Modifier.focusProperties { up = often }) { choices.deep = it }
    Choice("even more random", "the shape, the depth and the camera get rolled too", choices.wild) { choices.wild = it }
    Line()
    Choice("milky mode", "every look, picked or random, gets folded up like a kaleidoscope", choices.milky) { choices.milky = it }
    Choice("chill mode", "the music sets off no drops, however hard it hits", choices.chill) { choices.chill = it }
    Line()
    Press("advanced") { pulsr.openSheet(Sheet.ADVANCED) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun ColumnScope.Advanced(pulsr: Pulsr) {
    val choices = pulsr.choices
    val activity = LocalActivity.current as? MainActivity
    Top(pulsr, "advanced", up = Sheet.OPTIONS)
    Quiet("resolution", 15)
    Tinted { SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        Fineness.entries.forEachIndexed { n, one ->
            SegmentedButton(choices.fineness == one, { choices.fineness = one }, SegmentedButtonDefaults.itemShape(n, Fineness.entries.size)) { Text(one.name.lowercase(), style = plain(16)) }
        }
    } }
    val drawn = pulsr.show.drawn
    Pair("now", "${drawn.width} × ${drawn.height}, ${drawn.fps} fps")
    // A television has no battery, no finger to drag the camera with, and seldom a browser.
    val tv = LocalExtent.current.isTv
    Quiet(if (tv) "lower is softer to look at, and runs faster" else "lower is softer to look at, and easier on the battery")
    Line()
    if (!tv) {
        Press("put the camera back") { pulsr.show.front() }
        Quiet("for when you’ve dragged it somewhere daft")
        Line()
    }
    if (tv) Pair("privacy", "pulsrviz.app/privacy.html") else Press("privacy") { activity?.openPrivacy() }
    Press("licences") { pulsr.openSheet(Sheet.LICENCES) }
    Pair("pulsr", BuildConfig.VERSION_NAME)
}

@Composable private fun Licences(pulsr: Pulsr) {
    val assets = LocalContext.current.assets
    // In pieces, as one this long is slow to lay out.
    val text by produceState(emptyList<String>()) { value = withContext(Dispatchers.IO) { listOf("page/THIRD_PARTY_LICENSES.txt", "app-licences.txt").flatMap { file -> assets.open(file).use { it.readBytes().decodeToString() }.split("\n\n") } } }
    Top(pulsr, "licences", up = Sheet.ADVANCED)
    // Each can be chosen, as a remote scrolls by going from one to the next.
    for (piece in text) Text(piece, Modifier.focusable(), style = plain(11).copy(fontFamily = FontFamily.Monospace))
}

@Composable private fun Choice(label: String, blurb: String, on: Boolean, modifier: Modifier = Modifier, set: (Boolean) -> Unit) {
    Row(modifier.fillMaxWidth().ringed(out = 6.dp).toggleable(on, role = Role.Switch, onValueChange = set).padding(vertical = 8.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(label, style = plain(17))
            Quiet(blurb)
        }
        Flip(on, null)
    }
}

/** A switch. With nothing to do of its own, what it is in is what is pressed. */
@Composable fun Flip(on: Boolean, set: ((Boolean) -> Unit)?) = Switch(on, set, if (set == null) Modifier else Modifier.ringed(CircleShape), colors = SwitchDefaults.colors(checkedTrackColor = Lit, checkedThumbColor = Color.White))

@Composable private fun Press(label: String, onClick: () -> Unit) = Box(Modifier.fillMaxWidth().ringed(out = 6.dp).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp), Alignment.CenterStart) { Text(label, style = plain(17)) }

@Composable private fun Line() = HorizontalDivider(Modifier.padding(vertical = 8.dp), color = Color.White.copy(alpha = 0.18f))

@Composable fun EveryPicker(choices: Choices, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(Modifier.ringed().clickable(role = Role.DropdownList) { open = true }.heightIn(min = 48.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Text("every ${choices.every.said}", Modifier.weight(1f, fill = false), style = plain(16))
            Drawn(Sign.down, 18.dp)
        }
        Tinted { DropdownMenu(open, { open = false }) {
            for (every in Every.ALL) DropdownMenuItem({ Text("every ${every.said}", color = if (every == choices.every) Lit else Color.White, style = plain(16)) }, {
                choices.every = every
                open = false
            })
        } }
    }
}
