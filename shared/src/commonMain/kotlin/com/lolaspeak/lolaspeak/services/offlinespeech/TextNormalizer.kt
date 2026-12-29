package com.lolaspeak.lolaspeak.services.offlinespeech

/**
 * Prepares text for the lexicon based TTS: the lexicon has words only, so numbers are spelled out,
 * a few symbols become words and characters the voice can not say are dropped.
 */
object TextNormalizer {

    private val ones = arrayOf(
        "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
        "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
    )
    private val tens = arrayOf("", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")

    fun forTts(text: String): String {
        var s = text
            .replace('’', '\'').replace('‘', '\'')
            .replace('“', '"').replace('”', '"')
            .replace("&", " and ")
            .replace("%", " percent")
            .replace("$", " dollars ")
            .replace("@", " at ")
            .replace("+", " plus ")
        s = Regex("(\\d+)(st|nd|rd|th)\\b").replace(s) { it.groupValues[1] } // 1st -> 1
        s = Regex("\\d+").replace(s) { m -> m.value.toLongOrNull()?.let { spell(it) } ?: m.value }
        // keep letters, apostrophes and sentence punctuation (the model uses it for pauses)
        s = Regex("[^A-Za-z' .,!?;:\\-]").replace(s, " ")
        return Regex("\\s+").replace(s, " ").trim()
    }

    fun spell(n: Long): String = when {
        n < 0 -> "minus " + spell(-n)
        n < 20 -> ones[n.toInt()]
        n < 100 -> tens[(n / 10).toInt()] + if (n % 10 != 0L) " " + ones[(n % 10).toInt()] else ""
        n < 1_000 -> ones[(n / 100).toInt()] + " hundred" + if (n % 100 != 0L) " " + spell(n % 100) else ""
        n < 1_000_000 -> spell(n / 1_000) + " thousand" + if (n % 1_000 != 0L) " " + spell(n % 1_000) else ""
        n < 1_000_000_000 -> spell(n / 1_000_000) + " million" + if (n % 1_000_000 != 0L) " " + spell(n % 1_000_000) else ""
        else -> n.toString().map { ones[it - '0'] }.joinToString(" ")
    }
}
