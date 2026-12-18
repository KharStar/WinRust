import re
from pathlib import Path
root = Path(r"C:\Users\Admin\Documents\Default Project\WinRust")
src = root / "android17_statusbar_export/kotlin_drawing_code/packages/SystemUI/src/com/android/systemui/statusbar/pipeline/battery/shared/ui/BatteryGlyph.kt"
text = src.read_text(encoding="utf-8", errors="replace")
names = ["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine"]
out = root / "assets/icons"
for i, name in enumerate(names):
    m = re.search(r"data object " + name + r" : BatteryGlyph \{(.*?)\n    \}", text, re.S)
    if not m:
        print("missing", name); continue
    block = m.group(1)
    pm = re.search(r'addSvg\(\s*"([^"]+)"', block, re.S)
    wm = re.search(r"override val width: Float = ([0-9.]+)f", block)
    hm = re.search(r"override val height: Float = ([0-9.]+)f", block)
    if not (pm and wm and hm):
        print("incomplete", name); continue
    w, h = wm.group(1), hm.group(1)
    d = pm.group(1)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n  <path d="{d}" fill="currentColor" stroke="none"/>\n</svg>\n'
    (out / f"aosp-digit-{i}.svg").write_text(svg, encoding="utf-8")
    print(f"digit {i}: {w}x{h}")