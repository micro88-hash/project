import { spawn } from "node:child_process";
import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const desktopDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const main = join(desktopDirectory, "dist", "electron", "main.js");

// The "electron" package exports the absolute path of the platform's binary
// (electron.exe on Windows, electron on Linux, Electron.app on macOS).
const electronBin = createRequire(import.meta.url)("electron");

const args = [main];
if (process.platform === "linux" && !hasConfiguredSandbox(electronBin)) {
  // In node_modules chrome-sandbox is not owned by root with the setuid bit, so
  // Chromium refuses to start. Fine for local development; installed packages
  // (.deb) configure the sandbox properly.
  console.warn("chrome-sandbox is not setuid root; starting Electron with --no-sandbox for development.");
  args.push("--no-sandbox");
}

const child = spawn(electronBin, args, { cwd: desktopDirectory, stdio: "inherit" });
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
