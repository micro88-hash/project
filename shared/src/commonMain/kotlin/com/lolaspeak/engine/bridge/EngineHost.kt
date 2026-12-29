package com.lolaspeak.engine.bridge

import com.lolaspeak.engine.content.ContentBundle
import com.lolaspeak.engine.content.ContentSource
import com.lolaspeak.engine.conversation.ConversationEngine
import com.lolaspeak.engine.embeddings.CachingEncoder
import com.lolaspeak.engine.embeddings.EmbeddingStore
import com.lolaspeak.engine.embeddings.InMemoryEmbeddingStore
import com.lolaspeak.engine.embeddings.LayeredEmbeddingStore
import com.lolaspeak.engine.embeddings.LexicalSentenceEncoder
import com.lolaspeak.engine.embeddings.OnnxSentenceEncoder
import com.lolaspeak.engine.embeddings.SentenceEncoder
import com.lolaspeak.engine.embeddings.StaticEmbeddingFile
import com.lolaspeak.engine.grammar.GrammarModel
import com.lolaspeak.engine.grammar.OnnxT5GrammarModel
import com.lolaspeak.engine.nlp.Lexicon
import com.lolaspeak.engine.nlp.Morphology
import com.lolaspeak.engine.onnx.OnnxFactory
import com.lolaspeak.engine.platform.Platform
import com.lolaspeak.engine.platform.joinPath

/**
 * The engine behind the JSON protocol ([EngineProtocol]): what libengine.so exposes over JNI.
 *
 * Loads content from [EngineConfig.contentDir], the optional ONNX models from
 * [EngineConfig.modelsDir], and keeps sentence vectors computed on first launch in
 * [EngineConfig.cacheDir] so later launches start fast.
 */
class EngineHost private constructor(val engine: ConversationEngine, val info: EngineInfo) : AutoCloseable {

    fun infoJson(): String = EngineProtocol.json.encodeToString(EngineInfo.serializer(), info)

    suspend fun start(requestJson: String): String = respond {
        val r = EngineProtocol.json.decodeFromString(StartRequest.serializer(), requestJson)
        engine.startSession(r.params, r.ctx)
    }

    suspend fun respond(requestJson: String): String = respond {
        val r = EngineProtocol.json.decodeFromString(RespondRequest.serializer(), requestJson)
        engine.respond(r.state, r.text, r.ctx)
    }

    private inline fun respond(block: () -> com.lolaspeak.engine.dialogue.TurnResult): String {
        val response = try {
            EngineResponse(result = block())
        } catch (t: Throwable) {
            EngineResponse(error = t.toString())
        }
        return EngineProtocol.json.encodeToString(EngineResponse.serializer(), response)
    }

    override fun close() {
        engine.encoder?.close()
        engine.grammarModel?.close()
    }

