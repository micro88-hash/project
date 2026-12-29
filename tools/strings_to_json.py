"""res/values*/{strings,plurals,arrays}.xml -> apps/web/src/i18n/{en,ja,ru,zh}.json

%s, %d, %1$s ... become {0}, {1} ...; <plurals> become ICU texts; the texts of an array become name.0, name.1 ... Other markup is dropped.
Usage: python tools/strings_to_json.py
"""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from paths import ANDROID, ROOT

RES = ANDROID / "app/src/main/res"
OUT = ROOT / "apps/web/src/i18n"


def text(node) -> str:
    s = "".join(node.itertext())
    if not (s.strip().startswith('"') and s.strip().endswith('"')):
        s = re.sub(r"\s*\n\s*", " ", s).strip()  # as aapt: line breaks in the file are blanks
    else:
        s = s.strip()[1:-1]
    s = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), s)
    s = re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t"}.get(m[1], m[1]), s)
    n = -1

    def arg(m):
        nonlocal n
        if m[0] == "%%":
            return "%"
        if m[1]:
            return "{%d}" % (int(m[1]) - 1)
        n += 1
        return "{%d}" % n

    return re.sub(r"%(?:(\d+)\$)?(?:[-+0,#]*\d*(?:\.\d+)?[sdf]|%)", arg, s)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for lang, folder in {"en": "values", "ja": "values-ja", "ru": "values-ru", "zh": "values-zh"}.items():
        out = {}
        files = [RES / folder / f for f in ("strings.xml", "plurals.xml", "arrays.xml")]
        for node in [n for f in files if f.is_file() for n in ET.parse(f).getroot()]:
            if node.tag == "string":
                out[node.get("name")] = text(node)
            elif node.tag == "plurals":
                out[node.get("name")] = "{0, plural, %s}" % " ".join(
                    "%s {%s}" % (i.get("quantity"), text(i).replace("{0}", "#")) for i in node)
            elif node.tag == "string-array":
                out.update({f"{node.get('name')}.{n}": text(i) for n, i in enumerate(node)})
        (OUT / f"{lang}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
        print(lang, len(out))


if __name__ == "__main__":
    main()
