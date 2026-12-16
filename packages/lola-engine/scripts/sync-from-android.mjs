// Copies the conversation engine (C++ sources, content, models) from the Android project
// into this package, then applies the small patches the desktop build needs.
//
//   node scripts/sync-from-android.mjs <path-to-lola_chatting>
//
// The Android project stays the source of truth: edit the engine there and re-run this.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// pnpm forwards a "--" separator to the script; skip it.
const [sourceArg] = process.argv.slice(2).filter((arg) => arg !== "--");
const source = sourceArg && resolve(sourceArg);
if (!source || !existsSync(join(source, "engine-native", "src", "main", "cpp", "host.cpp"))) {
  console.error("usage: node scripts/sync-from-android.mjs <path-to-lola_chatting>");
  process.exit(2);
}

const copies = [
  { from: "engine-native/src/main/cpp", to: "native", skip: ["jni.cpp"] },
  { from: "app/src/main/assets/content", to: "content" },
  { from: "app/src/main/assets/models", to: "models" },
];

for (const { from, to, skip = [] } of copies) {
  const target = join(packageDir, to);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(join(source, from), target, {
    recursive: true,
    filter: (path) => !skip.some((name) => path.endsWith(name)),
  });
  console.log(`synced ${from} -> ${to}`);
}

// The question generator and its subtopics: tools/extra_content.py builds the extra seed content
// from the same frames.
for (const name of ["qbulk.py", "qbulk_specs.py"]) {
  mkdirSync(join(packageDir, "tools", "vendor"), { recursive: true });
  cpSync(join(source, "tools", name), join(packageDir, "tools", "vendor", name));
  console.log(`synced tools/${name} -> tools/vendor/${name}`);
}

// Desktop patches. Each anchor must match exactly once, so a changed upstream file fails loudly
// instead of being patched in the wrong place.
const patches = [
  {
    file: "native/onnx.cpp",
    why: "ONNX Runtime takes wide-character (UTF-16) model paths on Windows",
    edits: [
      {
        anchor: '#include <onnxruntime_c_api.h>\n',
        replace: `#include <onnxruntime_c_api.h>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#endif
`,
      },
      {
        anchor: "std::unique_ptr<OnnxSession> openOnnxSession(const std::string& path, int threads) {\n",
        replace: `#ifdef _WIN32
static std::wstring ortPath(const std::string& utf8) {
    const int n = MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), -1, nullptr, 0);
    std::wstring wide(n > 0 ? n - 1 : 0, L'\\0');
    if (n > 1) MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), -1, &wide[0], n);
    return wide;
}
#else
static const std::string& ortPath(const std::string& path) { return path; }
#endif

std::unique_ptr<OnnxSession> openOnnxSession(const std::string& path, int threads) {
`,
      },
      {
        anchor: "check(api().CreateSession(env(), path.c_str(), options, &session));",
        replace: "check(api().CreateSession(env(), ortPath(path).c_str(), options, &session));",
      },
    ],
  },
];

for (const { file, why, edits } of patches) {
  const path = join(packageDir, file);
  const crlf = readFileSync(path, "utf8").includes("\r\n");
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const { anchor, replace } of edits) {
    const count = text.split(anchor).length - 1;
    if (count !== 1) {
      console.error(`patch failed: ${file}: anchor found ${count} times:\n${anchor}`);
      process.exit(1);
    }
    text = text.replace(anchor, () => replace);
  }
  writeFileSync(path, crlf ? text.replace(/\n/g, "\r\n") : text);
  console.log(`patched ${file} (${why})`);
}
