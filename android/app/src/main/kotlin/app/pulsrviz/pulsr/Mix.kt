package app.pulsrviz.pulsr

import android.content.Context
import android.media.audiofx.Visualizer
import android.util.Log
import androidx.core.content.edit
import java.util.concurrent.locks.LockSupport

/**
 * Everything the phone is playing, through the `Visualizer` on the whole output. Android gives that in snapshots of a
 * moment, 8 bits a sample and each block scaled up to its own peak, so they are asked for often enough to overlap,
 * joined up (`Joined`), and their loud and quiet put back (`Levels`).
 */
class Mix(context: Context, give: (FloatArray, Int, Int) -> Unit, ended: (Throwable) -> Unit) : Listener("mix", give, ended) {
    private val kept = context.getSharedPreferences("sound", Context.MODE_PRIVATE)

    override fun listen() {
        val visualizer = Visualizer(0)
        try {
            visualizer.enabled = false
            visualizer.captureSize = Visualizer.getCaptureSizeRange()[1]
            // "As played" follows the phone's volume, and at a low one the 8 bits round it all down to silence.
            visualizer.scalingMode = Visualizer.SCALING_MODE_NORMALIZED
            visualizer.measurementMode = Visualizer.MEASUREMENT_MODE_PEAK_RMS
            val enabled = visualizer.setEnabled(true)
            check(enabled == Visualizer.SUCCESS) { "setEnabled gave $enabled" }
            val rate = visualizer.samplingRate / 1000
            Log.i(TAG, "the phone's sound: ${visualizer.captureSize} samples at $rate Hz")
            read(visualizer, rate)
        } finally { visualizer.release() }
    }

    private fun read(visualizer: Visualizer, rate: Int) {
        val joined = Joined(rate.toDouble()) { x, count -> hand(FloatArray(count) { x[it].toFloat() }, count, rate) }
        // How this phone plays sound takes a few seconds to find, so it begins from what was found the last time.
        var size = kept.getInt("size", 0)
        var ahead = kept.getInt("ahead", -1)
        joined.begin(size, ahead)
        val loud = Visualizer.MeasurementPeakRms()
        val now = ByteArray(visualizer.captureSize)
        val before = ByteArray(now.size)
        var freshAt = System.nanoTime()
        var saidAt = freshAt
        var quiet = false
        var refused = 0
        while (open) {
            val got = visualizer.getWaveForm(now)
            val at = System.nanoTime()
            if (got != Visualizer.SUCCESS) {
                check(++refused < MOST_REFUSED) { "getWaveForm gave $got" }
                LockSupport.parkNanos(200_000_000)
                continue
            }
            refused = 0
            if (!now.contentEquals(before)) {
                val read = visualizer.getMeasurementPeakRms(loud) == Visualizer.SUCCESS
                joined.take(at, now, if (read) loud.mRms / 100.0 else Double.NaN)
                now.copyInto(before)
                freshAt = at
                quiet = false
            } else if (at - freshAt > if (quiet) STILL_NS else QUIET_NS) {
                quiet = true
                if (visualizer.getMeasurementPeakRms(loud) != Visualizer.SUCCESS) loud.mRms = -9600
                joined.quiet(at, loud.mRms / 100.0)
                freshAt = at
            }
            if (at - saidAt > 5_000_000_000) {
                saidAt = at
                if (joined.ahead() >= 0 && (joined.size() != size || joined.ahead() != ahead)) {
                    size = joined.size()
                    ahead = joined.ahead()
                    kept.edit { putInt("size", size).putInt("ahead", ahead) }
                }
                if (BuildConfig.DEBUG) Log.i(TAG, "joined ${joined.joins}, broken ${joined.breaks}, blocks of ${joined.size()}, read ${joined.ahead()} ahead")
            }
            LockSupport.parkNanos(PAUSE_NS)
        }
    }

    private companion object {
        /** Between one snapshot and the next. */
        const val PAUSE_NS = 3_000_000L
        /** With nothing fresh for this long, the sound has stopped. */
        const val QUIET_NS = 90_000_000L
        /** How much silence then goes in at a time. */
        const val STILL_NS = 10_000_000L
        /** How many times in a row it may be refused, a fifth of a second apart. */
        const val MOST_REFUSED = 10
    }
}
