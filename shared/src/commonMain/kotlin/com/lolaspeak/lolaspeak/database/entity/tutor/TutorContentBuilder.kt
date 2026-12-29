package com.lolaspeak.lolaspeak.database.entity.tutor

import com.lolaspeak.engine.content.CategoryDef
import com.lolaspeak.engine.content.ContentBundle
import com.lolaspeak.engine.content.EntityDef
import com.lolaspeak.engine.content.ErrorPatternDef
import com.lolaspeak.engine.content.GrammarContent
import com.lolaspeak.engine.content.GrammarRuleDef
import com.lolaspeak.engine.content.IntentDef
import com.lolaspeak.engine.content.LexiconDef
import com.lolaspeak.engine.content.QuestionDef
import com.lolaspeak.engine.content.ScenarioDef
import com.lolaspeak.engine.content.TemplateDef
import com.lolaspeak.engine.content.TopicContent
import com.lolaspeak.engine.content.TopicDef
import com.lolaspeak.engine.content.VocabDef
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** One row of a tutor_* table: `key` is the column the app groups by (topic id, lexicon list name), `data` the item's JSON. */
@Serializable
data class TutorRow(val data: String, val key: String = "")

/** The tutor_* tables, each in authored order (`position`). */
@Serializable
data class TutorTables(
    val topics: List<TutorRow>,
    val scenarios: List<TutorRow>,
    val questions: List<TutorRow>,
    val templates: List<TutorRow>,
    val intents: List<TutorRow>,
    val entityCategories: List<TutorRow>,
    val entities: List<TutorRow>,
    val vocabulary: List<TutorRow>,
    val grammarRules: List<TutorRow>,
    val grammarPatterns: List<TutorRow>,
    val lexicon: List<TutorRow>,
    val version: Int = 1,
)

/** Your own AI Speaking content (one JSON file). How to write it: docs/AI_CHAT_CONTENT.md. */
@Serializable
data class TutorCustomFile(
    /** New topics (only needed for a topic id that does not exist yet). */
    val newTopics: List<TopicDef> = emptyList(),
    /** Tutor lines by category (GREETING, CONTINUE, SHOW_INTEREST, ...). */
    val templates: List<TemplateDef> = emptyList(),
    /** Questions and scenarios, grouped by topic id (travel, restaurants, ...). */
    val topics: List<TopicContent> = emptyList(),
    /** Ids of shipped templates / questions / scenarios / topics to hide. */
    val remove: List<String> = emptyList(),
)

/** Builds the tutor engine's content from the tutor_* tables and the custom files (shared by Android, web and PC). */
object TutorContentBuilder {

    private val json = ContentBundle.json

    fun build(tables: TutorTables, custom: List<TutorCustomFile> = emptyList()): ContentBundle {
        // questions + scenarios per topic, in authored order (the engine's TopicContent)
        val order = LinkedHashSet<String>()
        tables.questions.forEach { order += it.key }
        tables.scenarios.forEach { order += it.key }
        val questionsByTopic = tables.questions.groupBy({ it.key }) { decode(QuestionDef.serializer(), it.data, "question") }
        val scenariosByTopic = tables.scenarios.groupBy({ it.key }) { decode(ScenarioDef.serializer(), it.data, "scenario") }
        val topicContents = order.map { topic ->
            TopicContent(topic = topic, scenarios = scenariosByTopic[topic].orEmpty(), questions = questionsByTopic[topic].orEmpty())
        }
        // the lexicon is stored one word list / map per row
        val lexiconFields: Map<String, JsonElement> = tables.lexicon.associate { it.key to json.parseToJsonElement(it.data) }
        val bundle = ContentBundle(
            version = tables.version,
            topics = tables.topics.map { decode(TopicDef.serializer(), it.data, "topic") },
            topicContents = topicContents,
            templates = tables.templates.map { decode(TemplateDef.serializer(), it.data, "template") },
            intents = tables.intents.map { decode(IntentDef.serializer(), it.data, "intent") },
            categories = tables.entityCategories.map { decode(CategoryDef.serializer(), it.data, "category") },
            entities = tables.entities.map { decode(EntityDef.serializer(), it.data, "entity") },
            vocabulary = tables.vocabulary.map { decode(VocabDef.serializer(), it.data, "word") },
            grammar = GrammarContent(
                rules = tables.grammarRules.map { decode(GrammarRuleDef.serializer(), it.data, "rule") },
                patterns = tables.grammarPatterns.map { decode(ErrorPatternDef.serializer(), it.data, "pattern") },
            ),
            lexicon = json.decodeFromJsonElement(LexiconDef.serializer(), JsonObject(lexiconFields)),
        )
        return apply(bundle, topicContents, custom)
    }

    private fun <T> decode(serializer: KSerializer<T>, data: String, what: String): T =
        try {
            json.decodeFromString(serializer, data)
        } catch (e: Exception) {
            throw IllegalStateException("tutor content: bad $what: ${e.message} in ${data.take(120)}", e)
        }

    /** [bundle] (built from [topicContents]) with the custom files applied in order. */
    fun apply(bundle: ContentBundle, topicContents: List<TopicContent>, custom: List<TutorCustomFile>): ContentBundle {
        if (custom.isEmpty()) return bundle
        val topics = LinkedHashMap<String, TopicDef>().apply { bundle.topics.forEach { put(it.id, it) } }
        val templates = LinkedHashMap<String, TemplateDef>().apply { bundle.templates.forEach { put(it.id, it) } }
        val questions = LinkedHashMap<String, LinkedHashMap<String, QuestionDef>>()
        val scenarios = LinkedHashMap<String, LinkedHashMap<String, ScenarioDef>>()
        for (tc in topicContents) {
            questions.getOrPut(tc.topic) { LinkedHashMap() }.apply { tc.questions.forEach { put(it.id, it) } }
            scenarios.getOrPut(tc.topic) { LinkedHashMap() }.apply { tc.scenarios.forEach { put(it.id, it) } }
        }
        for (file in custom) {
            for (id in file.remove) {
                topics.remove(id)
                templates.remove(id)
                questions.values.forEach { it.remove(id) }
                scenarios.values.forEach { it.remove(id) }
            }
            file.newTopics.forEach { topics[it.id] = it }
            file.templates.forEach { templates[it.id] = it }
            for (tc in file.topics) {
                // an id moves to the topic of its latest definition
                tc.questions.forEach { q -> questions.values.forEach { it.remove(q.id) } }
                tc.scenarios.forEach { s -> scenarios.values.forEach { it.remove(s.id) } }
                questions.getOrPut(tc.topic) { LinkedHashMap() }.apply { tc.questions.forEach { put(it.id, it) } }
                scenarios.getOrPut(tc.topic) { LinkedHashMap() }.apply { tc.scenarios.forEach { put(it.id, it) } }
            }
        }
        val order = LinkedHashSet<String>().apply { addAll(questions.keys); addAll(scenarios.keys) }
        val merged = order.map { topic ->
            TopicContent(topic, scenarios[topic].orEmpty().values.toList(), questions[topic].orEmpty().values.toList())
        }.filter { it.questions.isNotEmpty() || it.scenarios.isNotEmpty() }
        return ContentBundle(
            version = bundle.version,
            topics = topics.values.toList(),
            topicContents = merged,
            templates = templates.values.toList(),
            intents = bundle.intents,
            categories = bundle.categories,
            entities = bundle.entities,
            vocabulary = bundle.vocabulary,
            grammar = bundle.grammar,
            lexicon = bundle.lexicon,
        )
    }
}
