package com.lolaspeak.lolaspeak.services.offlinespeech

import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff.Deletion
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff.Equal
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff.Insert
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff.Range
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff.Replace
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** The grammar compare server's response shape (same JSON field names as the app's GrammarResult). */
@Serializable
data class GrammarDiff(
    val similarity: Float,
    @SerialName("corrected_sentence") val correctedSentence: String,
    val inserts: List<Insert>,
    val deletions: List<Deletion>,
    val replaces: List<Replace>,
    val equals: List<Equal>,
    @SerialName("recognized_sentence_list") val recognizedSentenceList: List<String>,
    @SerialName("improved_sentence_list") val improvedSentenceList: List<String>,
    val nativeness: Nativeness?,
    @SerialName("goal_completed") val goalCompleted: Boolean?,
) {
    val isCorrectGrammar: Boolean get() = inserts.isEmpty() && deletions.isEmpty() && replaces.isEmpty()

    @Serializable
    data class Insert(@SerialName("recognized_insert_position") val recognizedInsertPosition: Int, val improved: Range)

    @Serializable
    data class Deletion(val recognized: Range)

    @Serializable
    data class Replace(val recognized: Range, val improved: Range)

    @Serializable
    data class Equal(val recognized: Range, val improved: Range)

    @Serializable
    data class Range(val start: Int, val end: Int, val length: Int)

    @Serializable
    data class Nativeness(
        val level: String?,
        @SerialName("native") val isNative: Boolean,
        @SerialName("native_phrase") val nativePhrase: String?,
        @SerialName("user_phrase") val userPhrase: String?,
    )
}

/**
 * Offline replacement of the grammar compare service (masha.app /compare): the server corrects
 * grammar with a language model, which is not available offline. Locally:
 *
 *  - with a target sentence (guided speaking): word level diff recognized -> target
 *    (equals / inserts / deletions / replaces in word indices, like the API) and a similarity score
 *  - free speaking (no target): the answer is taken as it is (no corrections, natural);
 *    the goal counts as reached for an answer of at least [GOAL_MIN_WORDS] words.
 */
object GrammarCompare {

    private const val GOAL_MIN_WORDS = 4

    fun compare(recognized: String, target: String?, withNativeness: Boolean, goalText: String?): GrammarDiff {
        val rec = words(recognized)
        val nativeness = if (withNativeness) {
            GrammarDiff.Nativeness(level = null, isNative = true, nativePhrase = null, userPhrase = recognized)
        } else null
        val goalCompleted = if (goalText.isNullOrBlank()) null else rec.size >= GOAL_MIN_WORDS

        if (target.isNullOrBlank()) {
            val all = Range(0, rec.size, rec.size)
            return GrammarDiff(
                similarity = 1f,
                correctedSentence = recognized,
                inserts = emptyList(),
                deletions = emptyList(),
                replaces = emptyList(),
                equals = if (rec.isEmpty()) emptyList() else listOf(Equal(all, all)),
                recognizedSentenceList = listOf(recognized),
                improvedSentenceList = listOf(recognized),
                nativeness = nativeness,
                goalCompleted = goalCompleted,
            )
        }

        val tgt = words(target)
        val a = rec.map(::norm)
        val b = tgt.map(::norm)
        val inserts = ArrayList<Insert>()
        val deletions = ArrayList<Deletion>()
        val replaces = ArrayList<Replace>()
        val equals = ArrayList<Equal>()
        for (op in opcodes(a, b)) {
            val r = Range(op.i1, op.i2, op.i2 - op.i1)
            val t = Range(op.j1, op.j2, op.j2 - op.j1)
            when (op.tag) {
                'e' -> equals += Equal(r, t)
                'r' -> replaces += Replace(r, t)
                'd' -> deletions += Deletion(r)
                'i' -> inserts += Insert(op.i1, t)
            }
        }
        val matched = equals.sumOf { it.recognized.length }
        val similarity = if (a.isEmpty() && b.isEmpty()) 1f else 2f * matched / (a.size + b.size)
        return GrammarDiff(
            similarity = similarity,
            correctedSentence = target,
            inserts = inserts,
            deletions = deletions,
            replaces = replaces,
            equals = equals,
            recognizedSentenceList = listOf(recognized),
            improvedSentenceList = listOf(target),
            nativeness = nativeness,
            goalCompleted = goalCompleted,
        )
    }

    /**
     * Grammar result from the offline tutor's correction ([corrected] = the learner's sentence fixed by the
     * grammar rules + T5 model, null when it is correct). Edits are the word diff recognized -> corrected.
     * With a [target] (guided speaking) the similarity still measures the meaning against the target sentence.
     */
    fun fromCorrection(
        recognized: String,
        corrected: String?,
        natural: String?,
        target: String?,
        withNativeness: Boolean,
        goalText: String?,
    ): GrammarDiff {
        val base = if (corrected.isNullOrBlank() || corrected.trim() == recognized.trim()) {
            compare(recognized, null, false, null)
        } else {
            compare(recognized, corrected, false, null)
        }
        val similarity = if (target.isNullOrBlank()) base.similarity else compare(recognized, target, false, null).similarity
        val rec = words(recognized)
        val nativeness = if (withNativeness) {
            val better = natural?.takeIf { it.isNotBlank() && it.trim() != recognized.trim() } ?: corrected
            GrammarDiff.Nativeness(
                level = null,
                isNative = base.isCorrectGrammar,
                nativePhrase = if (base.isCorrectGrammar) null else better,
                userPhrase = recognized,
            )
        } else null
        return base.copy(
            similarity = similarity,
            nativeness = nativeness,
            goalCompleted = if (goalText.isNullOrBlank()) null else rec.size >= GOAL_MIN_WORDS,
        )
    }

    private fun words(s: String) = s.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    private fun norm(w: String) = w.lowercase().replace('’', '\'').trim { !it.isLetterOrDigit() && it != '\'' }

    private class Op(val tag: Char, val i1: Int, val i2: Int, val j1: Int, val j2: Int)

    /** difflib-like opcodes from a longest common subsequence alignment. */
    private fun opcodes(a: List<String>, b: List<String>): List<Op> {
        val n = a.size
        val m = b.size
        val lcs = Array(n + 1) { IntArray(m + 1) }
        for (i in n - 1 downTo 0) for (j in m - 1 downTo 0) {
            lcs[i][j] = if (a[i] == b[j]) lcs[i + 1][j + 1] + 1 else maxOf(lcs[i + 1][j], lcs[i][j + 1])
        }
        val matches = ArrayList<Pair<Int, Int>>()
        var i = 0
        var j = 0
        while (i < n && j < m) {
            when {
                a[i] == b[j] -> { matches += i to j; i++; j++ }
                lcs[i + 1][j] >= lcs[i][j + 1] -> i++
                else -> j++
            }
        }
        val ops = ArrayList<Op>()
        var pi = 0
        var pj = 0
        fun gap(ei: Int, ej: Int) {
            when {
                pi < ei && pj < ej -> ops += Op('r', pi, ei, pj, ej)
                pi < ei -> ops += Op('d', pi, ei, pj, pj)
                pj < ej -> ops += Op('i', pi, pi, pj, ej)
            }
        }
        var k = 0
        while (k < matches.size) {
            val (si, sj) = matches[k]
            gap(si, sj)
            var len = 1
            while (k + len < matches.size && matches[k + len].first == si + len && matches[k + len].second == sj + len) len++
            ops += Op('e', si, si + len, sj, sj + len)
            pi = si + len
            pj = sj + len
            k += len
        }
        gap(n, m)
        return ops
    }
}
