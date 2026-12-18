// Imports the Android 17 SystemUI/framework status-bar vectors used as visual references.
// Apache-2.0. Sources are listed in assets/icons/AOSP-SOURCES.md.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const SVG = path.join(ROOT, 'assets', 'icons');
const BASE = 'https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android17-release';

async function raw(p) {
  const r = await fetch(BASE + p + '?format=TEXT');
  if (!r.ok) throw new Error(p + ': HTTP ' + r.status);
  const bin = atob((await r.text()).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
function pathData(xml) { return [...xml.matchAll(/android:pathData="([^"]+)"/g)].map(m => m[1]); }
function num(t) { return parseFloat(t); }
function convert(d) {
  const toks = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  const out = [];
  let i = 0, cmd = '', cur = [0, 0], start = [0, 0], lastC = null, lastQ = null;
  const read = () => num(toks[i++]);
  while (i < toks.length) {
    if (/^[A-Za-z]$/.test(toks[i])) cmd = toks[i++];
    if (!cmd) throw new Error('path starts with a number: ' + d);
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'Z') { out.push('Z'); cur = start.slice(); cmd = ''; continue; }
    if (C === 'M') {
      let x = read(), y = read(); if (rel) { x += cur[0]; y += cur[1]; }
      out.push('M ' + x + ' ' + y); cur = [x, y]; start = [x, y]; lastC = lastQ = null; cmd = rel ? 'l' : 'L';
    } else if (C === 'L') {
      let x = read(), y = read(); if (rel) { x += cur[0]; y += cur[1]; }
      out.push('L ' + x + ' ' + y); cur = [x, y]; lastC = lastQ = null;
    } else if (C === 'H') {
      let x = read(); if (rel) x += cur[0];
      out.push('L ' + x + ' ' + cur[1]); cur = [x, cur[1]]; lastC = lastQ = null;
    } else if (C === 'V') {
      let y = read(); if (rel) y += cur[1];
      out.push('L ' + cur[0] + ' ' + y); cur = [cur[0], y]; lastC = lastQ = null;
    } else if (C === 'C') {
      let a = read(), b = read(), c = read(), d2 = read(), e = read(), f = read();
      if (rel) { a += cur[0]; b += cur[1]; c += cur[0]; d2 += cur[1]; e += cur[0]; f += cur[1]; }
      out.push('C ' + [a,b,c,d2,e,f].join(' ')); cur = [e, f]; lastC = [c, d2]; lastQ = null;
    } else if (C === 'S') {
      let c = read(), d2 = read(), e = read(), f = read();
      if (rel) { c += cur[0]; d2 += cur[1]; e += cur[0]; f += cur[1]; }
      const a = lastC ? 2 * cur[0] - lastC[0] : cur[0];
      const b = lastC ? 2 * cur[1] - lastC[1] : cur[1];
      out.push('C ' + [a,b,c,d2,e,f].join(' ')); cur = [e, f]; lastC = [c, d2]; lastQ = null;
    } else if (C === 'Q') {
      let c = read(), d2 = read(), e = read(), f = read();
      if (rel) { c += cur[0]; d2 += cur[1]; e += cur[0]; f += cur[1]; }
      out.push('Q ' + [c,d2,e,f].join(' ')); cur = [e, f]; lastQ = [c, d2]; lastC = null;
    } else if (C === 'T') {
      let e = read(), f = read(); if (rel) { e += cur[0]; f += cur[1]; }
      const c = lastQ ? 2 * cur[0] - lastQ[0] : cur[0];
      const d2 = lastQ ? 2 * cur[1] - lastQ[1] : cur[1];
      out.push('Q ' + [c,d2,e,f].join(' ')); cur = [e, f]; lastQ = [c, d2]; lastC = null;
    } else throw new Error('unsupported ' + cmd + ' in ' + d.slice(0, 80));
  }
  return out.join(' ');
}
function svg(viewBox, paths) {
  const els = paths.map(p => p.stroke
    ? `  <path d="${p.d}" fill="none" stroke="currentColor" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `  <path d="${p.d}" fill="currentColor" stroke="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${viewBox.split(' ')[2]}" height="${viewBox.split(' ')[3]}">\n${els.join('\n')}\n</svg>\n`;
}
function write(name, viewBox, paths) { fs.writeFileSync(path.join(SVG, name + '.svg'), svg(viewBox, paths)); }

// Wi-Fi: Android's four filled levels (0..4). WinRust keeps three visual tiers, using 1/2/4.
const wifi = {};
for (const lvl of [0, 1, 2, 3, 4]) {
  const xml = await raw(`/core/res/res/drawable/ic_wifi_signal_${lvl}.xml`);
  wifi[lvl] = pathData(xml).map(d => ({ d: convert(d) }));
}
write('aosp-wifi-1', '0 0 24 24', wifi[1]);
write('aosp-wifi-2', '0 0 24 24', wifi[2]);
write('aosp-wifi-4', '0 0 24 24', wifi[4]);
write('aosp-wifi-0', '0 0 24 24', wifi[0]);

// Cellular: the Android triangle with the clipped bar rectangles, resolved to filled polygons.
const cellOutline = { d: 'M22 2 L2 22 H22 Z', stroke: 1.8 };
const tri = (x) => ({ d: `M5 21 H${x} L${x} ${26 - x} Z` });
write('aosp-cell-1', '0 0 24 24', [cellOutline, tri(11)]);
write('aosp-cell-2', '0 0 24 24', [cellOutline, tri(14)]);
write('aosp-cell-4', '0 0 24 24', [{ d: 'M22 2 L2 22 H22 Z' }]);
write('aosp-cell-off', '0 0 24 24', [{ d: 'M22 2 L2 22 H22 Z', stroke: 1.8 }, { d: 'M4 4 L20 20', stroke: 1.4 }]);

// Pixel unified battery frame: 24 x 14, 1.5 stroke, from battery_unified_frame.xml + string.
const framePath = 'M2.75,3C2.75,1.757 3.757,0.75 5,0.75H20C21.795,0.75 23.25,2.205 23.25,4V10C23.25,11.795 21.795,13.25 20,13.25H5C3.757,13.25 2.75,12.243 2.75,11V3Z';
const capPath = 'M0,4C0,3.448 0.448,3 1,3H1.5V11H1C0.448,11 0,10.552 0,10V4Z';
write('aosp-battery-frame', '0 0 24 14', [{ d: convert(framePath), stroke: 1.5 }, { d: convert(capPath) }]);
const bolt = pathData(await raw('/packages/SystemUI/res/drawable/battery_unified_attr_charging.xml'))[0];
write('aosp-battery-bolt', '0 0 16 20', [{ d: convert(bolt) }]);

// Bluetooth and airplane mode status icons.
const bt = pathData(await raw('/packages/SystemUI/res/drawable/stat_sys_data_bluetooth_connected.xml'));
write('aosp-bluetooth', '0 0 17 16', bt.map(d => ({ d: convert(d) })));
const plane = pathData(await raw('/packages/SystemUI/res/drawable/stat_sys_airplane_mode.xml'));
write('aosp-airplane', '0 0 18 16', plane.map(d => ({ d: convert(d) })));

// Location and alarm.
const loc = pathData(await raw('/packages/SystemUI/res/drawable/ic_location.xml'));
write('aosp-location', '0 0 960 960', loc.map(d => ({ d: convert(d) })));
const alarmXml = await raw('/packages/SystemUI/res/drawable/ic_alarm.xml');
const alarm = pathData(alarmXml);
write('aosp-alarm', '0 0 960 960', alarm.map(d => ({ d: convert(d) })));

// Wi-Fi off and no-internet status icons.
const woff = pathData(await raw('/packages/SystemUI/res/drawable/ic_signal_wifi_off.xml'));
write('aosp-wifi-off', '0 0 960 960', woff.map(d => ({ d: convert(d) })));
const noinet = pathData(await raw('/packages/SystemUI/res/drawable/ic_signal_strength_zero_bar_no_internet.xml'));
write('aosp-no-internet', '0 0 24 24', noinet.map(d => ({ d: convert(d) })));

// Android 17 SystemUI status-bar Wi-Fi (vd_wifi.xml): three pieces — outer arc, inner arc, dot.
const vdWifi = await raw('/packages/SystemUI/res/drawable/vd_wifi.xml');
const named = (xml, name) => { const m = xml.match(new RegExp('android:name="' + name + '"[^>]*?android:pathData="([^"]+)"')); return m ? m[1] : null; };
const vd = (name) => named(vdWifi, name);
function affine(d, sx, sy, tx, ty) {
  const out = []; const toks = d.match(/[MLCQZ]|-?\d*\.?\d+/g) || []; let i = 0, cmd = '';
  const tx1 = (v) => Math.round((v * sx + tx) * 1000) / 1000;
  while (i < toks.length) {
    if (/^[MLCQZ]$/.test(toks[i])) cmd = toks[i++];
    if (cmd === 'Z') { out.push('Z'); cmd = ''; continue; }
    if (cmd === 'M' || cmd === 'L') { const x = +toks[i++], y = +toks[i++]; out.push(cmd + ' ' + tx1(x) + ' ' + tx1(y)); }
    else if (cmd === 'Q') { const a = +toks[i++], b = +toks[i++], c = +toks[i++], e = +toks[i++]; out.push('Q ' + [tx1(a), tx1(b), tx1(c), tx1(e)].join(' ')); }
    else if (cmd === 'C') { const v = []; for (let k = 0; k < 6; k++) v.push(tx1(+toks[i++])); out.push('C ' + v.join(' ')); }
    else throw new Error('affine: unsupported ' + cmd);
  }
  return out.join(' ');
}
const wLine1 = affine(convert(vd('line1')), 0.8, 0.8, -13.6, -13.6);
const wLine2 = affine(convert(vd('line2')), 0.8, 0.8, -13.6, -13.6);
const wDot = affine(convert(vd('circle')), 0.8, 0.8, -13.6, -13.6);
write('aosp-wifi-0', '0 0 24 24', [{ d: wLine1 }, { d: wLine2 }, { d: wDot }]);
write('aosp-wifi-1', '0 0 24 24', [{ d: wDot }]);
write('aosp-wifi-2', '0 0 24 24', [{ d: wLine2 }, { d: wDot }]);
write('aosp-wifi-4', '0 0 24 24', [{ d: wLine1 }, { d: wLine2 }, { d: wDot }]);
write('aosp-wifi-outer', '0 0 24 24', [{ d: wLine1 }]);
write('aosp-wifi-inner', '0 0 24 24', [{ d: wLine2 }]);
write('aosp-wifi-dot', '0 0 24 24', [{ d: wDot }]);
write('aosp-wifi-off', '0 0 24 24', [{ d: wLine1 }, { d: wLine2 }, { d: wDot }, { d: 'M4.5 19.5 L19.5 4.5', stroke: 1.8 }]);

// Cellular: four rounded vertical bars in the style of the Android 17 status bar reference.
const kk = 0.5522848;
function bar(x, top, w, bottom) {
  const r = w / 2, k = r * kk, x2 = x + w, y2 = bottom;
  return 'M ' + (x + r) + ' ' + top + ' C ' + (x + r + k) + ' ' + top + ' ' + x2 + ' ' + (top + r - k) + ' ' + x2 + ' ' + (top + r) +
    ' V ' + (y2 - r) + ' C ' + x2 + ' ' + (y2 - r + k) + ' ' + (x2 - r + k) + ' ' + y2 + ' ' + (x2 - r) + ' ' + y2 +
    ' H ' + (x + r) + ' C ' + (x + r - k) + ' ' + y2 + ' ' + x + ' ' + (y2 - r + k) + ' ' + x + ' ' + (y2 - r) +
    ' V ' + (top + r) + ' C ' + x + ' ' + (top + r - k) + ' ' + (x + r - k) + ' ' + top + ' ' + (x + r) + ' ' + top + ' Z';
}
const bars = [bar(3.6, 15.2, 3.0, 20.4), bar(8.2, 11.2, 3.0, 20.4), bar(12.8, 7.2, 3.0, 20.4), bar(17.4, 3.2, 3.0, 20.4)];
write('aosp-cell-0', '0 0 24 24', bars.map(d => ({ d })));
write('aosp-cell-1', '0 0 24 24', [{ d: bars[0] }]);
write('aosp-cell-2', '0 0 24 24', [{ d: bars[0] }, { d: bars[1] }]);
write('aosp-cell-4', '0 0 24 24', bars.map(d => ({ d })));
write('aosp-cell-off', '0 0 24 24', [...bars.map(d => ({ d })), { d: 'M4.5 19.5 L19.5 4.5', stroke: 1.8 }]);

fs.writeFileSync(path.join(SVG, 'AOSP-SOURCES.md'), `# Android 17 AOSP status icon sources

All files below are from AOSP (Apache License 2.0) and are used as visual references/adapted vectors:

- ${BASE}/core/res/res/drawable/ic_wifi_signal_0.xml … _4.xml
- ${BASE}/core/res/res/drawable/ic_signal_cellular_1_4_bar.xml … _4_4_bar.xml
- ${BASE}/packages/SystemUI/res/drawable/stat_sys_data_bluetooth_connected.xml
- ${BASE}/packages/SystemUI/res/drawable/stat_sys_airplane_mode.xml
- ${BASE}/packages/SystemUI/res/drawable/ic_location.xml
- ${BASE}/packages/SystemUI/res/drawable/ic_alarm.xml
- ${BASE}/packages/SystemUI/res/drawable/ic_signal_wifi_off.xml
- ${BASE}/packages/SystemUI/res/drawable/ic_signal_strength_zero_bar_no_internet.xml
- ${BASE}/packages/SystemUI/res/drawable/battery_unified_frame.xml
- ${BASE}/packages/SystemUI/res/drawable/battery_unified_frame_bg.xml
- ${BASE}/packages/SystemUI/res/drawable/battery_unified_attr_charging.xml
- ${BASE}/packages/SystemUI/src/com/android/systemui/battery/unified/BatteryLayersDrawable.kt
- ${BASE}/packages/SystemUI/src/com/android/systemui/battery/unified/BatteryFillDrawable.kt
- ${BASE}/packages/SystemUI/src/com/android/systemui/battery/unified/BatteryPercentTextOnlyDrawable.kt

License: Apache License, Version 2.0 — https://www.apache.org/licenses/LICENSE-2.0
The converted SVG files keep the original 24x24 / 24x14 / 17x16 / 18x16 / 960x960 proportions.
`);
console.log('imported AOSP vectors');