# Architecture

## Overview

One React app, two thin shells around it. The PC version is offline. In the web version, only the progress of learners who
sign in leaves the device: it goes to the server of this project.

```mermaid
flowchart LR
    UI["React app<br/>apps/web"] --> DATA["packages/data<br/>SQLite worker"]
    UI --> SPEECH["packages/speech<br/>recorder, player"]
    SPEECH --> W1["worker: Moonshine + Piper<br/>sherpa-onnx (WebAssembly)"]
    SPEECH --> W2["worker: tutor + scorer<br/>Kotlin code, onnxruntime-web"]
    UI --> CONTENT[/"/content/ = content-dist<br/>database, models, sounds, pictures"/]
    W1 --> CONTENT
    W2 --> CONTENT
    DATA <-->|"/api/v1/progress, only web"| API["apps/api<br/>NestJS, port 3001"]
    API <--> DB[("MongoDB lolaDB<br/>port 3000")]
```

| | Web version | PC version |
|---|---|---|
| Shell | service worker (`sw.js`), installable | Electron (`apps/desktop`) |
| App and content come from | the web server; "Download for offline use" keeps them in the browser | `resources/web` and `resources/content` of the program, through `lola://app/` |
| Progress | SQLite file in the browser's private storage (OPFS) | the same, in the program's profile |
| Account and server | `/api/…` of the site; the web server passes it on | none: progress stays on the PC |

`packages/platform` holds all that differs. Progress moves between browser, PC and Android with *Settings → Save a
backup*: the database has the same tables as the Android app.

## Account and saved progress

Only in the web version. The app always works on the SQLite database of the device. For a learner who is signed in, `apps/web/src/account.ts`
sends what changed to the server four seconds later, and asks for news of other devices when the app starts, comes back
to the front or gets a connection.

- **What is saved:** every row that belongs to the learner (`packages/data/src/backend/sync.ts` lists the 29 tables):
  Journey, words, collections, favorites, grammar, pronunciation, episodes, chats, tests, awards, streak, level and
  answers of the first start. Not saved: voice recordings, reported issues and settings of the device.
- **In MongoDB:** collection `learning_progress`, one document for each row: `userId`, `kind` (the table), `key`, `data`,
  `revision`, `savedAt`. `data: null` means deleted. `users.progressRevision` counts the savings of a learner.
- **Two devices:** a device can only save when it knows the newest revision. Otherwise the server answers 409, the device
  loads first and saves again. New rows of both devices stay. When both changed the same row, finished lessons and higher
  numbers win; else the device that saves later wins.
- **Without a connection** the app goes on and catches up later. News that arrive during a practice wait until it is over.
- **Signing in** on a device that has progress of its own: the learner chooses which one stays. **Signing out** removes the
  progress from the device; it stays in the account.
- What the device knows about the server is in a second small database (`account.db`), so a backup holds nothing of the account.

The PC version, and a site without the server, hide the account; "Save Progress" then writes a backup file.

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
- There is no account and no server. All engines and their models are in the program (`resources/content`, `resources/web`);
  `tests/desktop-offline.test.mjs` watches over both.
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

Left out, because the Android app hides it offline or because it needs a server: Watch tab, weekly league,
subscription and family plan, inbox and help pages, own AI topics, questionnaires, the choice of the app's icon.
The first start does not ask "How did you hear about us?".

Done in another way:

- Journey tips and watch lessons are read aloud, because their videos are not in the content pack.
- Study Buddy makes its tasks from the learner's words and the phrase packs. On Android a server makes them.
- The pronunciation of an episode, and of the phrase packs 1–16, has its own phrases. Android offline shows those of other packs.
- Words without a translation show their English description.
- A reported issue is kept on the device. Settings saves all reports as a file.
- In guided chats and AI Speaking the learner sees the corrections before the sentence is sent.

Only here: account with username and password on the project's own server (web version), choice of the language in the app, backup, download for offline use, number of new words per day, Study Buddy
on the Speak tab.

## Server

- The NestJS API (`apps/api`) uses `/api/v1`, Swagger at `/api/v1/docs`, health at `/api/v1/health`. It keeps user
  profiles, scrypt password hashes, session tokens and progress in MongoDB.
- From the version before 1.0, not used by the apps: onboarding answers and AI chats. The C++ chat engine starts only with
  the first chat. The other modules are placeholders.
- `LocalStorageAdapter` stores resources below a configured local root, behind the `StorageAdapter` interface.
- See [API.md](API.md) and [AI_CHAT.md](AI_CHAT.md).
