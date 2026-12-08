# Lola Speak

Lola Speak is an offline-first English-learning monorepo for a React web application, Electron desktop application, NestJS backend, MongoDB, and Redis.

## Structure

- `apps/web` - React, Vite, Tailwind, and React Router frontend
- `apps/desktop` - Electron main, preload, and IPC foundation
- `apps/api` - local NestJS REST API
- `packages/shared-types` - shared TypeScript types
- `packages/api-client` - centralized Axios client
- `packages/ui` - shared React components
- `packages/shared-config` - local URLs and shared configuration
- `storage` - local media and learning resources
- `offline-packages` - transferable package and installer assets

## Prerequisites

- Windows 10/11
- Node.js 22 LTS
- pnpm 12.4.2
- MongoDB installed locally (URI: `mongodb://127.0.0.1:3000/lolaDB`)

## Quick start

```powershell
corepack enable
corepack prepare pnpm@12.4.2 --activate
Copy-Item .env.example .env
pnpm install --frozen-lockfile
.\scripts\start-mongodb.ps1
```

- Web: `http://127.0.0.1:5173`
- API: `http://127.0.0.1:3001/api/v1`
- Swagger: `http://127.0.0.1:3001/api/v1/docs`
- Health: `http://127.0.0.1:3001/api/v1/health`

In separate terminals, run `pnpm dev:api` and `pnpm dev:web`. Desktop development requires the Vite server; run `pnpm dev:desktop` in another terminal if needed.
The API connects directly to the local MongoDB instance using `MONGODB_URI`. Redis is not required by the current foundation; it can be installed locally later if background jobs are introduced.

Account registration and login are backed by MongoDB. Passwords are stored as scrypt hashes, and the API issues expiring HttpOnly session cookies. First-time accounts complete an English check and learning-preference quiz before reaching the dashboard. Password recovery, course management, pronunciation analysis, payments, admin features, AI, and cloud synchronization are not implemented yet.
