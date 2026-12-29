# Lola Speak for web and PC

The Lola Speak Android app as a web site (installable, works offline) and as a Windows program. Both are the same React
app; the PC version runs it in Electron. Lessons, speech recognition, voices, scoring and the tutor all run on the
learner's device. The tutor engine and the pronunciation scorer are the Kotlin code of the Android app, compiled to
JavaScript, so they answer like the app.

The **PC version** is offline: all lessons and engines are in the program, progress stays on the PC, and it never asks for
a server. The **web version** works with the backend: learners who sign in have their progress in MongoDB, database
`lolaDB` on port 3000, through the server in `apps/api`, and the next browser loads it from there. While the server is
away, the web version goes on and saves later.

Both versions do what the Android app does offline. The few differences are listed in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#different-from-android).

The Android project (`LolaSpeakProj/LolaSpeak`) is only read, never written.

## Start

Needs Node 22, pnpm 12 and Python 3, on Windows 10/11 (Ubuntu: `scripts/setup-ubuntu.sh`).

```powershell
pnpm install     # needs internet the first time
pnpm content     # makes content-dist (680 MB) from ../../LolaSpeak/obb/content
pnpm server      # MongoDB on port 3000 and the server on port 3001; leave this window open
pnpm dev         # in a second window: http://127.0.0.1:5173
```

`scripts/start-local.ps1` starts all three. To look at the data, connect MongoDB Compass to `mongodb://127.0.0.1:3000/`:
the accounts are in `lolaDB` → `users`, the progress in `lolaDB` → `learning_progress`.

| Command | Result |
|---|---|
| `pnpm server` | starts MongoDB if it is not running, builds the server and starts it |
| `pnpm dev:desktop` | the PC version from the sources: with the pages of `pnpm dev` if it runs, else with the built web app |
| `pnpm build:web` | the web site in `apps/web/dist` |
| `pnpm preview` | the built site on http://127.0.0.1:4173 |
| `pnpm build` | the web site and the installer `apps/desktop/release/Lola Speak Setup <version>.exe` |
| `pnpm typecheck`, `pnpm test` | types; tests of the data, the scoring, the tutor and the rules behind the pages |
| `pnpm kotlin` | compiles `shared/` again, needed only after a change of the Kotlin code |

The version numbers are in `apps/web/package.json` and `apps/desktop/package.json`.

## Structure

```
apps/web                React app (Vite), with the front page of the site
apps/api                the server: accounts and saved progress in MongoDB (NestJS)
apps/desktop            Electron: window, lola:// file server, permissions, file dialogs, words widget, reminder, installer
packages/data           database: SQLite in a worker, the Room queries and repositories in TypeScript
packages/speech         recorder, player, speech recognition, voices, scoring, tutor (in web workers)
packages/platform       content pack, files, offline download, what differs between browser and PC
packages/shared-kt      the compiled Kotlin code (dist/)
shared                  the Kotlin code: tutor engine and pronunciation scorer
tools                   scripts that take content, texts, icons and database queries from the Android project
tests                   tests in Node
content-dist            the content pack: database, models, sounds, pictures (made by a script, not in git)
infrastructure/hosting  sample configurations for nginx and IIS
docs                    architecture, development, deployment
```

**From the version before 1.0**, not used by the web and PC apps: the AI chat of the server (`apps/api/src/modules/ai-chat`)
with its C++ engine `packages/lola-engine`, `packages/{api-client,shared-config,shared-types,ui}` and `storage`.

## Documents

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the parts work together, the models
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): commands, tests, taking over changes of the Android app
- [docs/OFFLINE_DEPLOYMENT.md](docs/OFFLINE_DEPLOYMENT.md): putting the site on a server, the installer
- [docs/OFFLINE_SETUP.md](docs/OFFLINE_SETUP.md): development on a PC without internet
- [docs/VERIFICATION.md](docs/VERIFICATION.md): what was tested and what was not
- [docs/API.md](docs/API.md): the server; [docs/AI_CHAT.md](docs/AI_CHAT.md): its former AI chat
