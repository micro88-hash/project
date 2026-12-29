package com.lolaspeak.parity

import com.lolaspeak.engine.onnx.OrtOnnxFactory
import com.lolaspeak.lolaspeak.services.offlinespeech.WavPcm
import com.lolaspeak.lolaspeak.services.pronunciation.offline.PronunciationCore
import com.lolaspeak.lolaspeak.services.pronunciation.offline.PronunciationScore
import com.lolaspeak.lolaspeak.services.pronunciation.offline.ZipaTokens
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.io.File
import kotlin.math.abs
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue

/**
 * Real recordings scored by the JVM build of the shared code with the ONNX Runtime that Android uses. The results are
 * the reference for the web build: tests/parity.test.mjs compares them with the Kotlin/JS build.
 * LOLA_PARITY_UPDATE=1 writes tests/parity/pronunciation.json again.
 */
class PronunciationParityTest {
    @Serializable
    data class Case(val wav: String, val transcription: String, val expected: PronunciationScore? = null)

    private val json = Json { prettyPrint = true; encodeDefaults = true }
    private val dir = File(System.getProperty("lola.parity"))
    private val models = File(System.getProperty("lola.content"), "pronunciada")

    @Test
    fun scoresAreTheReference() = runBlocking {
        val file = File(dir, "pronunciation.json")
        val cases = json.decodeFromString(ListSerializer(Case.serializer()), file.readText())
        val core = PronunciationCore(
            OrtOnnxFactory.open(File(models, PronunciationCore.MODEL_FILE).path, 4),
            ZipaTokens(File(models, PronunciationCore.TOKENS_FILE).readLines()),
        )
        val now = cases.map { c -> c.copy(expected = core.score(WavPcm.read(File(dir, c.wav).readBytes()).samples, c.transcription)) }
        for (c in now) println("${c.wav}: ${c.expected!!.pred} ${c.expected.charLevelsProbs}")
        if (System.getenv("LOLA_PARITY_UPDATE") == "1" || cases.any { it.expected == null }) {
            file.writeText(json.encodeToString(ListSerializer(Case.serializer()), now) + "\n")
            return@runBlocking
        }
        for ((was, isNow) in cases.zip(now)) {
            assertEquals(was.wav, was.expected!!.pred, isNow.expected!!.pred)
            val worst = was.expected.charLevelsProbs.zip(isNow.expected.charLevelsProbs).maxOf { (a, b) -> abs(a - b) }
            assertTrue("${was.wav}: a sound differs by $worst", worst <= 0.02f)
        }
    }
}
