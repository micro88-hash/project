package com.lolaspeak.lolaspeak.services.pronunciation.offline

/** The 127 tokens of the ZIPA phone recognizer (assets/pronunciada/zipa_tokens.txt): blank, `<sos/eos>`, `<unk>`, IPA symbols. */
class ZipaTokens(lines: List<String>) {

    val size: Int
    private val ids = HashMap<String, Int>()
    private val symbols: Array<String>

    init {
        val parsed = lines.filter { it.isNotBlank() }.map {
            val cut = it.trimEnd().lastIndexOf(' ')
            it.substring(0, cut) to it.substring(cut + 1).toInt()
        }
        size = parsed.maxOf { it.second } + 1
        symbols = Array(size) { "" }
        for ((symbol, id) in parsed) {
            symbols[id] = symbol
            ids[symbol] = id
        }
    }

    fun id(symbol: String): Int? = ids[symbol]

    fun symbol(id: Int): String = symbols[id]

    companion object {
        const val BLANK = 0
        const val BOUNDARY = 3   // `▁`, between words and before the first one
    }
}

/**
 * One character of a target IPA transcription, in the order the app indexes the server's `char_levels_probs`: every
 * character except the skipped symbols (`.`, stress marks, middle dot). [tokens] are the model tokens that count as
 * the character being said (empty when it cannot be scored); [attachTo] points at an earlier character whose score
 * a length / diacritic mark shares.
 */
class TargetChar(val char: Char, val tokens: IntArray, val attachTo: Int = -1) {
    val isSpace: Boolean get() = char == ' '
}

/**
 * Turns a phrase's IPA transcription (the same string the app sends to the pronunciation server) into the sequence
 * the offline scorer aligns the recording against.
 */
class IpaTarget(private val tokens: ZipaTokens) {

    /**
     * Lola's transcriptions use a broad American-English set that differs from what the phone recognizer writes:
     * `ɡ` (script g) is `g`, `e` is `ɛ`, the r-sounds are interchangeable, an unstressed `ə` is heard as `ʌ` / `ɐ`,
     * and a final or intervocalic `t` / `d` is often a flap or glottal stop. A character counts as said when any of
     * its tokens is heard. Real substitutions (a different vowel or consonant) are not in these sets.
     */
    private val alternatives: Map<Char, List<String>> = mapOf(
        'ɡ' to listOf("g"),
        'r' to listOf("ɹ", "r", "ɻ", "ɾ"),
        'ɹ' to listOf("ɹ", "r", "ɻ"),
        'ɚ' to listOf("ə", "ɹ", "ɻ", "˞", "ɜ"),
        'ɝ' to listOf("ɜ", "ɹ", "ɻ", "˞", "ə"),
        'ɾ' to listOf("ɾ", "t", "d", "r"),
        't' to listOf("t", "ɾ", "ʔ"),
        'd' to listOf("d", "ɾ"),
        'e' to listOf("e", "ɛ"),
        'ɛ' to listOf("ɛ", "e"),
        'æ' to listOf("æ", "a", "ɛ"),
        'a' to listOf("a", "ɑ", "æ"),
        'ɑ' to listOf("ɑ", "a", "ɒ"),
        'ɔ' to listOf("ɔ", "ɒ", "o"),
        'o' to listOf("o", "ɔ"),
        'ɒ' to listOf("ɒ", "ɑ", "ɔ"),
        'ə' to listOf("ə", "ɐ", "ʌ", "ɜ", "ɪ"),
        'ʌ' to listOf("ʌ", "ɐ", "ə"),
    )

    /** Marks that belong to the character before them: the model does not hear them as sounds of their own. */
    private val attached = setOf('ː', 'ˑ', '̬', '̃', '̩', '̥', '̪', '̚', 'ʰ', 'ʲ', 'ʷ', '˞')

    fun build(transcription: String): List<TargetChar> {
        val out = ArrayList<TargetChar>()
        for (c in transcription) {
            if (c in SKIP_SYMBOLS) continue
            val own = alternatives[c]?.mapNotNull { tokens.id(it) } ?: listOfNotNull(tokens.id(c.toString()))
            when {
                c == ' ' -> out.add(TargetChar(c, IntArray(0)))
                c in attached -> out.add(TargetChar(c, IntArray(0), attachTo = lastScorable(out)))
                c.isUpperCase() || own.isEmpty() -> out.add(TargetChar(c, IntArray(0)))  // not IPA (e.g. "<UNK>"): not scored
                else -> out.add(TargetChar(c, own.toIntArray()))
            }
        }
        return out
    }

    private fun lastScorable(chars: List<TargetChar>): Int = chars.indexOfLast { it.tokens.isNotEmpty() }

    companion object {
        /** The same symbols PronunciationServiceType.processRecognitionResult skips. */
        val SKIP_SYMBOLS = setOf('.', 'ˈ', 'ˌ', '·')
    }
}
