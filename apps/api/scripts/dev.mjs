import { spawn, spawnSync } from "node:child_process";
import { watch, watchFile, unwatchFile } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apiDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDirectory = join(apiDirectory, "src");
const tsconfigPath = join(apiDirectory, "tsconfig.json");
const entryPath = join(apiDirectory, "dist", "main.js");
const require = createRequire(import.meta.url);
const tscPath = require.resolve("typescript/bin/tsc");

let server;
let debounce;
let stopping = false;

function rebuildAndRestart() {
  const result = spawnSync(
    process.execPath,
    [tscPath, "--project", tsconfigPath, "--pretty", "false"],
    { cwd: apiDirectory, stdio: "inherit" },
  );

  if (result.error) {
    console.error("Could not run TypeScript compiler:", result.error);
    return;
  }
  if (result.status !== 0) {
    console.error("API compilation failed; keeping the current server process.");
    return;
  }

  if (server) server.kill();
  server = spawn(process.execPath, [entryPath], {
    cwd: apiDirectory,
    stdio: "inherit",
    env: process.env,
  });
  server.on("error", (error) => console.error("Could not start API process:", error));
}

function scheduleRebuild() {
  clearTimeout(debounce);
  debounce = setTimeout(rebuildAndRestart, 150);
}

const sourceWatcher = watch(sourceDirectory, { recursive: true }, scheduleRebuild);
watchFile(tsconfigPath, { interval: 500 }, scheduleRebuild);
rebuildAndRestart();

function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(debounce);
  sourceWatcher.close();
  unwatchFile(tsconfigPath);
  if (server) server.kill();
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
