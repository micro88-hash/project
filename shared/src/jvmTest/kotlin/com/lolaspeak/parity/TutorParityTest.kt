package com.lolaspeak.parity

import com.lolaspeak.engine.bridge.EngineConfig
import com.lolaspeak.engine.bridge.EngineHost
import com.lolaspeak.engine.bridge.VectorCacheStore
import com.lolaspeak.engine.content.ContentBundle
import com.lolaspeak.engine.dialogue.LearnerContext
import com.lolaspeak.engine.dialogue.SessionParams
import com.lolaspeak.engine.dialogue.TurnResult
import com.lolaspeak.engine.model.EngineSettings
import com.lolaspeak.engine.onnx.OrtOnnxFactory
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorContentBuilder
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorCustomFile
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorRow
import com.lolaspeak.lolaspeak.database.entity.tutor.TutorTables
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File
import java.sql.Connection
import java.sql.DriverManager

/**
 * Scripted conversations with the tutor, on the JVM build and the ONNX Runtime that Android uses. The replies are the
 * reference for the web build: tests/parity-tutor.test.mjs has the same conversations with the Kotlin/JS build.
 * LOLA_PARITY_UPDATE=1 writes tests/parity/tutor.json again (needed after a change of the tutor content).
 */
class TutorParityTest {
    @Serializable
    data class Reply(val text: String, val corrected: String? = null, val natural: String? = null, val rules: List<String> = emptyList(), val ended: Boolean = false)

    @Serializable
    data class Talk(val scenario: String, val settings: EngineSettings, val say: List<String>, val expected: List<Reply> = emptyList())

    @Serializable
    data class Sentence(val text: String, val corrected: String? = null)

    @Serializable
    data class Script(val talks: List<Talk>, val grammar: List<Sentence>)

    private val json = Json { prettyPrint = true; encodeDefaults = true }
    private val content = File(System.getProperty("lola.content"))

    private fun Connection.rows(table: String, key: String? = null, order: String = " ORDER BY position"): List<TutorRow> =
        createStatement().use { s ->
            s.executeQuery("SELECT * FROM $table$order").use { r ->
                buildList { while (r.next()) add(TutorRow(r.getString("data"), key?.let(r::getString) ?: "")) }
            }
        }

    /** The same rows, in the same order, as TutorContentLoader. */
    private fun tables(): TutorTables = DriverManager.getConnection("jdbc:sqlite:file:${File(content, "database/backend_no_tran.db").path.replace('\\', '/')}?mode=ro").use { c ->
        TutorTables(
            topics = c.rows("tutor_topic"), scenarios = c.rows("tutor_scenario", "topic"), questions = c.rows("tutor_question", "topic"),
            templates = c.rows("tutor_template"), intents = c.rows("tutor_intent"), entityCategories = c.rows("tutor_entity_category"),
            entities = c.rows("tutor_entity"), vocabulary = c.rows("tutor_vocabulary"), grammarRules = c.rows("tutor_grammar_rule"),
            grammarPatterns = c.rows("tutor_grammar_pattern"), lexicon = c.rows("tutor_lexicon", "name", ""),
        )
    }

    private fun TurnResult.reply() = Reply(message.text, correction?.corrected, correction?.natural, correction?.issues.orEmpty().map { it.ruleId }, ended)

    @Test
    fun conversationsAreTheReference() = runBlocking {
        val file = File(System.getProperty("lola.parity"), "tutor.json")
        val script = json.decodeFromString(Script.serializer(), file.readText())
        val custom = File(content, "tutor/custom").listFiles { f -> f.extension == "json" }.orEmpty().sortedBy { it.name }
            .map { ContentBundle.json.decodeFromString(TutorCustomFile.serializer(), it.readText()) }
        val none = object : VectorCacheStore {
            override fun read(modelId: String): ByteArray? = null
            override fun write(modelId: String, bytes: ByteArray) = Unit
        }
        val config = EngineConfig(contentDir = "", modelsDir = File(content, "tutor/models").path, cacheDir = "", threads = 4)
        val host = EngineHost.create(OrtOnnxFactory, config, TutorContentBuilder.build(tables(), custom), none)
        println(host.infoJson())
        val engine = host.engine
        val talks = script.talks.map { talk ->
            val context = LearnerContext(settings = talk.settings, userName = "Mia")
            val topic = engine.content.scenarioTopic.getValue(talk.scenario)
            var turn = engine.startSession(SessionParams(listOf(topic), 20800, 10, 0, 7L, "parity", talk.scenario), context)
            val replies = mutableListOf(turn.reply())
            for (text in talk.say) {
                turn = engine.respond(turn.state, text, context)
                replies += turn.reply()
            }
            talk.copy(expected = replies)
        }
        val checks = LearnerContext(settings = EngineSettings())
        val grammar = script.grammar.map { Sentence(it.text, engine.checkGrammar(it.text, checks)?.corrected) }
        host.close()
        if (System.getenv("LOLA_PARITY_UPDATE") == "1" || script.talks.any { it.expected.isEmpty() }) {
            file.writeText(json.encodeToString(Script.serializer(), Script(talks, grammar)) + "\n")
            return@runBlocking
        }
        assertEquals(script.talks, talks)
        assertEquals(script.grammar, grammar)
    }
}
