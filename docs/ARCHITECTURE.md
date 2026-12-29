# Architecture

## Overview

One React app, two thin shells around it. Nothing leaves the device.

```mermaid
flowchart LR
    UI["React app<br/>apps/web"] --> DATA["packages/data<br/>SQLite worker"]
    UI --> SPEECH["packages/speech<br/>recorder, player"]
    SPEECH --> W1["worker: Moonshine + Piper<br/>sherpa-onnx (WebAssembly)"]
    SPEECH --> W2["worker: tutor + scorer<br/>Kotlin code, onnxruntime-web"]
    UI --> CONTENT[/"/content/ = content-dist<br/>database, models, sounds, pictures"/]
    W1 --> CONTENT
    W2 --> CONTENT
```

| | Web version | PC version |
|---|---|---|
| Shell | service worker (`sw.js`), installable | Electron (`apps/desktop`) |
| App and content come from | the web server; "Download for offline use" keeps them in the browser | `resources/web` and `resources/content` of the program, through `lola://app/` |
| Progress | SQLite file in the browser's private storage (OPFS) | the same, in the program's profile |

`packages/platform` holds all that differs. Progress moves between browser, PC and Android with *Settings → Save a
backup*: the database has the same tables as the Android app.

## Speech and tutor

The same models as the Android app; they come with the content pack.

| | Model | Runs on |
|---|---|---|
| Speech recognition | Moonshine tiny, English | sherpa-onnx 2.0.4 (WebAssembly) |
| Voices | Piper VITS `en_US-arctic-medium` | sherpa-onnx 2.0.4 (WebAssembly) |
| Pronunciation | ZIPA small, 4 bit | onnxruntime-web 1.31.1 (Android: onnxruntime 1.29.0) |
| Tutor | `gec-t5_small` (grammar), `all-MiniLM-L6-v2` (meaning) | onnxruntime-web 1.31.1 |

The engines use threads. A browser allows them only on pages with the two `Cross-Origin-…` headers (see
[OFFLINE_DEPLOYMENT.md](OFFLINE_DEPLOYMENT.md)).

## Front page and first start

The web version shows the front page (`apps/web/src/screens/landing.tsx`) until the app was started in this browser.
Links into the app (`#/journey`), the installed web app and the PC version skip it.

The first start (`onboarding.tsx`, `tests.tsx`) is that of the Android app: three short films, English level, vocabulary
test, topics, time of the reminder, the learner's program, level check, what to expect. Then the Journey opens.

## Content pack

`pnpm content` copies `obb/content` of the Android project to `content-dist` and writes a version. Every address
carries it (`?v=…`), so a new pack never shows old files. Addresses of the internet in the database mean "no local
file"; they are never requested.

A new database version does not replace the learner's database: `packages/data/src/migrations.ts` changes it step by step.

## PC version

- `contextIsolation`, sandboxed page, no Node in the page. The preload offers the version, the two file dialogs, the
  reminder and "bring the window to the front", nothing else.
- The page can load nothing from outside: every request to the internet is cancelled, other addresses are refused. The
  only second window is the words widget.
- The microphone is allowed for the app's own page, the camera never.
- With the words widget or the reminder on, the program goes on after its window was closed. An icon in the
  notification area opens or ends it.

## Reminder and words widget

The page writes the next reminders down in advance, with time and text (`reminderPlan.ts`): every day for a week, then
more and more seldom. Every start of the app plans them again. Who shows them:

- PC version: the program itself (`electron/reminder.ts`). While the reminder is on, it starts with Windows, without a window.
- Web version: the open page. For an installed app also the service worker, at a time that the browser chooses
  (Chrome and Edge only).

The words widget (`widget.tsx`) is the Android home screen widget: a small window that stays on top, with a word, "next"
and "practise". In Chrome and Edge on a computer it is a Picture-in-Picture window; other computer browsers open an ordinary
small window, which does not stay on top. Browsers on phones do not offer it.

## Different from Android

Left out, because the Android app hides it offline or because it needs a server: Watch tab, weekly league, sign-in,
subscription and family plan, inbox and help pages, own AI topics, questionnaires, the choice of the app's icon.
The first start does not ask "How did you hear about us?".

Done in another way:

- Journey tips and watch lessons are read aloud, because their videos are not in the content pack.
- Study Buddy makes its tasks from the learner's words and the phrase packs. On Android a server makes them.
- The pronunciation of an episode, and of the phrase packs 1–16, has its own phrases. Android offline shows those of other packs.
- Words without a translation show their English description.
- A reported issue is kept on the device. Settings saves all reports as a file.
- In guided chats and AI Speaking the learner sees the corrections before the sentence is sent.

Only here: choice of the language in the app, backup, download for offline use, number of new words per day, Study Buddy
on the Speak tab.

## Former server version (not used by the apps)

- The NestJS API (`apps/api`) uses `/api/v1`, Swagger at `/api/v1/docs`, health at `/api/v1/health`. It keeps user
  profiles, scrypt password hashes, session tokens, onboarding answers and AI chats in MongoDB. Its other modules are placeholders.
- `LocalStorageAdapter` stores resources below a configured local root, behind the `StorageAdapter` interface.
- See [API.md](API.md) and [AI_CHAT.md](AI_CHAT.md).
