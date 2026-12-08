# Development

## Install dependencies

```powershell
corepack enable
corepack prepare pnpm@12.4.2 --activate
pnpm install --frozen-lockfile
Copy-Item .env.example .env
```

## Start MongoDB

Install MongoDB locally, then start the server:

```powershell
.\scripts\start-mongodb.ps1
```

MongoDB listens on `127.0.0.1:3000` and uses the `lolaDB` database. The API listens on port `3001` to avoid a port conflict. Set `MONGODB_URI` in `.env` if your MongoDB address differs.

The separately shared MongoDB startup script also uses port `3000`; ensure it is configured with the `lolaDB` database URI in `.env`.

## Start applications

Run these commands in separate terminals:

```powershell
pnpm dev:api
pnpm dev:web
```

Desktop development needs Vite running; start it in a third terminal with `pnpm dev:desktop`. MongoDB must be running before starting the API. Redis is optional and unused by current API functionality.

## Commands

```powershell
pnpm install
pnpm build
pnpm build:web
pnpm build:api
pnpm build:desktop
pnpm lint
pnpm typecheck
```
