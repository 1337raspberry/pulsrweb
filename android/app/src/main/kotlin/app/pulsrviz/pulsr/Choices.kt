package app.pulsrviz.pulsr

import android.content.Context
import android.graphics.Bitmap
import android.util.AtomicFile
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** How often a look changes by itself. */
data class Every(val count: Int, val unit: String) {
    val said get() = when {
        unit != "seconds" || count < 60 -> "$count $unit"
        count == 60 -> "minute"
        else -> "${count / 60} minutes"
    }
    val short get() = if (unit == "beats") "${count}b" else if (count < 60) "${count}s" else "${count / 60}m"
    companion object { val ALL = listOf(10, 20, 30, 60, 120, 300, 600).map { Every(it, "seconds") } + listOf(16, 32, 64, 128).map { Every(it, "beats") } }
}

enum class Fineness(val share: Float) { FULL(1f), MEDIUM(0.75f), LOW(0.5f) }

/** A look made here and kept, as the text a link carries it in. */
data class Mine(val id: String, val text: String, val name: String)

/** A link to a look: it opens in the app where there is one, on the site elsewhere, and can be pasted into any pulsr. */
fun linkTo(text: String) = "https://pulsrviz.app/look#$text"

/** Looks kept by the first versions leave pulsr's opening preset unsaid, which another pulsr would take for its own. */
private fun named(text: String) = if (text.split('&').any { it.startsWith("preset=") }) text else "preset=division&$text"

/** What the person has chosen about how looks come and are drawn, kept from one time to the next. */
class Choices(context: Context) {
    private val kept = context.getSharedPreferences("choices", Context.MODE_PRIVATE)
    private val was = runCatching { JSONObject(kept.getString("choices", "{}")!!) }.getOrDefault(JSONObject())
    var onChange: () -> Unit = {}

    /** Off each time the app is opened: it changes only once it is set off. */
    private val autoNow = mutableStateOf(false)
    private val everyNow = mutableStateOf(Every.ALL.firstOrNull { it.count == was.optInt("count") && it.unit == was.optString("unit") } ?: Every(20, "seconds"))
    // The 3D scenes are slow on older phones, so random ones keep out of them until they are asked for.
    private val deepNow = mutableStateOf(was.optBoolean("deep", false))
    private val wildNow = mutableStateOf(was.optBoolean("wild", false))
    private val chillNow = mutableStateOf(was.optBoolean("chill", false))
    private val milkyNow = mutableStateOf(was.optBoolean("milky", false))
    private val finenessNow = mutableStateOf(Fineness.entries.firstOrNull { it.name == was.optString("fineness") } ?: Fineness.FULL)
    var recent by mutableStateOf(was.optJSONArray("recent")?.let { list -> List(list.length()) { list.getString(it) } } ?: emptyList())
        private set

    var auto by Keeping(autoNow)
    var every by Keeping(everyNow)
    var deep by Keeping(deepNow)
    var wild by Keeping(wildNow)
    var chill by Keeping(chillNow)
    var milky by Keeping(milkyNow)
    var fineness by Keeping(finenessNow)

    fun picked(look: String) {
        recent = (listOf(look) + (recent - look)).take(4)
        keep()
    }

    // Looks made here are in a file of their own, with a picture of each beside it. One that cannot be read is put aside
    // and not written over.
    private val folder = File(context.filesDir, "mine")
    private val list = AtomicFile(File(folder, "looks.json"))
    /** Looks made here and kept, the newest first. */
    var mine by mutableStateOf(readMine())
        private set

    private fun readMine(): List<Mine> {
        if (!list.baseFile.exists() && !File(folder, "looks.json.bak").exists()) return emptyList()
        return runCatching { JSONArray(list.readFully().decodeToString()).each { Mine(it.getString("id"), named(it.getString("text")), it.getString("name")) } }.getOrElse {
            Log.w(TAG, "the kept looks could not be read", it)
            list.baseFile.renameTo(File(folder, "looks-${System.currentTimeMillis()}.json"))
            emptyList()
        }
    }
    private fun keepMine(next: List<Mine>) {
        mine = next
        folder.mkdirs()
        val all = JSONArray(next.map { JSONObject().put("id", it.id).put("text", it.text).put("name", it.name) })
        runCatching {
            val to = list.startWrite()
            try {
                to.write(all.toString().encodeToByteArray())
                list.finishWrite(to)
            } catch (e: Throwable) {
                list.failWrite(to)
                throw e
            }
        }.onFailure { Log.w(TAG, "the kept looks could not be written", it) }
    }

    fun picture(look: Mine) = File(folder, "${look.id}.jpg")

    /** Keeps a look with a picture of it. Its name is what it was made from, and a number if that is taken. */
    fun add(look: Look, picture: Bitmap?) {
        if (mine.any { it.text == look.text }) return
        val plain = look.called.removeSuffix(", tweaked")
        val name = generateSequence(1) { it + 1 }.map { if (it == 1) "my $plain" else "my $plain $it" }.first { name -> mine.none { it.name == name } }
        val new = Mine(UUID.randomUUID().toString(), look.text, name)
        folder.mkdirs()
        if (picture != null) runCatching { picture(new).outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 80, it) } }
        keepMine(listOf(new) + mine)
    }
    fun nameOf(look: Look?) = if (look == null) "" else mine.firstOrNull { it.text == look.text }?.name ?: look.called
    fun rename(look: Mine, to: String) {
        val name = to.trim()
        if (name.isNotEmpty()) keepMine(mine.map { if (it.id == look.id) it.copy(name = name) else it })
    }
    fun remove(look: Mine) {
        keepMine(mine.filter { it.id != look.id })
        picture(look).delete()
    }

    private fun keep() {
        val all = JSONObject().put("count", every.count).put("unit", every.unit).put("deep", deep).put("wild", wild).put("chill", chill)
            .put("milky", milky).put("fineness", fineness.name).put("recent", JSONArray(recent))
        kept.edit { putString("choices", all.toString()) }
    }

    /** Keeps them all, and says so, whenever one is changed. */
    private inner class Keeping<T>(private val state: androidx.compose.runtime.MutableState<T>) {
        operator fun getValue(of: Any?, name: kotlin.reflect.KProperty<*>): T = state.value
        operator fun setValue(of: Any?, name: kotlin.reflect.KProperty<*>, next: T) {
            if (state.value == next) return
            state.value = next
            keep()
            onChange()
        }
    }
}
