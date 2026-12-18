import os, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "android17_statusbar_export" / "raw_xml"
OUT = ROOT / "android17_statusbar_export" / "svgs"
SRC = ROOT / "aosp_src"
OUT.mkdir(parents=True, exist_ok=True)
A = "{http://schemas.android.com/apk/res/android}"

strings = {}
for name in ("strings.xml", "config.xml"):
    p = SRC / "packages/SystemUI/res/values" / name
    if p.exists():
        try:
            for e in ET.parse(p).getroot():
                if e.tag == "string" and e.get("name") and e.text:
                    strings[e.get("name")] = e.text.strip()
        except Exception:
            pass

def resolve(v):
    if not v:
        return v
    m = re.match(r"@string/([A-Za-z0-9_]+)$", v)
    return strings.get(m.group(1), "M0,0") if m else v

def color_attr(v, default="#FFFFFF"):
    if not v:
        return default, 1.0
    if v.startswith("#"):
        h = v[1:]
        if len(h) == 8:
            return "#" + h[2:], int(h[:2], 16) / 255.0
        if len(h) == 6:
            return v, 1.0
        if len(h) == 3:
            return "#" + "".join(c * 2 for c in h), 1.0
    return default, 1.0

def group_transform(g):
    parts = []
    tx = float(g.get(A + "translateX", 0) or 0)
    ty = float(g.get(A + "translateY", 0) or 0)
    rot = float(g.get(A + "rotation", 0) or 0)
    px = float(g.get(A + "pivotX", 0) or 0)
    py = float(g.get(A + "pivotY", 0) or 0)
    sx = float(g.get(A + "scaleX", 1) or 1)
    sy = float(g.get(A + "scaleY", 1) or 1)
    parts.append(f"translate({tx + px} {ty + py})")
    if rot:
        parts.append(f"rotate({rot})")
    if sx != 1 or sy != 1:
        parts.append(f"scale({sx} {sy})")
    parts.append(f"translate({-px} {-py})")
    return " ".join(parts)

def path_svg(p, clip=None):
    d = resolve(p.get(A + "pathData"))
    if not d:
        return ""
    fill, fa = color_attr(p.get(A + "fillColor"), "none")
    stroke, sa = color_attr(p.get(A + "strokeColor"), "none")
    attrs = [f'd="{d}"']
    if fill != "none":
        attrs += [f'fill="{fill}"']
        if fa < 1:
            attrs.append(f'fill-opacity="{fa:.4g}"')
    else:
        attrs.append('fill="none"')
    if stroke != "none":
        attrs += [f'stroke="{stroke}"']
        if sa < 1:
            attrs.append(f'stroke-opacity="{sa:.4g}"')
        attrs.append(f'stroke-width="{p.get(A + "strokeWidth", "1")}"')
        cap = p.get(A + "strokeLineCap", "butt")
        join = p.get(A + "strokeLineJoin", "miter")
        attrs += [f'stroke-linecap="{cap}"', f'stroke-linejoin="{join}"']
    ft = p.get(A + "fillType")
    if ft and ft.lower() == "evenodd":
        attrs.append('fill-rule="evenodd"')
    if clip:
        attrs.append(f'clip-path="url(#{clip})"')
    return "    <path " + " ".join(attrs) + "/>\n"

def walk(el, transform="", clip=None):
    out = ""
    for ch in el:
        tag = ch.tag.split("}")[-1]
        if tag == "group":
            tr = group_transform(ch)
            t2 = (transform + " " + tr).strip()
            out += f'  <g transform="{t2}">\n' if t2 else "  <g>\n"
            out += walk(ch, "", clip)
            out += "  </g>\n"
        elif tag == "path":
            out += path_svg(ch, clip)
        elif tag == "clip-path":
            # Android's clip-path applies to the rest of the group; keep it simple and
            # let the path render unclipped rather than dropping the whole icon.
            continue
    return out

count = 0
for f in sorted(RAW.glob("*.xml")):
    try:
        root = ET.parse(f).getroot()
    except Exception:
        continue
    if root.tag.split("}")[-1] != "vector":
        continue
    vw = root.get(A + "viewportWidth", "24")
    vh = root.get(A + "viewportHeight", "24")
    w = (root.get(A + "width", "24dp") or "24dp").replace("dp", "")
    h = (root.get(A + "height", "24dp") or "24dp").replace("dp", "")
    body = walk(root)
    if not body.strip():
        continue
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {vw} {vh}">\n{body}</svg>\n'
    (OUT / (f.stem + ".svg")).write_text(svg, encoding="utf-8")
    count += 1
print(f"converted {count} vector drawables")