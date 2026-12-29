# AI chat (AI Speaking → By Topic)

> The AI chat of the version before 1.0. The web and PC apps do not use it: the tutor runs inside the app
> (see [ARCHITECTURE.md](ARCHITECTURE.md)).

Learners practise conversations with Lola, an offline English tutor. It is the same engine as the
Android app (`lola_chatting`): no language model and no cloud. It combines rule-based NLU, MiniLM
sentence embeddings, a dialogue state machine, authored question banks and templates, grammar
correction (rules plus a T5-small model), long-term memory, and vocabulary tracking.

## How it fits together

```mermaid
flowchart LR
    UI["Web / desktop UI<br/>AiSpeakingPage, AiChatPage"] -->|"/api/v1/ai-chat/*"| API["NestJS AiChatModule"]
    API -->|"one JSON line per request<br/>(stdin/stdout)"| ENG["lola_engine (C++)<br/>packages/lola-engine"]
    API --> DB[("MongoDB<br/>ai_* collections")]
    DB -->|"ai_content_* written out on start"| FILES[/"storage/engine-content/*.json"/]
    ENG --> FILES
    ENG --> MODELS[/"models/*.onnx"/]
```

- **`packages/lola-engine`**: the engine's C++ sources (`native/`), content (`content/`) and
  ONNX models (`models/`, 113 MB), copied from the Android project. `src/server.cpp` is the
  desktop host. It reads the config on its first stdin line, prints `ready <EngineInfo>`, then
  answers `start <json>` and `respond <json>` with one JSON line each. The messages are the same
  as `EngineProtocol.kt` in the Android project.
- **API (`apps/api/src/modules/ai-chat`)**:
  - `EngineService` runs the engine as a child process from the first chat on, and restarts it if
    it exits.
  - `AiChatService` is the Android `ConversationRepository` ported to MongoDB. Each turn reads a
    fresh learner context (memories, question and scenario history, vocabulary, frequent
    mistakes), runs the engine, then stores the turn.
- **Data** (per user): `ai_conversations` (engine session state as JSON), `ai_chat_messages`,
  `ai_memories`, `ai_words`, `ai_grammar_mistakes`, `ai_question_history`,
  `ai_scenario_history`, `ai_learning_days`, `ai_learner_profiles` (engine seed).
