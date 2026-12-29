# Development

## First time

Needs Node 22, pnpm 12.4.2 (`corepack prepare pnpm@12.4.2 --activate`) and Python 3.

```powershell
pnpm install     # also unpacks the speech engine to packages/speech/vendor
pnpm content     # ../../LolaSpeak/obb/content -> content-dist
```

`pnpm content` also calculates the sentence vectors of the tutor, so run it after `pnpm install`. Without them the pack
works, but AI Speaking needs about 30 s at its first start on every device.

The Android project is expected in `../../LolaSpeak`. Another folder: environment variable `LOLA_ANDROID`. Without the
Android project, copy `content-dist` from another PC.

## Work

```powershell
pnpm dev             # web app on http://127.0.0.1:5173, changes appear at once
pnpm dev:desktop     # in a second terminal: the same in the PC version
```

Progress belongs to the address: `127.0.0.1:5173`, `localhost:5173`, the preview and the PC version each have their own.
Started from the sources, the PC version uses the profile `%APPDATA%\Lola Speak (development)`, not that of the installed program.
To see the front page and the first launch again, delete the site data in the browser.

## After a change of the Android app

| Changed there | Run here |
|---|---|
| content pack or database | `pnpm content` |
| texts (`strings.xml`) | `python tools/strings_to_json.py` |
| icons | `python tools/drawables_to_svg.py` |
| database tables or queries | `python tools/gen_dao_ts.py`, then port the methods it lists by hand |
| tutor engine or scoring | copy the change to `shared/`, then `pnpm kotlin` and the tests |

`pnpm kotlin` needs JDK 21 (`java`), the Gradle archive named in `gradle/wrapper/gradle-wrapper.properties` and the
local Maven repository `H:/maven-repo` (another folder: `LOLA_MAVEN`). Its result, `packages/shared-kt/dist`, is in git,
so all other work does not need them.

## Test

```powershell
pnpm typecheck
pnpm test            # in Node; needs content-dist
pnpm test:kotlin     # the same parity data on the JVM, as Android runs the code
```

| Tests | What they check |
|---|---|
| `backend`, `features`, `room` | queries, progress, Journey, collections, awards, texts of the database |
| `score`, `pronunciation`, `parity`, `tutor`, `parity-tutor` | scoring and tutor, compared with the Android code |
| `sentences` | a long answer spoken by several voice workers at once |
| `web` | rules behind the pages: levels, reminders, plurals, sounds of a phrase, melody |
| `content-version`, `desktop-files` | content pack, file server of the PC version |
| `desktop-offline` | the PC version asks no server, and the models of all engines are in the content pack |
| `sync` | the learner's progress on two devices with one account: both directions, without a connection, conflicts |
| `server` | the server over HTTP with a MongoDB database of its own (`lolaDB_test_…`, deleted afterwards); skipped without MongoDB on port 3000 or before `pnpm build:api` |

`tests/parity` holds real recordings and scripted conversations with the results of the JVM build. `test:kotlin` checks
them on the JVM, `test` on the JavaScript build. After a wanted change of scores, tutor content or engine, write them
again: set `LOLA_PARITY_UPDATE=1` for `pnpm test:kotlin`.

## Build

```powershell
pnpm build:web       # apps/web/dist
pnpm build           # and apps/desktop/release/Lola Speak Setup <version>.exe
```

The first installer build downloads its packing tools. Packing takes some minutes; `ELECTRON_BUILDER_COMPRESSION_LEVEL=3`
makes it faster and the file a little larger. `pnpm --filter @lolaspeak/desktop build:dir` only makes the folder
`apps/desktop/release/win-unpacked`, to try the program without an installer.

## Server

`pnpm server` starts MongoDB on `127.0.0.1:3000` (`scripts/start-mongodb.ps1`, data in `C:\MongoDB\data`) and the server on
`127.0.0.1:3001`, database `lolaDB`. The settings are in `.env` (copy `.env.example`). `pnpm dev:api` is for work on the
server: it starts again after every change, and MongoDB must run already.

The page always asks its own address, `/api/…`. `pnpm dev` and `pnpm preview` pass that on to port 3001, or to the address in
`LOLA_API_URL`. The PC version never asks for the server, also not when it is started from the sources.
