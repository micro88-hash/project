#!/usr/bin/env python3
"""Generates packages/data/src/generated/{entities,daos}.ts from the Room entities and DAOs of the Android app.

    python tools/gen_dao_ts.py

- every @Entity and every data class a query returns becomes a TS interface plus a Shape (column names, converters,
  @Embedded and @Relation), which src/room.ts uses to map rows exactly the way Room does;
- every @Query keeps its SQL; :params are bound by name, and list params are expanded at run time;
- @Insert/@Update/@Upsert/@Delete keep their OnConflictStrategy.

@Transaction methods with a body are Kotlin code, not SQL. They are listed at the end of daos.ts and ported by hand.
"""
import re
import sys
from pathlib import Path

from paths import ANDROID, ROOT

DB = ANDROID / "app/src/main/java/com/lolaspeak/lolaspeak/database"
OUT = ROOT / "packages/data/src/generated"

NUM = {"Int", "Long", "Float", "Double", "Short"}
ENUMS = {"GrammarSpeakingPhraseContentKind", "GrammarExerciseType", "GrammarExerciseState", "ChatDifficulty"}


def strip_comments(t: str) -> str:
    # strings first, so that "//" inside a URL or SQL text is not taken for a comment
    pat = re.compile(r'"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|/\*[\s\S]*?\*/|//[^\n]*')
    return pat.sub(lambda m: m[0] if m[0].startswith('"') else " ", t)


def balanced(t: str, i: int) -> int:
    """Index just after the bracket that closes t[i]."""
    pairs = {"(": ")", "<": ">", "[": "]", "{": "}"}
    close, open_, depth = pairs[t[i]], t[i], 0
    while i < len(t):
        if t.startswith('"""', i):
            i = t.index('"""', i + 3) + 3
            continue
        if t[i] == '"':
            i += 1
            while t[i] != '"':
                i += 2 if t[i] == "\\" else 1
        elif t[i] == open_:
            depth += 1
        elif t[i] == close:
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise ValueError("unbalanced " + open_)


def split_top(t: str) -> list[str]:
    out, depth, start, i = [], 0, 0, 0
    while i < len(t):
        if t.startswith('"""', i):
            i = t.index('"""', i + 3) + 3
            continue
        c = t[i]
        if c == '"':
            i += 1
            while t[i] != '"':
                i += 2 if t[i] == "\\" else 1
        elif c in "([{<":
            depth += 1
        elif c in ")]}" or (c == ">" and t[i - 1] != "-"):
            depth -= 1
        elif c == "," and depth == 0:
            out.append(t[start:i])
            start = i + 1
        i += 1
    out.append(t[start:])
    return [x.strip() for x in out if x.strip()]


def annotations(t: str, i: int = 0):
    """Reads leading annotations of t[i:]; returns ({name: args}, index after them)."""
    found = {}
    while True:
        m = re.compile(r"\s*@(?:field:|get:)?([\w.]+)").match(t, i)
        if not m:
            return found, i
        i = m.end()
        args = ""
        if i < len(t) and t[i] == "(":
            end = balanced(t, i)
            args, i = t[i + 1:end - 1], end
        found[m[1]] = args


def kotlin_string(expr: str) -> str:
    parts = re.findall(r'"""([\s\S]*?)"""|"((?:[^"\\]|\\.)*)"', expr)
    return "".join(a if a else b.replace('\\"', '"').replace("\\n", "\n").replace("\\$", "$") for a, b in parts)


class Klass:
    def __init__(self, name, ann, props, csv):
        self.name, self.ann, self.props, self.csv = name, ann, props, csv
        self.table, self.pk, self.auto = None, [], False
        if "Entity" in ann:
            # tableName is also the first positional argument of @Entity
            m = re.search(r'tableName\s*=\s*"([^"]+)"', ann["Entity"]) or re.match(r'\s*"([^"]+)"', ann["Entity"])
            self.table = m[1] if m else name
            m = re.search(r"primaryKeys\s*=\s*\[([^\]]*)\]", ann["Entity"])
            self.pk = re.findall(r'"([^"]+)"', m[1]) if m else []
            for p in props:
                if "PrimaryKey" in p["ann"]:
                    self.pk.append(p["column"])
                    self.auto = "true" in p["ann"]["PrimaryKey"]


