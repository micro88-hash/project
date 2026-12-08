# Offline Development Setup

## Prepare on a connected Windows machine

1. Install and pin Node.js 22 and pnpm 12.4.2.
2. Run `.\scripts\prepare-offline.ps1`.
3. Download the MongoDB Windows installer matching the target architecture.
4. Add Node.js, pnpm, the MongoDB installer, and the complete repository to `offline-packages/`.
5. Copy `offline-packages/`, the source repository, and installers to the disconnected workstation.

The pnpm store is transferred separately and is not replaced by `node_modules`.

```powershell
corepack prepare pnpm@12.4.2 --activate
pnpm install --frozen-lockfile
pnpm fetch --store-dir ".\offline-packages\npm\store" --frozen-lockfile
```

The selected pnpm lockfile must exist. `pnpm fetch` downloads package artifacts into the exported store. Native binaries and Electron release artifacts may have platform-specific requirements and must be prepared for Windows.

## Limitations

- Electron Builder may invoke platform-specific tools and download Electron artifacts unless already in the pnpm/npm cache. Pre-download and test the exact Windows build.
- The MongoDB Windows installer, Node.js installer, and Corepack/pnpm assets must be independently transferred.
- Redis is not required for the current foundation. If future background processing requires it, prepare and test a Windows-compatible local Redis alternative separately.
