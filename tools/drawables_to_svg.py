"""res/drawable/*.xml <vector> -> apps/web/src/icons.generated.ts

Converts the icons that the web sources use: every <Icon name="ic_..."> or 'ic_...' found under apps/web/src.
White and black fills become currentColor-friendly CSS (white -> currentColor); other colors are kept.
<shape>, <selector> and <layer-list> drawables are not icons: they are CSS in the web version.

Usage: python tools/drawables_to_svg.py            the icons the sources use
       python tools/drawables_to_svg.py --all DIR  every vector as one .svg file, to look at
"""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from paths import ANDROID, ROOT

RES = ANDROID / "app/src/main/res"
SRC = ROOT / "apps/web/src"
OUT = SRC / "icons.generated.ts"
A = "{http://schemas.android.com/apk/res/android}"
AAPT = "{http://schemas.android.com/aapt}"


def load_colors() -> dict:
    colors = {}
    for f in (RES / "values/colors.xml",):
        for c in ET.parse(f).getroot().iter("color"):
            colors[c.get("name")] = (c.text or "").strip()
    return colors


COLORS = load_colors()


def color(value):
    """(css color, opacity) of an Android color value."""
    if not value:
        return None, 1.0
    for _ in range(5):
        if value.startswith("@color/"):
            value = COLORS.get(value[7:], "#ffffff")
        elif value.startswith(("@android:color/", "?")):
            value = {"@android:color/black": "#000000", "@android:color/transparent": "#00000000"}.get(value, "#ffffff")
    h = value.lstrip("#")
    if len(h) in (3, 4):
        h = "".join(ch * 2 for ch in h)
    alpha = 1.0
    if len(h) == 8:
        alpha, h = round(int(h[:2], 16) / 255, 3), h[2:]
    return ("currentColor" if h.lower() in ("ffffff", "fff") else f"#{h.lower()}"), alpha


def num(v, default=0.0):
    return float(re.sub(r"(dp|dip|px|sp)$", "", v)) if v else default


class Svg:
    def __init__(self, prefix):
        self.prefix, self.defs, self.n = prefix, [], 0

    def paint(self, node, attr, name):
        for child in node.findall(f"{AAPT}attr"):
            if child.get("name") == f"android:{attr}":
                g = child.find("gradient")
                if g is not None:
                    return self.gradient(g), 1.0
        ref = node.get(A + attr)
        if ref and ref.startswith(("@color/", "@drawable/")) and ref.split("/")[1] not in COLORS:
            f = RES / ref[1:ref.index("/")] / f"{ref.split('/')[1]}.xml"
            if f.is_file():
                root = ET.parse(f).getroot()
                if root.tag == "gradient":
                    return self.gradient(root), 1.0
                item = root.findall("item")
                ref = item[-1].get(A + "color") if item else None
        return color(ref)

    def gradient(self, g):
        self.n += 1
        gid = f"{self.prefix}-{self.n}"
        stops = [(num(i.get(A + "offset")), i.get(A + "color")) for i in g.findall("item")]
        if not stops:
            stops = [(o, g.get(A + a)) for o, a in ((0, "startColor"), (0.5, "centerColor"), (1, "endColor")) if g.get(A + a)]
        body = ""
        for offset, c in stops:
            css, alpha = color(c)
            body += f'<stop offset="{offset:g}" stop-color="{"#fff" if css == "currentColor" else css}"' + (f' stop-opacity="{alpha:g}"' if alpha < 1 else "") + "/>"
        if g.get(A + "type") == "radial":
            head = f'radialGradient id="{gid}" cx="{g.get(A + "centerX")}" cy="{g.get(A + "centerY")}" r="{g.get(A + "gradientRadius")}"'
        else:
            head = f'linearGradient id="{gid}" ' + " ".join(f'{k}="{g.get(A + v, "0")}"' for k, v in (("x1", "startX"), ("y1", "startY"), ("x2", "endX"), ("y2", "endY")))
        self.defs.append(f'<{head} gradientUnits="userSpaceOnUse">{body}</{head.split()[0]}>')
        return f"url(#{gid})"

    def nodes(self, parent):
        out, clip = "", None
        for n in parent:
            if n.tag == "clip-path":
                self.n += 1
                clip = f"{self.prefix}-{self.n}"
                self.defs.append(f'<clipPath id="{clip}"><path d="{n.get(A + "pathData")}"/></clipPath>')
            elif n.tag == "group":
                t = ""
                px, py = num(n.get(A + "pivotX")), num(n.get(A + "pivotY"))
                tx, ty = num(n.get(A + "translateX")), num(n.get(A + "translateY"))
                sx, sy, r = num(n.get(A + "scaleX"), 1), num(n.get(A + "scaleY"), 1), num(n.get(A + "rotation"))
                if tx or ty or px or py:
                    t += f"translate({tx + px:g} {ty + py:g})"
                if r:
                    t += f"rotate({r:g})"
                if sx != 1 or sy != 1:
                    t += f"scale({sx:g} {sy:g})"
                if px or py:
                    t += f"translate({-px:g} {-py:g})"
                out += f'<g transform="{t}">{self.nodes(n)}</g>' if t else self.nodes(n)
            elif n.tag == "path":
                fill, fa = self.paint(n, "fillColor", "fill")
                stroke, sa = self.paint(n, "strokeColor", "stroke")
                fa *= num(n.get(A + "fillAlpha"), 1)
                sa *= num(n.get(A + "strokeAlpha"), 1)
                p = f'<path d="{" ".join((n.get(A + "pathData") or "").split())}" fill="{fill or "none"}"'
                if fill and fa < 1:
                    p += f' fill-opacity="{fa:g}"'
                if n.get(A + "fillType") == "evenOdd":
                    p += ' fill-rule="evenodd"'
                if stroke:
                    p += f' stroke="{stroke}" stroke-width="{n.get(A + "strokeWidth", "1")}"'
                    if sa < 1:
                        p += f' stroke-opacity="{sa:g}"'
                    for a, s in (("strokeLineCap", "stroke-linecap"), ("strokeLineJoin", "stroke-linejoin")):
                        if n.get(A + a):
                            p += f' {s}="{n.get(A + a)}"'
                out += p + "/>"
        return f'<g clip-path="url(#{clip})">{out}</g>' if clip else out


