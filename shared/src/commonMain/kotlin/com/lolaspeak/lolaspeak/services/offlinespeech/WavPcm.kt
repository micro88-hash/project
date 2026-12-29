package com.lolaspeak.lolaspeak.services.offlinespeech

/** Minimal RIFF/WAV reader and writer: PCM 16-bit (any channel count, mixed down to mono) <-> float samples. */
object WavPcm {

    class Audio(val samples: FloatArray, val sampleRate: Int)

    fun read(bytes: ByteArray): Audio {
        require(bytes.size >= 12 && tag(bytes, 0) == "RIFF" && tag(bytes, 8) == "WAVE") { "not a WAV file" }
        var pos = 12
        var channels = 1
        var sampleRate = 16_000
        var bitsPerSample = 16
        var format = 1
        while (pos + 8 <= bytes.size) {
            val id = tag(bytes, pos)
            val size = int(bytes, pos + 4)
            val body = pos + 8
            when (id) {
                "fmt " -> {
                    format = short(bytes, body) and 0xffff
                    channels = short(bytes, body + 2).coerceAtLeast(1)
                    sampleRate = int(bytes, body + 4)
                    bitsPerSample = short(bytes, body + 14)
                }
                "data" -> {
                    require(format == 1 || format == 0xFFFE) { "unsupported WAV format $format" }
                    require(bitsPerSample == 16) { "unsupported bits per sample $bitsPerSample" }
                    // streamed WAV files may have size 0 / -1 in the header: read to the end
                    val length = if (size <= 0 || body + size > bytes.size) bytes.size - body else size
                    val frames = length / (2 * channels)
                    val out = FloatArray(frames)
                    var p = body
                    for (i in 0 until frames) {
                        var sum = 0
                        for (c in 0 until channels) {
                            sum += short(bytes, p)
                            p += 2
                        }
                        out[i] = sum / (channels * 32768f)
                    }
                    return Audio(out, sampleRate)
                }
            }
            pos = body + size + (size and 1)
        }
        error("WAV file has no data chunk")
    }

    /** Mono PCM 16-bit WAV bytes of [samples] (-1..1). */
    fun write(samples: FloatArray, sampleRate: Int): ByteArray {
        val data = samples.size * 2
        val out = ByteArray(44 + data)
        fun text(at: Int, s: String) { for (i in s.indices) out[at + i] = s[i].code.toByte() }
        fun le(at: Int, value: Int, bytes: Int) { for (i in 0 until bytes) out[at + i] = (value ushr (8 * i)).toByte() }
        text(0, "RIFF"); le(4, 36 + data, 4); text(8, "WAVE")
        text(12, "fmt "); le(16, 16, 4); le(20, 1, 2); le(22, 1, 2)
        le(24, sampleRate, 4); le(28, sampleRate * 2, 4); le(32, 2, 2); le(34, 16, 2)
        text(36, "data"); le(40, data, 4)
        for (i in samples.indices) le(44 + 2 * i, (samples[i].coerceIn(-1f, 1f) * 32767f).toInt(), 2)
        return out
    }

    private fun tag(b: ByteArray, at: Int): String = buildString { for (i in 0 until 4) append((b[at + i].toInt() and 0xff).toChar()) }
    private fun short(b: ByteArray, at: Int): Int = ((b[at].toInt() and 0xff) or (b[at + 1].toInt() shl 8)).toShort().toInt()
    private fun int(b: ByteArray, at: Int): Int =
        (b[at].toInt() and 0xff) or ((b[at + 1].toInt() and 0xff) shl 8) or ((b[at + 2].toInt() and 0xff) shl 16) or (b[at + 3].toInt() shl 24)
}