- **Content** (shared): `ai_content_templates`, `ai_content_scenarios`, `ai_content_questions`,
  `ai_content_meta`. See [Conversation content](#conversation-content-in-mongodb).
- **Level**: the onboarding English level maps to the CEFR level the engine speaks at
  (beginner A1, elementary A2, intermediate B1, advanced C1, not sure A2).

### Endpoints (all need the session cookie)

| Method | Path | |
|---|---|---|
| GET | `/ai-chat/status` | Engine loaded? Which models are active? |
| GET | `/ai-chat/topics` | The 20 topics, with scenario counts and the learner's completed scenarios |
| GET | `/ai-chat/conversations?limit=` | Recent conversations, newest first |
| POST | `/ai-chat/conversations` `{ topicId }` | Start a conversation; returns Lola's opening message |
| GET | `/ai-chat/conversations/:id` | Conversation and messages |
| POST | `/ai-chat/conversations/:id/messages` `{ text }` | One turn: your message (with correction, if any) and Lola's reply |
| POST | `/ai-chat/conversations/:id/end` | End the conversation |

The session cookie path is now `/api/v1`; it was `/api/v1/auth`. Existing sessions move over the
next time the app calls `/auth/me`.

## Conversation content in MongoDB

The templates (what Lola says around the questions), scenarios and questions are backend base data
in MongoDB:

| Collection | Documents | Of which generated (`source: "extra"`) |
|---|---|---|
| `ai_content_templates` | 60,802 | 50,000 |
| `ai_content_scenarios` | 3,284 | 2,680 |
| `ai_content_questions` | 61,134 | 50,000 |

Each document is the engine's own JSON item (same fields as in `content/`) plus `topic`,
`source` (`base` = the Android app's bank, `extra` = generated) and `order`.

- **First chat**: if `ai_content_meta` has no `seed` document, the API seeds the collections from
  `packages/lola-engine/content/` and `packages/lola-engine/seed/*.json.gz` (takes a few seconds).
  After that the seed never runs again by itself, so edits in the database are kept.
- **First chat after every start**: the API writes the engine's content folder from the database to
  `storage/engine-content/` and starts the engine on it. If MongoDB fails, the engine falls back
  to the package's own `content/` and the API logs an error.
- **Changing content**: edit, add or delete documents, then restart the API. The engine reports
  broken references (for example a `next` question id that no longer exists) in its startup log
  line `Engine content problems: ...`.
- **Seeding again** (deletes only the `ai_content_*` collections; learners' conversations and
  progress stay):

  ```bash
  pnpm seed:chat-content              # seeds only if it was never seeded
  pnpm seed:chat-content -- --reset   # wipes the content collections and seeds them again
  ```

  If an admin deletes the `ai_content_*` collections, the next API start seeds them again.

### The generated content

`packages/lola-engine/tools/extra_content.py` (Python 3) makes `seed/extra-questions.json.gz` and
`seed/extra-templates.json.gz`. It is deterministic; regenerate with
`pnpm --filter @lolaspeak/engine generate:extra`, then reseed.

- **50,000 questions in 2,680 scenarios** (ids `<topic>.y.<subtopic>.<frame>`). They use the
  Android project's question generator (`tools/vendor/qbulk.py`, copied by `pnpm sync:engine`):
  - its 128 question frames plus 69 new ones (`tools/extra_frames.py`);
  - its 540 subtopics, each getting the frames the Android bank did not use for it (shown as
    "Airports (part 2)" and so on);
  - 700 new subtopics, 35 per topic (`tools/extra_specs.py`).

  Each scenario links up to 20 questions with the same yes / no / any routing as the Android bank.
  The script checks that every route points to an existing question and every question can be
  reached.
- **50,000 templates** (ids `<category>_y_<n>`), built only inside an existing bucket (same
  category, context tags, topic and mood), so a line is never used in a context it wasn't written
  for:
  - the first sentence of one template joined to the rest of another;
  - a category opener ("Oh,", "Out of interest,", ...) on a line with no opener of its own;
  - a category closer ("Thanks for telling me.", ...) after a one-sentence line.

  Lines that would repeat a word or stack two openers are skipped. The new lines of a bucket share
  half of the bucket's original weight, so the hand-written lines remain the most likely.

## Building the engine

```bash
pnpm build:engine
```

This downloads ONNX Runtime 1.32.0 for the current OS into `packages/lola-engine/third_party/`,
then builds `packages/lola-engine/bin/<platform>-<arch>/lola_engine` with the ONNX Runtime library
next to it. Restart the API afterwards. Without a built engine the API still runs, and the
AI chat endpoints answer 503 with a "Run: pnpm build:engine" message.

### Windows

The build needs CMake and a C++17 compiler. A portable toolchain (no installer, no admin rights)
goes in `.toolchain/` at the repo root, which git ignores. The build script finds it there:

1. LLVM-MinGW (UCRT, x86_64): <https://github.com/mstorsjo/llvm-mingw/releases>, for example
   `llvm-mingw-<date>-ucrt-x86_64.zip`.
2. CMake for Windows x86_64 (zip): <https://cmake.org/download/>
3. Ninja (`ninja-win.zip`): <https://github.com/ninja-build/ninja/releases>

Extract each into `.toolchain/`. Visual Studio Build Tools also work if `cmake` and `clang++`
are on PATH.

### Ubuntu

```bash
sudo apt install build-essential cmake ninja-build
pnpm build:engine
```

`scripts/setup-ubuntu.sh` does this for you.

## Updating the engine from the Android project

The Android project is the source of truth for the engine, content and models:

```bash
pnpm sync:engine E:/work-station/WORKS/LolaSpeakProj/AI_chatting/lola_chatting
pnpm build:engine
```

`sync` replaces `native/`, `content/` and `models/`, copies the question generator to
`tools/vendor/`, then reapplies one desktop patch to
`native/onnx.cpp`: ONNX Runtime takes UTF-16 model paths on Windows. If the patch no longer
applies, the script stops and names the file, so you can update the patch.

A sync changes the package files only: the database keeps the content it was seeded with. To use
the new content, regenerate the extra bank if the frames changed, then run
`pnpm seed:chat-content -- --reset`.

## Performance (Windows 10, measured)

- **Engine start:** about 4 s on the first launch. It computes 925 sentence vectors and caches
  them in `storage/engine-cache/`.
- **Per turn:** about 70–120 ms, including the T5 grammar model.

## Not ported yet

- **Speech input.** The browser's speech recognition needs an online service, and Electron
  doesn't support it.
- **Screens beyond the chat.** The Android app's vocabulary review (SM-2), grammar, progress and
  history screens are not ported. Their data is already stored (`ai_words`,
  `ai_grammar_mistakes`, `ai_learning_days`), so those pages can be built on it.
- **Engine settings UI.** Correction frequency, complexity, difficulty and session length use the
  engine's defaults.
- **Program sections.** They wait for their content.
