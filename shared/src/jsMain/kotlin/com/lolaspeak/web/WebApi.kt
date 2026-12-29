@file:OptIn(ExperimentalJsExport::class, DelicateCoroutinesApi::class)

package com.lolaspeak.web

import com.lolaspeak.engine.bridge.EngineConfig
import com.lolaspeak.engine.bridge.EngineHost
import com.lolaspeak.engine.bridge.EngineProtocol
import com.lolaspeak.engine.bridge.VectorCacheStore
import com.lolaspeak.engine.content.ContentBundle
import com.lolaspeak.engine.dialogue.LearnerContext
import com.lolaspeak.engine.dialogue.SessionParams
import com.lolaspeak.engine.dialogue.SessionState
import com.lolaspeak.engine.dialogue.TurnResult
import com.lolaspeak.engine.grammar.GrammarCorrection
import com.lolaspeak.engine.platform.Platform
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorContentBuilder
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorCustomFile
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorTables
import com.lolaspeak.lolaspeak.services.offlinespeech.AudioLevel
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarCompare
import com.lolaspeak.lolaspeak.services.offlinespeech.GrammarDiff
import com.lolaspeak.lolaspeak.services.offlinespeech.OfflineHint
import com.lolaspeak.lolaspeak.services.offlinespeech.SilencePadding
import com.lolaspeak.lolaspeak.services.offlinespeech.TextNormalizer
import com.lolaspeak.lolaspeak.services.offlinespeech.WavPcm
import com.lolaspeak.lolaspeak.services.pronunciation.offline.PronunciationCore
import com.lolaspeak.lolaspeak.services.pronunciation.offline.PronunciationScore
import com.lolaspeak.lolaspeak.services.pronunciation.offline.ZipaTokens
import kotlin.js.Promise
import kotlinx.coroutines.DelicateCoroutinesApi
import kotlinx.coroutines.GlobalScope
import kotlinx.coroutines.promise
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import org.khronos.webgl.Float32Array
import org.khronos.webgl.Int8Array

private val json = EngineProtocol.json
private fun Float32Array.toFloats(): FloatArray = unsafeCast<FloatArray>()
private fun FloatArray.toJs(): Float32Array = unsafeCast<Float32Array>()
private fun Int8Array.toBytes(): ByteArray = unsafeCast<ByteArray>()
private fun ByteArray.toJs(): Int8Array = unsafeCast<Int8Array>()

/** One reply of the tutor, as the app's OfflineTutor.Turn. */
@Serializable
private class TurnJson(val text: String, val state: String, val correction: GrammarCorrection?, val ended: Boolean)

/** The AI Speaking tutor engine and grammar checker. Calls are queued: one runs at a time. */
@JsExport
class TutorEngineJs(private val onnx: OnnxFactoryJs) {
    private val mutex = Mutex()
    private var host: EngineHost? = null
    private var newVectors: ByteArray? = null

    /** Gives the engine a small file (vocab.txt, gec_spiece.tsv) under the path it will ask for. */
    fun putFile(path: String, bytes: Int8Array) = Platform.put(path, bytes.toBytes())

    /**
     * Loads content (TutorTables JSON), custom content files (JSON array of file texts; a bad one is skipped) and the
     * models of [modelsDir]. [vectors] is the saved sentence-vector cache or null. Resolves to the EngineInfo JSON.
     */
    fun init(tablesJson: String, customFilesJson: String, modelsDir: String, threads: Int, vectors: Int8Array?): Promise<String> =
        GlobalScope.promise {
            mutex.withLock {
                val tables = json.decodeFromString(TutorTables.serializer(), tablesJson)
                val custom = json.decodeFromString(ListSerializer(String.serializer()), customFilesJson)
                    .mapNotNull { runCatching { ContentBundle.json.decodeFromString(TutorCustomFile.serializer(), it) }.getOrNull() }
                val content = TutorContentBuilder.build(tables, custom)
                EngineHost.implementation = "kotlin-js"
                val cache = object : VectorCacheStore {
                    override fun read(modelId: String): ByteArray? = vectors?.toBytes()
                    override fun write(modelId: String, bytes: ByteArray) { newVectors = bytes }
                }
                val config = EngineConfig(contentDir = "", modelsDir = modelsDir, cacheDir = "", threads = threads)
                val h = EngineHost.create(JsOnnxFactory(onnx), config, content, cache)
                host = h
                h.infoJson()
            }
        }