    companion object {
        /** Set by the platform entry point: "kotlin-native" in libengine.so, "kotlin-jvm" in tests. */
        var implementation = "kotlin-android"
        const val CACHE_FILE = "embeddings_cache.lse"
        const val STATIC_FILE = "static_embeddings.lse"

        suspend fun create(onnx: OnnxFactory, configJson: String): EngineHost = create(onnx, EngineProtocol.json.decodeFromString(EngineConfig.serializer(), configJson))

        /** Content from the JSON files in [EngineConfig.contentDir], vector cache in [EngineConfig.cacheDir]. */
        suspend fun create(onnx: OnnxFactory, config: EngineConfig): EngineHost {
            val content = ContentBundle.load(ContentSource { Platform.readText(joinPath(config.contentDir, it)) }, root = ".")
            return create(onnx, config, content, FileVectorCacheStore(joinPath(config.cacheDir, CACHE_FILE)))
        }

        /**
         * LolaSpeak: content already loaded (e.g. from database tables) and a vector cache kept wherever
         * [vectorCache] stores it (e.g. a database blob). [EngineConfig.contentDir] / cacheDir are not used.
         */
        suspend fun create(onnx: OnnxFactory, config: EngineConfig, content: ContentBundle, vectorCache: VectorCacheStore): EngineHost {
            val t0 = Platform.millis()
            val problems = content.validate()
            val models = config.modelsDir
            fun model(name: String) = joinPath(models, name)

            var grammarError: String? = null
            val grammar: GrammarModel? = if (!config.grammarModel) null else try {
                val vocab = readLines(model(OnnxT5GrammarModel.VOCAB_FILE))
                OnnxT5GrammarModel.fromFiles(
                    onnx, model(OnnxT5GrammarModel.ENCODER_FILE), model(OnnxT5GrammarModel.DECODER_FILE), vocab, config.threads,
                ).also { runCatching { it.correct("I like to swimming") } } // warm-up
            } catch (t: Throwable) {
                grammarError = t.toString(); null
            }

            var semanticError: String? = null
            var precomputed = 0
            var computed = 0
            val encoder: SentenceEncoder = try {
                if (!config.semanticModel) error("disabled")
                val sentences = OnnxSentenceEncoder.fromFile(onnx, model(MODEL_FILE), readLines(model(VOCAB_FILE)), config.threads)
                val shipped = Platform.readBytes(model(STATIC_FILE))?.let { StaticEmbeddingFile.decode(it, sentences.modelId) }
                val cached = if (shipped == null) vectorCache.read(sentences.modelId)?.let { StaticEmbeddingFile.decode(it, sentences.modelId) } else null
                val readOnly = shipped ?: cached ?: InMemoryEmbeddingStore()
                val writable = InMemoryEmbeddingStore()
                precomputed = readOnly.size
                LazyCache(CachingEncoder(sentences, LayeredEmbeddingStore(readOnly, writable)), readOnly, writable, vectorCache, shipped == null)
            } catch (t: Throwable) {
                semanticError = t.toString()
                val lexicon = Lexicon(content.lexicon)
                LexicalSentenceEncoder(lexicon, Morphology(lexicon))
            }
            val engine = ConversationEngine.create(content, encoder, grammar) // encodes any missing static texts
            if (encoder is LazyCache) computed = encoder.persist()
            val info = EngineInfo(
                implementation = implementation, semantic = encoder is LazyCache, loadMillis = Platform.millis() - t0,
                precomputedVectors = precomputed, computedVectors = computed, grammarModel = grammar?.modelId,
                contentProblems = problems, semanticError = semanticError, grammarError = grammarError,
            )
            return EngineHost(engine, info)
        }

        /** Lines of a text file, without the empty element after a final newline. */
        fun readLines(path: String): List<String> = Platform.readText(path).lines().let { if (it.lastOrNull() == "") it.dropLast(1) else it }

        const val MODEL_FILE = "minilm_l6_v2_qint8.onnx"
        const val VOCAB_FILE = "vocab.txt"
    }

    /** Caching encoder that can save vectors computed on this launch. */
    private class LazyCache(
        val delegate: CachingEncoder,
        private val readOnly: InMemoryEmbeddingStore,
        private val writable: InMemoryEmbeddingStore,
        private val store: VectorCacheStore,
        private val save: Boolean,
    ) : SentenceEncoder by delegate {
        /** True while the engine encodes its static texts (intent examples, topics) at load time. */
        private var recording = true

        override suspend fun encode(text: String): FloatArray {
            val vector = delegate.encode(text)
            if (recording) {
                val key = EmbeddingStore.key(delegate.modelId, text)
                if (readOnly.get(key) == null && writable.get(key) == null) writable.putAll(mapOf(key to vector))
            }
            return vector
        }

        fun persist(): Int {
            recording = false
            val computed = writable.size
            if (save && computed > 0) store.write(delegate.modelId, StaticEmbeddingFile.encode(delegate.modelId, readOnly.snapshot() + writable.snapshot()))
            return computed
        }
        override fun close() = delegate.close()
    }
}

/** Where the engine keeps the sentence vectors it computed, so later launches start fast. */
interface VectorCacheStore {
    /** The cache written for [modelId], or null. */
    fun read(modelId: String): ByteArray?
    fun write(modelId: String, bytes: ByteArray)
}

/** The original behaviour: one cache file. */
class FileVectorCacheStore(private val path: String) : VectorCacheStore {
    override fun read(modelId: String): ByteArray? = Platform.readBytes(path)
    override fun write(modelId: String, bytes: ByteArray) {
        Platform.writeBytes(path, bytes)
    }
}
