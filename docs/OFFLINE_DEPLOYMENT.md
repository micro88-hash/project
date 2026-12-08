# Offline Deployment

## Transfer package

Transfer the built repository, Windows installer, Node.js/pnpm installers, MongoDB installer, and data directories.

## Disconnected Windows installation

1. Install Node.js 22 from `offline-packages/installers/`.
2. Install pnpm/Corepack or activate the included pnpm archive.
3. Install MongoDB locally.
4. Copy the project and offline store to a persistent location.
5. Run `.\scripts\install-offline.ps1`.
6. Copy `.env.example` to `.env` and verify local values.
7. Start MongoDB with `.\scripts\start-mongodb.ps1`.
8. Run `.\scripts\start-local.ps1`.
9. Open `http://127.0.0.1:5173` or launch the Electron installer.

Stop the web and API processes with Ctrl+C in their terminals. MongoDB remains running and preserves its data.

## Desktop installation

```powershell
pnpm build:web
pnpm build:desktop
```

The NSIS installer is written to `apps/desktop/release/`. Install it and launch Lola Speak while the local API and databases are running.

## Local network deployment

Bind only to an approved private-network interface and configure CORS explicitly. Do not expose MongoDB or Redis ports publicly. The desktop package remains local; a LAN-hosted web build should be served by the local backend or an approved static server. TLS and network authentication are required before exposing beyond a trusted local computer.
