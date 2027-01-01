package app.pulsrviz.pulsr

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

const val TAG = "pulsr"

enum class Source { ROOM, PHONE }

/** A line about the sound: what went wrong, or what would help. `offer` is a source to go over to. */
data class Note(val text: String, val offer: Source? = null, val settings: Boolean = false)

/** What listens, in a thread of its own, until it is closed. It gives mono samples and their rate. */
abstract class Listener(name: String, private val give: (FloatArray, Int, Int) -> Unit, private val ended: (Throwable) -> Unit) : Thread(name) {
    @Volatile protected var open = true
    protected abstract fun listen()
    protected fun hand(samples: FloatArray, count: Int, rate: Int) { if (open) give(samples, count, rate) }
    override fun run() {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO)
        try { listen() } catch (e: Throwable) {
            Log.w(TAG, "$name ended", e)
            if (open) ended(e)
        }
    }
    /** Waits for it to let go, as the phone's sound can only be read by one at a time. */
    fun close() {
        open = false
        join(1000)
    }
}

/** Hears the room or the phone's own sound and hands it on as the page takes it: 48 kHz, left and right by turns, as base64 text. */
class Ear(private val context: Context, private val onSound: (String, Float) -> Unit, private val onStart: () -> Unit, private val onEnd: () -> Unit) {
    /** How loud the last moment was, 0 to 1: for the meter alone, as it changes many times a second. */
    var level by mutableFloatStateOf(0f)
        private set
    var source by mutableStateOf<Source?>(null)
        private set
    var note by mutableStateOf<Note?>(null)

    private val main = Handler(Looper.getMainLooper())
    private var listener: Listener? = null
    private var heardAt = 0L
    // One put away by hand stays away until there has been sound again.
    private var putAway = false

    // Between the listening thread and the main one: what has come since it was last handed on.
    private val waiting = FloatArray(MOST_WAITING)
    private var count = 0
    private var posted = false
    private val stretch = Stretch()

    /** Starts `next`. The microphone has to be allowed already, which Android asks for the phone's own sound too. */
    fun use(next: Source) {
        if (next == source && listener != null) return
        val first = source == null
        open(next)
        source = next
        note = null
        putAway = false
        if (first) main.postDelayed(watch, WATCH_MS)
        Log.i(TAG, "listening: $next")
        onStart()
    }

    fun stop() {
        rest()
        if (source == null) return
        source = null
        note = null
        main.removeCallbacks(watch)
        onEnd()
    }

    /** Lets go of the sound while the app is out of sight, and takes it up again. */
    fun rest() {
        listener?.close()
        listener = null
        level = 0f
        synchronized(waiting) { count = 0 }
    }
    fun wake() { source?.let { if (listener == null) open(it) } }

    fun dismissNote() {
        note = null
        putAway = true
    }

    private fun open(which: Source) {
        rest()
        stretch.reset()
        heardAt = SystemClock.uptimeMillis()
        var mine: Listener? = null
        val ended = { _: Throwable ->
            main.post {
                if (listener === mine) {
                    stop()
                    note = if (which == Source.ROOM) TAKEN else Note("that didn’t start. try it again, or use the mic", Source.ROOM)
                }
            }
            Unit
        }
        mine = if (which == Source.ROOM) Room(context, ::take, ended) else Mix(context, ::take, ended)
        listener = mine
        mine.start()
    }

    /** On the listening thread. What the main thread has not got to yet goes in one piece. */
    private fun take(samples: FloatArray, many: Int, rate: Int) = synchronized(waiting) {
        stretch.each(samples, many, rate) { if (count < waiting.size) waiting[count++] = it }
        if (!posted) {
            posted = true
            main.post(::handOn)
        }
    }

    private fun handOn() {
        var peak = 0f
        val text = synchronized(waiting) {
            posted = false
            if (count == 0 || listener == null) return
            val bytes = ByteBuffer.allocate(count * 8).order(ByteOrder.LITTLE_ENDIAN)
            for (n in 0 until count) {
                val v = waiting[n]
                peak = max(peak, abs(v))
                bytes.putFloat(v).putFloat(v)
            }
            count = 0
            Base64.encodeToString(bytes.array(), Base64.NO_WRAP)
        }
        if (peak > SILENCE) {
            heardAt = SystemClock.uptimeMillis()
            putAway = false
            if (note == SILENT) note = null
        }
        // Falls slower than it rises, so that the meter does not flicker.
        level = max(min(peak, 1f), level * 0.85f)
        onSound(text, if (source == Source.PHONE) PHONE_BEHIND else ROOM_BEHIND)
    }