def read_classes() -> dict[str, Klass]:
    classes = {}
    t = strip_comments((DB / "BackendDatabase.kt").read_text("utf-8"))
    i = t.index("(", t.index("@Database"))
    registered = set(re.findall(r"(\w+)::class", t[i:balanced(t, i)]))
    for f in sorted(DB.rglob("*.kt")):
        t = strip_comments(f.read_text("utf-8"))
        for m in re.finditer(r"\b(?:data )?class (\w+)\s*\(", t):
            head = t[:m.start()]
            # annotations directly above the class
            start = len(head)
            for a in reversed(list(re.finditer(r"@[\w.]+", head))):
                _, end = annotations(head, a.start())
                if head[end:].strip() in ("", "internal", "private"):
                    start = a.start()
                else:
                    break
            ann, _ = annotations(head, start)
            body = t[m.end():balanced(t, m.end() - 1) - 1]
            props = []
            for raw in split_top(body):
                pa, i = annotations(raw)
                pm = re.match(r"\s*(?:private\s+|override\s+)?(?:val|var)\s+(\w+)\s*:\s*([\s\S]+)", raw[i:])
                if not pm:
                    continue
                typ = split_default(pm[2])
                col = re.search(r'name\s*=\s*"([^"]+)"', pa.get("ColumnInfo", ""))
                props.append({"name": pm[1], "type": re.sub(r"\s+", "", typ), "ann": pa,
                              "column": col[1] if col else pm[1]})
            if m[1] in classes and "Entity" not in ann:
                continue
            if "Entity" in ann and m[1] not in registered:
                del ann["Entity"]  # an @Entity class that @Database does not list has no table
            classes[m[1]] = Klass(m[1], ann, props, "WordsConverters" in ann.get("TypeConverters", ""))
    return classes


def split_default(t: str) -> str:
    depth = 0
    for i, c in enumerate(t):
        if c in "<(":
            depth += 1
        elif c in ">)":
            depth -= 1
        elif c == "=" and depth == 0:
            return t[:i]
    return t


def kind(typ: str, csv: bool) -> str:
    base = typ.rstrip("?")
    if base in NUM or base == "String" or base in ENUMS:
        return ""
    if base == "Boolean":
        return "bool"
    if base == "Date":
        return "date"
    if base == "ByteArray":
        return "blob"
    if base == "List<String>" and csv:
        return "csv"
    return "json"


def ts_type(typ: str, classes, shaped) -> str:
    null = " | null" if typ.endswith("?") else ""
    b = typ.rstrip("?")
    m = re.fullmatch(r"List<(.+)>", b)
    if m:
        inner = ts_type(m[1], classes, shaped)
        return (f"({inner})[]" if "|" in inner else f"{inner}[]") + null
    if b in NUM:
        return "number" + null
    if b == "Boolean":
        return "boolean" + null
    if b in ("String", "Date") or b in ENUMS:
        return "string" + null
    if b == "ByteArray":
        return "Uint8Array" + null
    if b in shaped:
        return b + null
    return "any"


