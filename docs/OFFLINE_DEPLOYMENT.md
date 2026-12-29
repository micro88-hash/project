# Deployment

## PC version

`pnpm build` writes `apps/desktop/release/Lola Speak Setup <version>.exe`. The file contains everything: app, database,
models, sounds. It needs no internet, no server and no administrator rights, but 1 GB for the program and, while it
installs, 700 MB on drive C: for temporary files. An update installs over the old version.

Progress is in `%APPDATA%\Lola Speak` and stays there, also when the program is removed. While the daily reminder is
on, the program starts with Windows and waits in the notification area; removing the program ends that.

The installer is not signed, so Windows shows a warning ("Windows protected your PC") on other computers. A code signing
certificate removes it.

## Web version

Copy `apps/web/dist` to the root of the site and `content-dist` to `/content` of the **same** site. Any static server
works; there is no server program and no database. It needs:

- https (the microphone, the storage and the offline mode do not work without it; `localhost` is an exception)
- `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every answer; without
  them the speech engines run on one thread and are several times slower
- Range requests, and the file types `.onnx .ort .db .tsv .webmanifest`

`infrastructure/hosting/nginx.conf` and `infrastructure/hosting/web.config` (IIS) do this.

The app must be at the root of its address (`https://lola.example.com/`, not `https://example.com/lola/`).

For an update, copy `content-dist` first and `apps/web/dist` after it. Open pages get the new version at the next start.

Progress stays in the browser of the learner. *Settings → Save a backup* moves it to another browser, the PC version or
the Android app. *Settings → Download for offline use* loads all lessons and models (680 MB), after which the site also
works without internet.