    private val watch = object : Runnable {
        override fun run() {
            main.postDelayed(this, WATCH_MS)
            if (listener == null) return
            val quiet = SystemClock.uptimeMillis() - heardAt > PATIENCE_MS
            if (quiet) level = 0f
            if (quiet && source == Source.PHONE && note == null && !putAway) note = SILENT
        }
    }

    companion object {
        val REFUSED = Note("pulsr isn’t allowed the microphone. it’s a switch in settings", settings = true)
        private val TAKEN = Note("the microphone didn’t start. something else may be using it, like a call")
        private val SILENT = Note("nothing is coming through. is it playing?", Source.ROOM)
        private const val WATCH_MS = 1000L
        /** How far behind the newest the picture is to read, in seconds, to glide over the sound coming in lumps: the phone's own comes in small ones. */
        private const val PHONE_BEHIND = 0.015f
        private const val ROOM_BEHIND = 0.03f
        /** How long nothing is heard before it is worth saying so, and the peak under which it is nothing. */
        private const val PATIENCE_MS = 6000L
        private const val SILENCE = 0.0005f
        /** Half a second: what the page would be behind by is better lost. */
        private const val MOST_WAITING = 24000
    }
}

/** Brings samples of any rate to 48 kHz, going straight from each to the next, which is near enough for 64 bands. */
private class Stretch {
    private var at = 0.0
    private var last = 0f
    fun reset() {
        at = 0.0
        last = 0f
    }
    inline fun each(samples: FloatArray, many: Int, rate: Int, give: (Float) -> Unit) {
        if (rate == RATE) {
            for (n in 0 until many) give(samples[n])
            return
        }
        // `at` is how far the next one is past `last`, in samples as they came.
        for (n in 0 until many) {
            while (at < 1) {
                give(last + (samples[n] - last) * at.toFloat())
                at += rate.toDouble() / RATE
            }
            at -= 1.0
            last = samples[n]
        }
    }
    companion object { const val RATE = 48000 }
}

/** The phone's microphone, with as little done to it as the phone allows, made louder where the room is quiet. */
private class Room(private val context: Context, give: (FloatArray, Int, Int) -> Unit, ended: (Throwable) -> Unit) : Listener("room", give, ended) {
    @SuppressLint("MissingPermission")
    override fun listen() {
        val plain = (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED) == "true"
        val least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        val record = AudioRecord.Builder()
            .setAudioSource(if (plain) MediaRecorder.AudioSource.UNPROCESSED else MediaRecorder.AudioSource.VOICE_RECOGNITION)
            .setAudioFormat(AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_FLOAT).build())
            .setBufferSizeInBytes(max(least, RATE / 10 * 4))
            .build()
        try {
            record.startRecording()
            check(record.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "the microphone is taken" }
            Log.i(TAG, "microphone: ${record.sampleRate} Hz, ${if (plain) "as it is" else "voice recognition"}")
            val boost = Boost()
            val samples = FloatArray(RATE / 100)
            while (open) {
                val got = record.read(samples, 0, samples.size, AudioRecord.READ_BLOCKING)
                check(got >= 0) { "read gave $got" }
                val gain = boost.next(samples, got)
                for (n in 0 until got) samples[n] = (samples[n] * gain).coerceIn(-1f, 1f)
                hand(samples, got, RATE)
            }
        } finally { record.release() }
    }
    private companion object { const val RATE = 48000 }
}

/** Follows how loud the room is and brings it up to one level. Levels are in dB, times in seconds. */
private class Boost {
    private var level = -45.0
    private var peak = 0f
    fun next(data: FloatArray, count: Int): Float {
        var square = 0.0
        var loudest = 0f
        for (n in 0 until count) {
            square += data[n] * data[n]
            loudest = max(loudest, abs(data[n]))
        }
        val heard = 10 * log10(square / max(count, 1) + 1e-12)
        val span = count / 48000.0
        if (heard > QUIET) level += (heard - level) * (1 - exp(-span / if (heard > level) QUICK else SLOW))
        // The loudest lately, forgotten over a few seconds: the boost never takes it past full scale.
        peak = max(loudest, peak * exp(-span / SLOW).toFloat())
        return min(10.0.pow((AIM - level).coerceIn(0.0, MOST) / 20).toFloat(), max(0.95f / max(peak, 1e-6f), 1f))
    }
    private companion object {
        /** The level aimed at, the most added, and what counts as a silent room. */
        const val AIM = -16.0
        const val MOST = 45.0
        const val QUIET = -75.0
        /** How long it takes to follow the sound down and up. */
        const val SLOW = 3.0
        const val QUICK = 0.3
    }
}
