package com.lolaspeak.lolaspeak.services.pronunciation.offline

import kotlin.math.exp
import kotlin.math.ln

/**
 * Forced CTC alignment of a token sequence (each position is a set of acceptable model tokens) to frame
 * log-posteriors [T x V], row-major. Standard CTC lattice (blank, token, blank, ...) with Viterbi decoding.
 *
 * The word boundary `▁` counts as blank: the model writes it, not the blank, before the first word. With the blank
 * alone those frames look less like silence than like any sound, so the first sound was put on frame 0 and scored 0.
 */
object CtcAligner {

    /** First and last frame of every position, or null when the recording is too short to hold the sequence. */
    class Alignment(val first: IntArray, val last: IntArray)

    private const val NEG = -1e30f

    fun align(logProbs: FloatArray, frames: Int, vocab: Int, sequence: List<IntArray>): Alignment? {
        val n = sequence.size
        if (n == 0) return Alignment(IntArray(0), IntArray(0))
        val states = 2 * n + 1
        // emission[t][s]: blank or word boundary for even s, summed probability of the acceptable tokens for odd s
        val emission = FloatArray(frames * states)
        for (t in 0 until frames) {
            val row = t * vocab
            val none = exp(logProbs[row + ZipaTokens.BLANK].toDouble()) + exp(logProbs[row + ZipaTokens.BOUNDARY].toDouble())
            val silence = if (none <= 1e-30) NEG else ln(none).toFloat()
            for (s in 0 until states) {
                emission[t * states + s] = if (s % 2 == 0) {
                    silence
                } else {
                    var p = 0.0
                    for (id in sequence[s / 2]) p += exp(logProbs[row + id].toDouble())
                    if (p <= 1e-30) NEG else ln(p).toFloat()
                }
            }
        }
        // a repeated token needs a blank between its two positions
        val canSkip = BooleanArray(states) { s ->
            s >= 3 && s % 2 == 1 && sequence[s / 2][0] != sequence[s / 2 - 1][0]
        }
        var prev = FloatArray(states) { NEG }
        var cur = FloatArray(states) { NEG }
        val back = ByteArray(frames * states)
        prev[0] = emission[0]
        if (states > 1) prev[1] = emission[1]
        for (t in 1 until frames) {
            for (s in 0 until states) {
                var best = prev[s]
                var from: Byte = 0
                if (s >= 1 && prev[s - 1] > best) { best = prev[s - 1]; from = 1 }
                if (canSkip[s] && prev[s - 2] > best) { best = prev[s - 2]; from = 2 }
                cur[s] = if (best <= NEG) NEG else best + emission[t * states + s]
                back[t * states + s] = from
            }
            val tmp = prev; prev = cur; cur = tmp
        }
        var state = if (prev[states - 1] >= prev[states - 2]) states - 1 else states - 2
        if (prev[state] <= NEG) return null
        val first = IntArray(n) { -1 }
        val last = IntArray(n) { -1 }
        for (t in frames - 1 downTo 0) {
            if (state % 2 == 1) {
                val k = state / 2
                if (last[k] < 0) last[k] = t
                first[k] = t
            }
            state -= back[t * states + state].toInt()
        }
        return Alignment(first, last)
    }
}
