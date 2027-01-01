package app.pulsrviz.pulsr

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject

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
