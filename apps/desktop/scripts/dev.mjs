// Starts the PC version from the sources: with the Vite server when "pnpm dev" is running, else with the built web app.
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const viteUrl = "http://127.0.0.1:5173";
const desktopDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };

if (!env.LOLA_DEV_URL && (await fetch(viteUrl).then((response) => response.ok, () => false))) env.LOLA_DEV_URL = viteUrl;
if (!env.LOLA_DEV_URL && !existsSync(join(desktopDirectory, "../web/dist/index.html"))) {
  console.error('There is no web app to show yet. Run "pnpm dev" in another terminal, or "pnpm build:web" once.');
  process.exit(1);
}
console.log(`Lola Speak with ${env.LOLA_DEV_URL ?? "the built web app (apps/web/dist)"}`);

// The "electron" package exports the absolute path of the platform's binary
// (electron.exe on Windows, electron on Linux, Electron.app on macOS).
const electronBin = createRequire(import.meta.url)("electron");

const args = [desktopDirectory, ...process.argv.slice(2)];
if (process.platform === "linux" && !hasConfiguredSandbox(electronBin)) {
  // In node_modules chrome-sandbox is not owned by root with the setuid bit, so
  // Chromium refuses to start. Fine for local development; installed packages
  // (.deb) configure the sandbox properly.
  console.warn("chrome-sandbox is not setuid root; starting Electron with --no-sandbox for development.");
  args.push("--no-sandbox");
}

const child = spawn(electronBin, args, { cwd: desktopDirectory, stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

function hasConfiguredSandbox(binary) {
  try {
    const sandbox = statSync(join(dirname(binary), "chrome-sandbox"));
    return sandbox.uid === 0 && (sandbox.mode & 0o4000) !== 0;
  } catch {
    return false;
  }
}
