# Development on a PC without internet

## Prepare on a connected Windows PC

1. Install Node.js 22, pnpm 12.4.2 and Python 3.
2. Run `.\scripts\prepare-offline.ps1`. It fills `offline-packages\npm\store` with all packages.
3. Run `pnpm build` once. After it, Electron and the packing tools are in their caches:
   `%LOCALAPPDATA%\electron\Cache` and `%LOCALAPPDATA%\electron-builder\Cache`.
4. Copy to the other PC: this project with `offline-packages` and `content-dist`, the two caches (same folders), and the
   installers of Node.js and Python.

The pnpm store is transferred separately and is not replaced by `node_modules`.

## Install on the PC without internet

1. Install Node.js 22 and Python 3, and activate pnpm (`corepack prepare pnpm@12.4.2 --activate` needs its archive).
2. Run `.\scripts\install-offline.ps1`.
3. Start with `.\scripts\start-local.ps1` and open http://127.0.0.1:5173.

`pnpm kotlin` works without internet if the Gradle archive and the local Maven repository are on the PC (see
[DEVELOPMENT.md](DEVELOPMENT.md)).

## Limitations

- pnpm checks the lock file once with the npm registry. On a PC that never did this, an offline install can stop with
  `ERR_PNPM_NO_OFFLINE_META`; then copy pnpm's cache too: `%LOCALAPPDATA%\pnpm-cache`.
- A complete installation on a disconnected PC was not tested.
- Accounts and saved progress (`apps/api`) also need the MongoDB installer; without it use `.\scripts\start-local.ps1 -WebOnly`.
