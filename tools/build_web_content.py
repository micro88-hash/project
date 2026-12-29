#!/usr/bin/env python3
"""Turns the obb/content/ of the Android project into content-dist/, the content pack of the web and PC versions.

    python tools/build_web_content.py [--src ../../LolaSpeak/obb/content] [--out content-dist]

- copies everything except model-en-us/ (Vosk, not used on web) and the SQL sources in database/
- makes sherpa/**/*.txt LF-only: a CRLF tokens.txt makes sherpa exit() and kills the speech worker silently
- copies the database and puts it in journal_mode=DELETE (opfs-sahpool has no WAL support)
- adds the tutor's sentence vectors to the database (tutor_vectors.mjs), which a new device would calculate for 30 s
- writes manifest.json; its "version" becomes ?v= on every content URL, so a new pack never shows stale files

The Android project is only read. Unchanged files are not copied again. Files that left the source are removed from the
output, but only if the previous manifest.json lists them, so nothing this script did not write is ever deleted.
"""
import argparse
import datetime
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from paths import ANDROID, ROOT

SKIP_DIRS = {"model-en-us"}
DB = "database/backend_no_tran.db"
VECTOR_MODEL = "minilm"  # the name under which the app saves the vectors (packages/speech)


def wanted(rel: str) -> bool:
    if rel.split("/")[0] in SKIP_DIRS:
        return False
    return not rel.startswith("database/") or rel == DB


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def replace(path: Path, data: bytes) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def convert_db(src: Path, dst: Path) -> None:
    tmp = dst.with_name(dst.name + ".tmp")
    shutil.copyfile(src, tmp)
    db = sqlite3.connect(tmp, isolation_level=None)
    try:
        mode = db.execute("PRAGMA journal_mode=DELETE").fetchone()[0]
        if mode != "delete":
            raise SystemExit(f"could not leave {mode} journal mode")
        db.execute("VACUUM")
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise SystemExit("integrity_check failed on the copied database")
    finally:
        db.close()
    os.replace(tmp, dst)


def add_vectors(out: Path) -> bool:
    """Without Node or the packages the pack still works: the device then calculates the vectors itself."""
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        result = Path(tmp) / "vectors.bin"
        try:
            subprocess.run(["node", "--experimental-strip-types", "--disable-warning=ExperimentalWarning",
                            str(ROOT / "tools/tutor_vectors.mjs"), str(result)],
                           check=True, env={**os.environ, "LOLA_CONTENT_DIR": str(out.resolve())})
        except (OSError, subprocess.CalledProcessError) as e:
            print(f"WARNING: no sentence vectors in this pack, the tutor's first start will be slow. "
                  f"Run 'pnpm install' and this script again. ({e})", file=sys.stderr)
            return False
        db = sqlite3.connect(out / DB)
        try:
            with db:
                db.execute("INSERT OR REPLACE INTO tutor_vector_cache (modelId, data, updatedAt) VALUES (?, ?, 0)",
                           (VECTOR_MODEL, result.read_bytes()))
        finally:
            db.close()
    return True


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", type=Path, default=ANDROID / "obb/content")
    ap.add_argument("--out", type=Path, default=ROOT / "content-dist")
    a = ap.parse_args()
    if not (a.src / DB).is_file():
        sys.exit(f"{a.src / DB} is missing")

    manifest_path = a.out / "manifest.json"
    old = json.loads(manifest_path.read_text("utf-8")) if manifest_path.is_file() else {"files": {}}
    sources = {p.relative_to(a.src).as_posix(): p for p in a.src.rglob("*") if p.is_file()}
    sources = {rel: p for rel, p in sources.items() if wanted(rel)}

    def one(item):
        rel, src = item
        dst = a.out / rel
        st = src.stat()
        stamp = f"{st.st_size}-{st.st_mtime_ns}"
        before = old["files"].get(rel)
        if before and before.get("src") == stamp and dst.is_file() and dst.stat().st_size == before["size"]:
            return rel, before, False
        dst.parent.mkdir(parents=True, exist_ok=True)
        if rel == DB:
            convert_db(src, dst)
        elif rel.startswith("sherpa/") and rel.endswith(".txt"):
            replace(dst, src.read_bytes().replace(b"\r\n", b"\n"))
        else:
            shutil.copyfile(src, dst)
        return rel, {"size": dst.stat().st_size, "sha256": sha256(dst), "src": stamp}, True

    with ThreadPoolExecutor(6) as pool:
        done = list(pool.map(one, sorted(sources.items())))
    files = {rel: info for rel, info, _ in done}
    changed = {rel for rel, _, new in done if new}

    # The vectors belong to the texts in the database and to the models in tutor/.
    vectors = hashlib.sha256("".join(f"{r}:{files[r]['src']}\n" for r in sorted(files)
                                     if r == DB or r.startswith("tutor/")).encode()).hexdigest()
    if DB in changed or old.get("vectors") != vectors:
        if DB not in changed:
            convert_db(sources[DB], a.out / DB)
            changed.add(DB)
        if not add_vectors(a.out):
            vectors = None
        files[DB] = {**files[DB], "size": (a.out / DB).stat().st_size, "sha256": sha256(a.out / DB)}

    removed = 0
    for rel in set(old["files"]) - set(files):
        target = (a.out / rel).resolve()
        if a.out.resolve() in target.parents and target.is_file():
            target.unlink()
            removed += 1

    db = sqlite3.connect(f"file:{(a.out / DB).as_posix()}?mode=ro", uri=True)
    user_version = db.execute("PRAGMA user_version").fetchone()[0]
    db.close()
    # The date alone would not change for two packs built on one day, so a hash of the contents is added.
    digest = hashlib.sha256("".join(f"{r}:{files[r]['sha256']}\n" for r in sorted(files)).encode()).hexdigest()[:8]
    if old.get("digest") == digest:
        version = old["version"]
    else:
        version = f"{user_version}-{datetime.date.today():%Y%m%d}-{digest}"
    manifest = {"version": version, "digest": digest, "dbVersion": user_version, "vectors": vectors,
                "totalSize": sum(f["size"] for f in files.values()), "files": files}
    replace(manifest_path, json.dumps(manifest, indent=0, sort_keys=True).encode())
    # the app reads this small file at every start
    replace(a.out / "version.json", json.dumps({"version": version, "dbVersion": user_version,
                                                "totalSize": manifest["totalSize"], "count": len(files)}).encode())
    print(f"{version}: {len(files)} files, {manifest['totalSize'] / 1e6:.0f} MB, "
          f"{len(changed)} written, {removed} removed")


if __name__ == "__main__":
    main()