    /** The vector cache to save when [init] computed new vectors, else null. */
    fun takeNewVectors(): Int8Array? = newVectors?.toJs().also { newVectors = null }

    fun hasScenario(scenarioId: String): Boolean = engine().content.scenarioById.containsKey(scenarioId)

    fun scenarioTopic(scenarioId: String): String = engine().content.scenarioTopic[scenarioId] ?: "free"

    /** [paramsJson]: SessionParams, [contextJson]: LearnerContext. Resolves to {text, state, correction, ended}. */
    fun start(paramsJson: String, contextJson: String): Promise<String> = GlobalScope.promise {
        mutex.withLock {
            engine().startSession(json.decodeFromString(SessionParams.serializer(), paramsJson), context(contextJson)).toJson()
        }
    }

    fun turn(stateJson: String, learnerText: String, contextJson: String): Promise<String> = GlobalScope.promise {
        mutex.withLock { engine().respond(SessionState.fromJson(stateJson), learnerText, context(contextJson)).toJson() }
    }

    /** Grammar check of one sentence (rules + T5 model). Resolves to a GrammarCorrection JSON, or null when it is correct. */
    fun checkGrammar(text: String, contextJson: String): Promise<String?> = GlobalScope.promise {
        mutex.withLock { engine().checkGrammar(text, context(contextJson))?.let { json.encodeToString(GrammarCorrection.serializer(), it) } }
    }

    fun close() { host?.close(); host = null }

    private fun engine() = (host ?: error("tutor engine is not loaded")).engine
    private fun context(s: String) = json.decodeFromString(LearnerContext.serializer(), s)
    private fun TurnResult.toJson() =
        json.encodeToString(TurnJson.serializer(), TurnJson(message.text, state.toJson(), correction, ended))
}

/** Offline pronunciation scoring (ZIPA). Resolves to the pronunciation server's response JSON. */
@JsExport
class PronunciationScorerJs(private val onnx: OnnxFactoryJs) {
    private val mutex = Mutex()
    private var core: PronunciationCore? = null

    fun init(modelPath: String, tokensText: String, threads: Int): Promise<Unit> = GlobalScope.promise {
        mutex.withLock {
            if (core == null) core = PronunciationCore(JsOnnxFactory(onnx).open(modelPath, threads), ZipaTokens(tokensText.lines()))
        }
    }

    /** [pcm]: 16 kHz mono, as recorded (the silence is added here). [transcription]: the phrase's IPA. */
    fun score(pcm: Float32Array, transcription: String): Promise<String> = GlobalScope.promise {
        mutex.withLock {
            val c = core ?: error("pronunciation model is not loaded")
            json.encodeToString(PronunciationScore.serializer(), c.score(pcm.toFloats(), transcription))
        }
    }
}

/** The small pure helpers of the speech code. */
@JsExport
object SpeechText {
    fun forTts(text: String): String = TextNormalizer.forTts(text)

    fun hint(message: String, task: String): String = OfflineHint.generate(message, task)

    /** The recording as the recognizer gets it: normalized level, 0.4 s silence before and 0.3 s after. */
    fun prepareForAsr(pcm: Float32Array, sampleRate: Int): Float32Array =
        SilencePadding.pad(AudioLevel.normalize(pcm.toFloats()), sampleRate, SilencePadding.ASR_TRAIL_SECONDS).toJs()

    fun wavEncode(pcm: Float32Array, sampleRate: Int): Int8Array = WavPcm.write(pcm.toFloats(), sampleRate).toJs()

    fun wavSamples(bytes: Int8Array): Float32Array = WavPcm.read(bytes.toBytes()).samples.toJs()

    fun wavSampleRate(bytes: Int8Array): Int = WavPcm.read(bytes.toBytes()).sampleRate

    /** GrammarResult JSON: word diff recognized -> target. */
    fun compare(recognized: String, target: String?, withNativeness: Boolean, goalText: String?): String =
        encode(GrammarCompare.compare(recognized, target, withNativeness, goalText))

    /** GrammarResult JSON from the tutor's correction. */
    fun compareCorrection(recognized: String, corrected: String?, natural: String?, target: String?, withNativeness: Boolean, goalText: String?): String =
        encode(GrammarCompare.fromCorrection(recognized, corrected, natural, target, withNativeness, goalText))

    private fun encode(d: GrammarDiff) = json.encodeToString(GrammarDiff.serializer(), d)
}
