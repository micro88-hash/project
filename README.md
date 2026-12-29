# Lola Speak for web and PC

The Lola Speak Android app as a web site (installable, works offline) and as a Windows program. Both are the same React
app; the PC version runs it in Electron. There is no server and no account: lessons, database, speech recognition,
voices, scoring and the tutor all run on the learner's device, and progress stays there. The tutor engine and the
pronunciation scorer are the Kotlin code of the Android app, compiled to JavaScript, so they answer like the app.

Both versions do what the Android app does offline. The few differences are listed in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#different-from-android).

The Android project (`LolaSpeakProj/LolaSpeak`) is only read, never written.

## Start

Needs Node 22, pnpm 12 and Python 3, on Windows 10/11 (Ubuntu: `scripts/setup-ubuntu.sh`).

```powershell
pnpm install     # needs internet the first time
pnpm content     # makes content-dist (680 MB) from ../../LolaSpeak/obb/content
pnpm dev         # http://127.0.0.1:5173
```

| Command | Result |
|---|---|
| `pnpm dev:desktop` | the PC version from the sources: with the server of `pnpm dev` if it runs, else with the built web app |
| `pnpm build:web` | the web site in `apps/web/dist` |
| `pnpm preview` | the built site on http://127.0.0.1:4173 |
| `pnpm build` | the web site and the installer `apps/desktop/release/Lola Speak Setup <version>.exe` |
| `pnpm typecheck`, `pnpm test` | types; tests of the data, the scoring, the tutor and the rules behind the pages |
| `pnpm kotlin` | compiles `shared/` again, needed only after a change of the Kotlin code |

The version numbers are in `apps/web/package.json` and `apps/desktop/package.json`.

## Structure

```
apps/web                React app (Vite), with the front page of the site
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

**The former server version.** `apps/api` (accounts and AI chat with MongoDB), `packages/lola-engine` (the C++ chat
engine with its additional questions), `packages/{api-client,shared-config,shared-types,ui}` and `storage` belong to
the version before 1.0. They are unchanged and still run (`pnpm dev:api`), but the web and PC apps do not use them.

## Documents

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the parts work together, the models
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): commands, tests, taking over changes of the Android app
- [docs/OFFLINE_DEPLOYMENT.md](docs/OFFLINE_DEPLOYMENT.md): putting the site on a server, the installer
- [docs/OFFLINE_SETUP.md](docs/OFFLINE_SETUP.md): development on a PC without internet
- [docs/VERIFICATION.md](docs/VERIFICATION.md): what was tested and what was not
- [docs/API.md](docs/API.md), [docs/AI_CHAT.md](docs/AI_CHAT.md): the former server version
