# Deployment

## PC version

`pnpm build` writes `apps/desktop/release/Lola Speak Setup <version>.exe`. The file contains everything: app, database,
all engines with their models, sounds. It needs no internet, no server and no administrator rights, but 1 GB for the program and, while it
installs, 700 MB on drive C: for temporary files. An update installs over the old version.

Progress is in `%APPDATA%\Lola Speak` and stays there, also when the program is removed. The PC version has no account;
*Settings → Save a backup* moves the progress to another PC, a browser or the Android app. While the daily reminder is
on, the program starts with Windows and waits in the notification area; removing the program ends that.

The installer is not signed, so Windows shows a warning ("Windows protected your PC") on other computers. A code signing
certificate removes it.

## Web version

Copy `apps/web/dist` to the root of the site and `content-dist` to `/content` of the **same** site. Any static server
works; accounts also need the server below. The site needs:

- https (the microphone, the storage and the offline mode do not work without it; `localhost` is an exception)
- `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every answer; without
  them the speech engines run on one thread and are several times slower
- Range requests, and the file types `.onnx .ort .db .tsv .webmanifest`

`infrastructure/hosting/nginx.conf` and `infrastructure/hosting/web.config` (IIS) do this.

The app must be at the root of its address (`https://lola.example.com/`, not `https://example.com/lola/`).

For an update, copy `content-dist` first and `apps/web/dist` after it. Open pages get the new version at the next start.

Without an account, progress stays in the browser of the learner. *Settings → Save a backup* moves it to another browser, the PC version or
the Android app. *Settings → Download for offline use* loads all lessons and models (680 MB), after which the site also
works without internet.

## Server for accounts and progress

Only the web version uses it. One computer runs MongoDB and the server program:

1. Install Node.js 22 and MongoDB, copy the project, run `pnpm install` and copy `.env.example` to `.env`. On a public
   server set `NODE_ENV=production`: the session cookie then needs https.
2. Start `pnpm server`. MongoDB listens on port 3000 and the server on port 3001, both only for this computer.
3. Let the web server pass `/api/` on to `http://127.0.0.1:3001`. The two samples in `infrastructure/hosting` show how.

**Backup of the data:** `mongodump --port 3000 --db lolaDB`. Neither MongoDB nor the server starts with Windows by itself.
MongoDB ends when its drive is full. Make space and run `pnpm server` again; meanwhile the web version keeps working on the device.
