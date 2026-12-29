// pnpm server: starts MongoDB on port 3000 if it does not run yet, builds the server (apps/api) and starts it on port 3001.
// The web and PC apps save the learners' accounts and progress there. Ctrl+C ends the server; MongoDB goes on.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), windows = process.platform === 'win32';
const run = (command, args, shell = false) => {
  const r = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell });
  if (r.status !== 0) { console.error(r.error?.message ?? `${command} failed`); process.exit(1); }
};
if (!existsSync(`${root}.env`) && !process.env.MONGODB_URI) console.log('There is no .env: the server uses mongodb://127.0.0.1:3000/lolaDB.');
if (windows) run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/start-mongodb.ps1']); else run('bash', ['scripts/start-mongodb.sh']);
run('pnpm', ['--filter', '@lolaspeak/api', 'build'], windows);
const server = spawn(process.execPath, ['dist/main.js'], { cwd: `${root}apps/api`, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
