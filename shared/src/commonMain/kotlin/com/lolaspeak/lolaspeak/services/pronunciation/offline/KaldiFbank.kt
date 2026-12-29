package com.lolaspeak.lolaspeak.services.pronunciation.offline

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin

/**
 * 80-bin log-mel filterbank features for the ZIPA phone recognizer, the same as Pronunciada's
 * `pronunciada.audio.fbank` (kaldi-native-fbank `OnlineFbank`): 16 kHz audio in [-1, 1], 25 ms Povey window,
 * 10 ms shift, remove DC offset, pre-emphasis 0.97, no dither, `snip_edges = false`, FFT size 512, power spectrum,
 * mel 20 Hz .. 7600 Hz, natural log with an epsilon floor.
 *
 * With `snip_edges = false` an utterance of N samples gives (N + 80) / 160 frames; frame i is centred on sample
 * 160 i + 80 and the signal is mirrored at both ends.
 */
object KaldiFbank {

    const val SAMPLE_RATE = 16_000
    const val NUM_BINS = 80

    private const val FRAME_LENGTH = 400
    private const val FRAME_SHIFT = 160
    private const val FFT_SIZE = 512
    private const val PREEMPHASIS = 0.97
    private const val LOW_FREQ = 20.0
    private const val HIGH_FREQ = SAMPLE_RATE / 2 - 400.0
    private const val LOG_FLOOR = 1.1920929e-7  // Float epsilon, as in Kaldi

    /** log(epsilon): the value of a digital-silence frame. */
    val SILENCE_VALUE: Float = ln(LOG_FLOOR).toFloat()

    private val window = DoubleArray(FRAME_LENGTH) { i ->
        (0.5 - 0.5 * cos(2.0 * PI * i / (FRAME_LENGTH - 1))).pow(0.85)  // Povey
    }

    private class MelBin(val first: Int, val weights: DoubleArray)

    private val melBins: List<MelBin> = buildMelBins()

    private val cosTable = DoubleArray(FFT_SIZE / 2) { cos(2.0 * PI * it / FFT_SIZE) }
    private val sinTable = DoubleArray(FFT_SIZE / 2) { -sin(2.0 * PI * it / FFT_SIZE) }

    private fun mel(freq: Double) = 1127.0 * ln(1.0 + freq / 700.0)

    private fun buildMelBins(): List<MelBin> {
        val fftBins = FFT_SIZE / 2  // the Nyquist bin is not used
        val binWidth = SAMPLE_RATE.toDouble() / FFT_SIZE
        val melLow = mel(LOW_FREQ)
        val melHigh = mel(HIGH_FREQ)
        val delta = (melHigh - melLow) / (NUM_BINS + 1)
        return (0 until NUM_BINS).map { b ->
            val left = melLow + b * delta
            val center = melLow + (b + 1) * delta
            val right = melLow + (b + 2) * delta
            val weights = DoubleArray(fftBins)
            var first = -1
            var last = -1
            for (i in 0 until fftBins) {
                val m = mel(binWidth * i)
                if (m > left && m < right) {
                    weights[i] = if (m <= center) (m - left) / (center - left) else (right - m) / (right - center)
                    if (first < 0) first = i
                    last = i
                }
            }
            MelBin(first.coerceAtLeast(0), weights.copyOfRange(first.coerceAtLeast(0), last + 1))
        }
    }

    fun numFrames(numSamples: Int): Int = (numSamples + FRAME_SHIFT / 2) / FRAME_SHIFT

    /** Features as one row-major array of `numFrames * 80` floats. */
    fun compute(samples: FloatArray): FloatArray {
        val frames = numFrames(samples.size)
        val out = FloatArray(frames * NUM_BINS)
        if (frames == 0) return out
        val frame = DoubleArray(FRAME_LENGTH)
        val re = DoubleArray(FFT_SIZE)
        val im = DoubleArray(FFT_SIZE)
        val power = DoubleArray(FFT_SIZE / 2)
        val n = samples.size
        for (f in 0 until frames) {
            val start = f * FRAME_SHIFT + FRAME_SHIFT / 2 - FRAME_LENGTH / 2
            var sum = 0.0
            for (s in 0 until FRAME_LENGTH) {
                var p = start + s
                while (p < 0 || p >= n) p = if (p < 0) -p - 1 else 2 * n - 1 - p  // mirror at the edges
                frame[s] = samples[p].toDouble()
                sum += frame[s]
            }
            val mean = sum / FRAME_LENGTH
            for (s in 0 until FRAME_LENGTH) frame[s] -= mean
            for (s in FRAME_LENGTH - 1 downTo 1) frame[s] -= PREEMPHASIS * frame[s - 1]
            frame[0] -= PREEMPHASIS * frame[0]
            for (s in 0 until FFT_SIZE) {
                re[s] = if (s < FRAME_LENGTH) frame[s] * window[s] else 0.0
                im[s] = 0.0
            }
            fft(re, im)
            for (k in power.indices) power[k] = re[k] * re[k] + im[k] * im[k]
            for (b in 0 until NUM_BINS) {
                val bin = melBins[b]
                var energy = 0.0
                for (i in bin.weights.indices) energy += bin.weights[i] * power[bin.first + i]
                out[f * NUM_BINS + b] = ln(max(energy, LOG_FLOOR)).toFloat()
            }
        }
        return out
    }

    /** In-place radix-2 FFT of size [FFT_SIZE]. */
    private fun fft(re: DoubleArray, im: DoubleArray) {
        val n = FFT_SIZE
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j xor bit
            if (i < j) {
                val tr = re[i]; re[i] = re[j]; re[j] = tr
                val ti = im[i]; im[i] = im[j]; im[j] = ti
            }
        }
        var len = 2
        while (len <= n) {
            val half = len / 2
            val step = n / len
            var i = 0
            while (i < n) {
                for (k in 0 until half) {
                    val wr = cosTable[k * step]
                    val wi = sinTable[k * step]
                    val a = i + k
                    val b = a + half
                    val xr = re[b] * wr - im[b] * wi
                    val xi = re[b] * wi + im[b] * wr
                    re[b] = re[a] - xr
                    im[b] = im[a] - xi
                    re[a] += xr
                    im[a] += xi
                }
                i += len
            }
            len = len shl 1
        }
    }
}
