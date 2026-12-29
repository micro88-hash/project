package com.lolaspeak.lolaspeak.services.pronunciation.offline

import com.lolaspeak.engine.onnx.OnnxSession
import com.lolaspeak.engine.onnx.Tensor
import com.lolaspeak.lolaspeak.services.offlinespeech.AudioLevel
import com.lolaspeak.lolaspeak.services.offlinespeech.SilencePadding
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** The pronunciation server's response shape (same JSON field names). */
@Serializable
data class PronunciationScore(
    @SerialName("char_levels_probs") val charLevelsProbs: List<Float>,
    @SerialName("chars_per_second") val charsPerSecond: Float,
    val fluency: Float,
    val intonation: Float,
    val pred: String,
    val result: List<ScoredWord>,
)

@Serializable
data class ScoredWord(val word: String, val probs: List<ScoredSound>)

@Serializable
data class ScoredSound(val prob: Double, val symb: String)

/**
 * The platform-free part of offline pronunciation scoring, shared by Android, web and PC: silence padding, features,
 * the ZIPA acoustic model ([session]), forced alignment to the phrase's IPA and calibration.
 * OfflinePronunciationScorer (Android) and PronunciationScorerJs (web, PC) load the model and call [score].
 */
class PronunciationCore(private val session: OnnxSession, private val tokens: ZipaTokens) {

    private val target = IpaTarget(tokens)

    /** Scores 16 kHz mono [samples] (not padded) against the IPA [transcription]. */
    suspend fun score(samples: FloatArray, transcription: String): PronunciationScore {
        val chars = target.build(transcription)

        val features = frames(SilencePadding.pad(AudioLevel.normalize(samples), KaldiFbank.SAMPLE_RATE, SilencePadding.SCORER_TRAIL_SECONDS))
        val frameCount = features.size / KaldiFbank.NUM_BINS
        val out = session.run(
            mapOf(
                "x" to Tensor.ofFloats(features, 1, frameCount.toLong(), KaldiFbank.NUM_BINS.toLong()),
                "x_lens" to Tensor.ofLongs(longArrayOf(frameCount.toLong()), 1),
            ),
        )
        val outFrames = out.shape[1].toInt()
        val vocab = out.shape[2].toInt()
        val logProbs = out.floats!!

        // what the model heard, without the text (greedy CTC)
        val heard = greedy(logProbs, outFrames, vocab)

        val scorable = chars.indices.filter { chars[it].tokens.isNotEmpty() }
        val alignment = CtcAligner.align(logProbs, outFrames, vocab, scorable.map { chars[it].tokens })
        val scores = FloatArray(chars.size)
        var firstFrame = -1
        var lastFrame = -1
        val pauses = ArrayList<Float>()
        if (alignment != null) {
            for ((k, ci) in scorable.withIndex()) {
                val from = max(0, alignment.first[k] - 1)
                val to = min(outFrames - 1, alignment.last[k] + 1)
                var peak = 0f
                for (t in from..to) {
                    var p = 0f
                    for (id in chars[ci].tokens) p += exp(logProbs[t * vocab + id])
                    if (p > peak) peak = p
                }
                scores[ci] = calibrate(min(peak, 1f))
                if (k == 0) firstFrame = alignment.first[0]
                if (k == scorable.size - 1) lastFrame = alignment.last[k]
                if (k > 0) {
                    val gap = (alignment.first[k] - alignment.last[k - 1]) * FRAME_SECONDS
                    if (gap >= PAUSE_SECONDS) pauses.add(gap)
                }
            }
        }
        for ((i, c) in chars.withIndex()) {
            when {
                c.isSpace || (c.tokens.isEmpty() && c.attachTo < 0) -> scores[i] = if (alignment == null && !c.isSpace) 0f else 1f
                c.attachTo >= 0 -> scores[i] = scores[c.attachTo]
            }
        }

        val speechSeconds = if (firstFrame >= 0) max((lastFrame - firstFrame + 1) * FRAME_SECONDS, FRAME_SECONDS) else 0f
        val fluency = if (speechSeconds > 0f) (1f - pauses.sum() / speechSeconds).coerceIn(0f, 1f) else 0f
        val charsPerSecond = if (speechSeconds > 0f) scorable.size / speechSeconds else 0f

        return PronunciationScore(
            charLevelsProbs = scores.toList(),
            charsPerSecond = charsPerSecond,
            fluency = fluency,
            intonation = 0f,
            pred = heard,
            result = wordResults(chars, scores),
        )
    }

    /** Features, padded with silence up to the model's minimum length. */
    private fun frames(samples: FloatArray): FloatArray {
        val features = KaldiFbank.compute(samples)
        val have = features.size / KaldiFbank.NUM_BINS
        if (have >= MIN_FRAMES) return features
        val padded = FloatArray(MIN_FRAMES * KaldiFbank.NUM_BINS) { KaldiFbank.SILENCE_VALUE }
        features.copyInto(padded)
        return padded
    }

    /**
     * Maps the model's peak posterior of the expected sound to the 0..1 value the app's sensitivity thresholds use.
     * The app counts exactly 0 as "wrong" and anything between 0 and the threshold as half right, like the server's
     * rounded output, so a sound the model did not hear at all (below 5 %) is exactly 0 and the rest has two decimals.
     */
    fun calibrate(peak: Float): Float {
        val rounded = (peak * 100f).roundToInt() / 100f
        return if (rounded < ABSENT_BELOW) 0f else rounded
    }

    private fun wordResults(chars: List<TargetChar>, scores: FloatArray): List<ScoredWord> {
        val words = ArrayList<ScoredWord>()
        var current = ArrayList<ScoredSound>()
        val flush = {
            if (current.isNotEmpty()) {
                words.add(ScoredWord(current.joinToString("") { it.symb }, current))
                current = ArrayList()
            }
        }
        for ((i, c) in chars.withIndex()) {
            if (c.isSpace) flush() else current.add(ScoredSound(scores[i].toDouble(), c.char.toString()))
        }
        flush()
        return words
    }

    /** Greedy CTC decoding: best token per frame, repeats and blanks dropped. */
    private fun greedy(logProbs: FloatArray, frames: Int, vocab: Int): String {
        val sb = StringBuilder()
        var previous = -1
        for (t in 0 until frames) {
            var best = 0
            var bestValue = Float.NEGATIVE_INFINITY
            for (v in 0 until vocab) {
                val value = logProbs[t * vocab + v]
                if (value > bestValue) { bestValue = value; best = v }
            }
            if (best != previous && best != ZipaTokens.BLANK) {
                val symbol = tokens.symbol(best)
                if (best > 2) sb.append(if (symbol == "▁") " " else symbol)
            }
            previous = best
        }
        return sb.toString().trim()
    }

    companion object {
        const val MODEL_FILE = "model.q4.onnx"
        const val TOKENS_FILE = "zipa_tokens.txt"
        private const val MIN_FRAMES = 9           // the model needs at least 9 feature frames
        private const val FRAME_SECONDS = 0.02f     // one output frame = 20 ms
        private const val PAUSE_SECONDS = 0.35f     // a gap this long between two sounds is a pause
        private const val ABSENT_BELOW = 0.05f      // a sound the model did not hear at all
    }
}
