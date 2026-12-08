import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const electronBin = fileURLToPath(new URL("../node_modules/electron/dist/electron.exe", import.meta.url));
const main = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/electron/main.js");
const child = spawn(electronBin, [main], { cwd: resolve(dirname(fileURLToPath(import.meta.url)), ".."), stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
