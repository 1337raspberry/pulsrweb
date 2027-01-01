package app.pulsrviz.pulsr

import android.media.audiofx.Visualizer
import android.util.Log
import java.util.concurrent.locks.LockSupport

/**
 * Everything the phone is playing, through the `Visualizer` on the whole output. Android gives that in snapshots of a
 * moment, 8 bits a sample and each block scaled up to its own peak, so they are asked for often enough to overlap,
 * joined up (`Joined`), and their loud and quiet put back (`Levels`).
 */
class Mix(give: (FloatArray, Int, Int) -> Unit, ended: (Throwable) -> Unit) : Listener("mix", give, ended) {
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
        val loud = Visualizer.MeasurementPeakRms()
        val now = ByteArray(visualizer.captureSize)
        val before = ByteArray(now.size)
        var freshAt = System.nanoTime()
        var saidAt = freshAt
        var asked = 0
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
                if (asked++ % READING_EVERY == 0 && visualizer.getMeasurementPeakRms(loud) != Visualizer.SUCCESS) loud.mRms = 0
                joined.take(at, now, loud.mRms / 100.0)
                now.copyInto(before)
                freshAt = at
            } else if (at - freshAt > QUIET_NS) {
                if (visualizer.getMeasurementPeakRms(loud) != Visualizer.SUCCESS) loud.mRms = -9600
                joined.quiet(at, loud.mRms / 100.0)
                freshAt = at
            }
            if (BuildConfig.DEBUG && at - saidAt > 5_000_000_000) {
                saidAt = at
                Log.i(TAG, "joined ${joined.joins}, broken ${joined.breaks}")
            }
            LockSupport.parkNanos(PAUSE_NS)
        }
    }

    private companion object {
        /** Between one snapshot and the next. */
        const val PAUSE_NS = 3_000_000L
        /** The loudness reading changes only once in a block of 40 ms, so not every snapshot asks for it. */
        const val READING_EVERY = 3
        /** With nothing fresh for this long, the sound has stopped. */
        const val QUIET_NS = 90_000_000L
        /** How many times in a row it may be refused, a fifth of a second apart. */
        const val MOST_REFUSED = 10
    }
}
