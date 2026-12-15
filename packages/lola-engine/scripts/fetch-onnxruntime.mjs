// Downloads the ONNX Runtime release for this OS into third_party/onnxruntime/<platform>-<arch>/.
// Same version as the Android app (gradle/libs.versions.toml in the Android project).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ORT_VERSION = "1.32.0";

const assets = {
  "win32-x64": `onnxruntime-win-x64-${ORT_VERSION}.zip`,
  "linux-x64": `onnxruntime-linux-x64-${ORT_VERSION}.tgz`,
  "linux-arm64": `onnxruntime-linux-aarch64-${ORT_VERSION}.tgz`,
};

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const platformKey = `${process.platform}-${process.arch}`;
export const ortRoot = join(packageDir, "third_party", "onnxruntime", platformKey);

export async function fetchOnnxRuntime() {
  if (existsSync(join(ortRoot, "include", "onnxruntime_c_api.h"))) return ortRoot;
  const asset = assets[platformKey];
  if (!asset) throw new Error(`No ONNX Runtime download configured for ${platformKey}`);

  const url = `https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VERSION}/${asset}`;
  const work = join(packageDir, "third_party", "onnxruntime", `.download-${platformKey}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status} for ${url}`);
  const archive = join(work, asset);
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()));

  // bsdtar handles both .tgz and .zip; it ships with Windows 10+. Use it explicitly there, since
  // Git for Windows puts a GNU tar on PATH that cannot open zips. Relative paths: GNU tar reads
  // "C:..." as a remote host.
  const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  execFileSync(tar, ["-xf", asset], { cwd: work, stdio: "inherit" });
  const extracted = readdirSync(work, { withFileTypes: true }).find((entry) => entry.isDirectory() && entry.name.startsWith("onnxruntime-"))?.name;
  if (!extracted) throw new Error("Unexpected ONNX Runtime archive layout");
  rmSync(ortRoot, { recursive: true, force: true });
  renameSync(join(work, extracted), ortRoot);
  rmSync(work, { recursive: true, force: true });
  console.log(`ONNX Runtime ${ORT_VERSION} -> ${ortRoot}`);
  return ortRoot;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fetchOnnxRuntime().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