# drawables of whole buttons: the picture in the middle and nothing around it
EMPTY_BORDER = {"ic_close": 12, "ic_favorites_add_white_48": 12, "ic_menu_open": 12, "ic_profile": 12, "ic_setting": 10, "ic_stop_intonation": 12,
                "ic_translate_white": 12, "ic_ai_stars_gradient_48": 10, "ic_hidden_words": 7, "ic_listen_speak": 10, "ic_read_speak": 10}


def convert(path: Path):
    root = ET.parse(path).getroot()
    if root.tag != "vector":
        return None
    svg = Svg(path.stem)
    body = svg.nodes(root)
    if svg.defs:
        body = f"<defs>{''.join(svg.defs)}</defs>{body}"
    return [num(root.get(A + "viewportWidth")), num(root.get(A + "viewportHeight")), body]


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--all", type=Path)
    a = p.parse_args()
    if a.all:
        a.all.mkdir(parents=True, exist_ok=True)
        count = 0
        for f in sorted((RES / "drawable").glob("*.xml")):
            v = convert(f)
            if v:
                (a.all / f"{f.stem}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {v[0]:g} {v[1]:g}" color="#fff">{v[2]}</svg>', encoding="utf-8")
                count += 1
        print(count, "icons")
        return
    names = set()
    for f in [*SRC.rglob("*.tsx"), *SRC.rglob("*.ts")]:
        if f != OUT:
            names.update(re.findall(r"['\"]((?:ic|estimated_results|short_onboarding_what|level_check|test_check|gradient_button)_[a-z0-9_]+)['\"]", f.read_text(encoding="utf-8")))
    icons = {}
    for name in sorted(names):
        f = RES / "drawable" / f"{name}.xml"
        v = convert(f) if f.is_file() else None
        if not v:
            raise SystemExit(f"{name}: there is no vector drawable with this name")
        if name in EMPTY_BORDER:  # the size of an icon is the size of what one sees
            b = EMPTY_BORDER[name]
            v = [v[0] - 2 * b, v[1] - 2 * b, f'<g transform="translate(-{b} -{b})">{v[2]}</g>']
        icons[name] = v
    lines = "".join(f"  {json.dumps(n)}: {json.dumps(v, separators=(',', ':'))},\n" for n, v in icons.items())
    OUT.write_text("// Generated by tools/drawables_to_svg.py: [width, height, SVG].\n"
                   f"export const ICONS = {{\n{lines}}} as unknown as Record<string, [number, number, string]>;\n", encoding="utf-8", newline="\n")
    print(len(icons), "icons ->", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
