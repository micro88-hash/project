// Builds lola_engine for this OS into bin/<platform>-<arch>/, with ONNX Runtime next to it.
//
//   node scripts/build.mjs            (with ONNX Runtime; downloads it on first run)
//   node scripts/build.mjs --no-onnx  (lexical encoder + rule grammar only)
//
// Needs CMake and a C++17 compiler. On Windows the portable toolchain in <repo>/.toolchain/
// (LLVM-MinGW, CMake, Ninja) is used when present; on Ubuntu: apt install build-essential cmake.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchOnnxRuntime, platformKey } from "./fetch-onnxruntime.mjs";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = resolve(packageDir, "..", "..");
const withOnnx = !process.argv.includes("--no-onnx");
const isWindows = process.platform === "win32";

const env = { ...process.env };
const toolchain = join(repoDir, ".toolchain");
if (isWindows && existsSync(toolchain)) {
  const dirs = readdirSync(toolchain)
    .map((name) => join(toolchain, name))
    .flatMap((dir) => [join(dir, "bin"), dir])
    .filter((dir) => existsSync(join(dir, "cmake.exe")) || existsSync(join(dir, "clang++.exe")) || existsSync(join(dir, "ninja.exe")));
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = [...dirs, env[pathKey]].join(delimiter);
}

const has = (command) => {
  try {
    execFileSync(command, ["--version"], { env, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
if (!has("cmake")) {
  console.error(isWindows
    ? "CMake not found. Put LLVM-MinGW, CMake and Ninja in .toolchain/ (see docs/AI_CHAT.md) or on PATH."
    : "CMake not found. On Ubuntu: sudo apt install build-essential cmake");
  process.exit(1);
}

const ortRoot = withOnnx ? await fetchOnnxRuntime() : "";
const buildDir = join(packageDir, "build", platformKey);
const binDir = join(packageDir, "bin", platformKey);

const configure = ["-S", packageDir, "-B", buildDir, "-DCMAKE_BUILD_TYPE=Release", `-DORT_ROOT=${ortRoot.replace(/\\/g, "/")}`];
if (has("ninja")) configure.push("-G", "Ninja");
if (isWindows) configure.push("-DCMAKE_CXX_COMPILER=clang++");
execFileSync("cmake", configure, { env, stdio: "inherit" });
execFileSync("cmake", ["--build", buildDir, "--parallel"], { env, stdio: "inherit" });

rmSync(binDir, { recursive: true, force: true });
mkdirSync(binDir, { recursive: true });
const exe = isWindows ? "lola_engine.exe" : "lola_engine";
copyFileSync(join(buildDir, exe), join(binDir, exe));
if (withOnnx) {
  const libDir = join(ortRoot, "lib");
  for (const name of readdirSync(libDir)) {
    if (isWindows ? name.endsWith(".dll") : /^libonnxruntime\.so\.\d+\.\d+\.\d+$/.test(name)) {
      // On Linux the executable asks for the soname, libonnxruntime.so.1.
      const target = isWindows ? name : "libonnxruntime.so.1";
      copyFileSync(join(libDir, name), join(binDir, target));
    }
  }
}
console.log(`Built ${join(binDir, exe)}${withOnnx ? " with ONNX Runtime" : " (no ONNX Runtime)"}`);