def main() -> None:
    classes = read_classes()
    daos, queue, by_hand = [], [], []
    for f in sorted((DB / "dao").glob("*.kt")):
        t = strip_comments(f.read_text("utf-8"))
        name = re.search(r"\b(?:interface|abstract class)\s+(\w+)", t)[1]
        methods, i = [], t.index("{", t.index(name)) + 1
        while True:
            m = re.compile(r"\s*(?=@|(?:suspend\s+|abstract\s+|open\s+)*fun\b)").match(t, i)
            if not m or not t[m.end():].strip():
                break
            ann, i = annotations(t, m.end())
            fm = re.compile(r"\s*((?:suspend|abstract|open)\s+)*fun\s+(\w+)\s*\(").match(t, i)
            if not fm:
                raise SystemExit(f"{f.name}: cannot parse near {t[i:i + 80]!r}")
            end = balanced(t, fm.end() - 1)
            params = []
            for p in split_top(t[fm.end():end - 1]):
                pm = re.match(r"(\w+)\s*:\s*([\s\S]+)", p)
                params.append((pm[1], re.sub(r"\s+", "", split_default(pm[2]))))
            rm = re.compile(r"\s*:\s*([\w.]+(?:<[^\n{=]+>)?\??)").match(t, end)
            ret = re.sub(r"\s+", "", rm[1]) if rm else "Unit"
            i = rm.end() if rm else end
            bm = re.compile(r"\s*([{=])").match(t, i)
            if bm:
                if bm[1] == "{":
                    i = balanced(t, bm.end() - 1)
                else:
                    nm = re.compile(r"\n\s*(?=@|\}|(?:suspend\s+)?fun\b)").search(t, bm.end())
                    i = nm.start() if nm else len(t)
                by_hand.append(f"{name}.{fm[2]}")
                continue
            methods.append((fm[2], ann, params, ret))
        if not re.match(r"\s*\}", t[i:]):
            raise SystemExit(f"{f.name}: stopped early at {t[i:i + 100]!r}")
        daos.append((name, methods))
        for _, ann, params, ret in methods:
            for typ in [ret, *(p[1] for p in params)]:
                queue += re.findall(r"\w+", typ)

    # every class reachable from a DAO signature or from an @Embedded/@Relation property, plus all entities
    shaped, queue = {}, queue + [k for k, c in classes.items() if c.table]
    while queue:
        n = queue.pop()
        if n in shaped or n not in classes:
            continue
        shaped[n] = classes[n]
        for p in classes[n].props:
            if "Embedded" in p["ann"] or "Relation" in p["ann"]:
                queue += re.findall(r"\w+", p["type"])
                queue += re.findall(r"entity\s*=\s*(\w+)::class", p["ann"].get("Relation", ""))

    head = "// Generated by tools/gen_dao_ts.py from the Android Room sources. Do not edit.\n"
    ent = [head, "import type { Shape } from '../room.ts';\n"]
    for n in sorted(shaped):
        c = shaped[n]
        ent.append(f"export interface {n} {{")
        ent += [f"  {p['name']}: {ts_type(p['type'], classes, shaped)};" for p in c.props]
        ent.append("}")
    ent.append("\nexport const shapes: Record<string, Shape> = {")
    for n in sorted(shaped):
        c = shaped[n]
        cols, emb, rel = [], [], []
        for p in c.props:
            if "Ignore" in p["ann"]:
                continue
            base = re.sub(r"^List<(.+)>$", r"\1", p["type"].rstrip("?"))
            if "Embedded" in p["ann"]:
                m = re.search(r'prefix\s*=\s*"([^"]*)"', p["ann"]["Embedded"])
                emb.append(f"{{ p: '{p['name']}', shape: '{base}', prefix: '{m[1] if m else ''}', "
                           f"nullable: {str(p['type'].endswith('?')).lower()} }}")
            elif "Relation" in p["ann"]:
                a = p["ann"]["Relation"]
                if "associateBy" in a or "projection" in a:
                    raise SystemExit(f"{n}.{p['name']}: associateBy/projection is not supported")
                m = re.search(r"entity\s*=\s*(\w+)::class", a)
                table = classes[m[1] if m else base].table
                parent = re.search(r'parentColumn\s*=\s*"([^"]+)"', a)[1]
                child = re.search(r'entityColumn\s*=\s*"([^"]+)"', a)[1]
                many = p["type"].startswith("List<")
                scalar = base in NUM or base == "String"
                if scalar or not table:
                    raise SystemExit(f"{n}.{p['name']}: unsupported relation to {base}")
                rel.append(f"{{ p: '{p['name']}', shape: '{base}', table: '{table}', parent: '{parent}', "
                           f"child: '{child}', many: {str(many).lower()} }}")
            else:
                cols.append(f"['{p['name']}', '{p['column']}', '{kind(p['type'], c.csv)}']")
        bits = [f"cols: [{', '.join(cols)}]"]
        if emb:
            bits.append(f"embedded: [{', '.join(emb)}]")
        if rel:
            bits.append(f"relations: [{', '.join(rel)}]")
        if c.table:
            bits.append(f"table: '{c.table}', pk: {c.pk!r}, auto: {str(c.auto).lower()}")
        ent.append(f"  {n}: {{ {', '.join(bits)} }},")
    ent.append("};\n")

    out, used, nq = [], set(), 0
    for name, methods in daos:
        out.append(f"export class {name} {{\n  readonly db: Db;\n  constructor(db: Db) {{ this.db = db; }}\n")
        seen = set()
        for fn, ann, params, ret in methods:
            if fn in seen:  # a Kotlin overload: TypeScript needs another name
                fn += "By" + "And".join(x[0].upper() + x[1:] for x, _ in params)
            seen.add(fn)

            def ty(x):
                used.update(w for w in re.findall(r"\w+", x) if w in shaped)
                return ts_type(x, classes, shaped)
            sig = ", ".join(f"{p}: {ty(t)}" for p, t in params)
            args = "{ " + ", ".join(p for p, _ in params) + " }" if params else "{}"
            if "Query" in ann:
                nq += 1
                sql = re.sub(r"\s+", " ", kotlin_string(ann["Query"])).strip()
                if "`" in sql or "${" in sql:
                    sql_ts = repr(sql)
                else:
                    sql_ts = f"`{sql}`"
                write = not re.match(r"(?i)\s*(select|with)\b", sql)
                if write:
                    out.append(f"  {fn}({sig}): number {{ return write(this.db, {sql_ts}, {args}); }}")
                    continue
                base = re.sub(r"^List<(.+)>$", r"\1", ret.rstrip("?"))
                many = ret.startswith("List<")
                shape = f"'{base}'" if base in shaped else ("'boolean'" if base == "Boolean" else "null")
                if base not in shaped and base not in NUM | {"String", "Boolean"}:
                    raise SystemExit(f"{name}.{fn}: unknown return type {ret}")
                tsr = ty(ret)
                call = "list" if many else ("one" if ret.endswith("?") else "need")
                gen = ty(base)
                out.append(f"  {fn}({sig}): {tsr} {{ return {call}<{gen}>(this.db, {shape}, {sql_ts}, {args}); }}")
            else:
                op = next(k for k in ("Insert", "Update", "Upsert", "Delete") if k in ann)
                p, t = params[0]
                base = re.sub(r"^List<(.+)>$", r"\1", t.rstrip("?"))
                m = re.search(r"OnConflictStrategy\.(\w+)", ann[op])
                mode = {"Insert": m[1] if m else "ABORT", "Upsert": "REPLACE"}.get(op, op.upper())
                out.append(f"  {fn}({sig}): number {{ return save(this.db, '{base}', '{mode}', {p}); }}")
        out.append("}\n")
    out.append("// Kotlin @Transaction bodies, ported by hand in ../transactions.ts:\n//   " + "\n//   ".join(by_hand))
    dao = [head, "import { list, need, one, save, write, type Db } from '../room.ts';",
           f"import type {{ {', '.join(sorted(used))} }} from './entities.ts';\n", *out, ""]
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "entities.ts").write_text("\n".join(ent), "utf-8", newline="\n")
    (OUT / "daos.ts").write_text("\n".join(dao), "utf-8", newline="\n")
    print(f"{len(shaped)} classes ({sum(1 for c in shaped.values() if c.table)} tables), {nq} queries, "
          f"{len(by_hand)} methods to port by hand")


if __name__ == "__main__":
    sys.exit(main())
