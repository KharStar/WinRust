// Generates assets/icons/*.svg (with --write) and common/src/icons_data.rs from them.
// Usage: node scripts/icons.mjs [--write]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SVG_DIR = path.join(ROOT, 'assets', 'icons');
const OUT_RS = path.join(ROOT, 'common', 'src', 'icons_data.rs');
const WRITE_SVG = process.argv.includes('--write');

// ---------- tiny geometry DSL (24 x 24 grid, absolute coordinates) ----------
const n = (v) => (Math.round(v * 100) / 100).toString();
const K = 0.5522848;
function circle(cx, cy, r) {
  const k = r * K;
  return [
    'M ' + n(cx - r) + ' ' + n(cy),
    'C ' + n(cx - r) + ' ' + n(cy - k) + ' ' + n(cx - k) + ' ' + n(cy - r) + ' ' + n(cx) + ' ' + n(cy - r),
    'C ' + n(cx + k) + ' ' + n(cy - r) + ' ' + n(cx + r) + ' ' + n(cy - k) + ' ' + n(cx + r) + ' ' + n(cy),
    'C ' + n(cx + r) + ' ' + n(cy + k) + ' ' + n(cx + k) + ' ' + n(cy + r) + ' ' + n(cx) + ' ' + n(cy + r),
    'C ' + n(cx - k) + ' ' + n(cy + r) + ' ' + n(cx - r) + ' ' + n(cy + k) + ' ' + n(cx - r) + ' ' + n(cy),
    'Z',
  ].join(' ');
}
function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const k = r * K;
  const x2 = x + w, y2 = y + h;
  return [
    'M ' + n(x + r) + ' ' + n(y),
    'H ' + n(x2 - r),
    'C ' + n(x2 - r + k) + ' ' + n(y) + ' ' + n(x2) + ' ' + n(y + r - k) + ' ' + n(x2) + ' ' + n(y + r),
    'V ' + n(y2 - r),
    'C ' + n(x2) + ' ' + n(y2 - r + k) + ' ' + n(x2 - r + k) + ' ' + n(y2) + ' ' + n(x2 - r) + ' ' + n(y2),
    'H ' + n(x + r),
    'C ' + n(x + r - k) + ' ' + n(y2) + ' ' + n(x) + ' ' + n(y2 - r + k) + ' ' + n(x) + ' ' + n(y2 - r),
    'V ' + n(y + r),
    'C ' + n(x) + ' ' + n(y + r - k) + ' ' + n(x + r - k) + ' ' + n(y) + ' ' + n(x + r) + ' ' + n(y),
    'Z',
  ].join(' ');
}
const C = (x, y, r) => circle(x, y, r);
const RR = (x, y, w, h, r) => rrect(x, y, w, h, r);
const F = (...ds) => ds.map((d) => ({ fill: true, d: Array.isArray(d) ? d.join(' ') : d }));

// ---------- the icon family: 24 x 24, 1.9 px stroke, round caps and joins ----------
const ICONS = {
  'menu': ['M4 7 H20', 'M4 12 H20', 'M4 17 H20'],
  'wifi': ['M3 9.4 C6 6.7 9 5.5 12 5.5 C15 5.5 18 6.7 21 9.4', 'M6.2 12.9 C8 11.3 10 10.5 12 10.5 C14 10.5 16 11.3 17.8 12.9', 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4', C(12, 19.1, 1.35)],
  'wifi-low': [C(12, 19.1, 1.35), 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4'],
  'wifi-medium': [C(12, 19.1, 1.35), 'M6.2 12.9 C8 11.3 10 10.5 12 10.5 C14 10.5 16 11.3 17.8 12.9', 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4'],
  'wifi-high': ['M3 9.4 C6 6.7 9 5.5 12 5.5 C15 5.5 18 6.7 21 9.4', 'M6.2 12.9 C8 11.3 10 10.5 12 10.5 C14 10.5 16 11.3 17.8 12.9', 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4', C(12, 19.1, 1.35)],
  'wifi-off': ['M3 9.4 C6 6.7 9 5.5 12 5.5 C15 5.5 18 6.7 21 9.4', 'M6.2 12.9 C8 11.3 10 10.5 12 10.5 C14 10.5 16 11.3 17.8 12.9', 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4', C(12, 19.1, 1.35), 'M4.2 19.8 L19.8 4.2'],
  'wifi-warning': ['M3 9.4 C6 6.7 9 5.5 12 5.5 C15 5.5 18 6.7 21 9.4', 'M6.2 12.9 C8 11.3 10 10.5 12 10.5 C14 10.5 16 11.3 17.8 12.9', 'M9.4 16.4 C10.2 15.6 11.1 15.2 12 15.2 C12.9 15.2 13.8 15.6 14.6 16.4', 'M12 16 V19.4', C(12, 21.1, 0.9)],
  'bluetooth': ['M8 7.5 L16 15.5 L12 19 V5 L16 8.5 L8 16.5'],
  'hotspot': [C(12, 12, 1.6), 'M8.6 8.4 C7.2 9.8 7.2 14.2 8.6 15.6', 'M5.6 5.4 C3 8 3 16 5.6 18.6', 'M15.4 8.4 C16.8 9.8 16.8 14.2 15.4 15.6', 'M18.4 5.4 C21 8 21 16 18.4 18.6'],
  'sun': [C(12, 12, 4), 'M12 2.8 V4.6', 'M12 19.4 V21.2', 'M2.8 12 H4.6', 'M19.4 12 H21.2', 'M5.5 5.5 L6.8 6.8', 'M17.2 17.2 L18.5 18.5', 'M18.5 5.5 L17.2 6.8', 'M6.8 17.2 L5.5 18.5'],
  'moon': F('M19.5 14.6 C18.3 15.1 17.1 15.4 15.8 15.4 C11.4 15.4 8 12 8 7.6 C8 6.3 8.3 5.1 8.9 4 C5.6 5.4 3.5 8.6 3.5 12.3 C3.5 17.2 7.5 21 12.3 21 C15.9 21 19 19 20.5 16 C20.9 15.2 20.4 14.4 19.5 14.6 Z'),
  'plane': F('M21 12 C21 11.2 20.3 10.8 19.5 10.8 H15 L10.8 3.8 C10.5 3.3 10 3 9.4 3 H8.5 C8 3 7.8 3.4 7.9 3.9 L9.8 10.8 H6 L4.5 8.8 H3.2 L3.9 12 L3.2 15.2 H4.5 L6 13.2 H9.8 L7.9 20.1 C7.8 20.6 8 21 8.5 21 H9.4 C10 21 10.5 20.7 10.8 20.2 L15 13.2 H19.5 C20.3 13.2 21 12.8 21 12 Z'),
  'chevron-down': ['M6 9.5 L12 15.5 L18 9.5'],
  'chevron-up': ['M6 14.5 L12 8.5 L18 14.5'],
  'chevron-right': ['M9.5 6 L15.5 12 L9.5 18'],
  'chevron-left': ['M14.5 6 L8.5 12 L14.5 18'],
  'plus': ['M12 5 V19', 'M5 12 H19'],
  'xmark': ['M6.5 6.5 L17.5 17.5', 'M17.5 6.5 L6.5 17.5'],
  'ellipsis': F(C(5.5, 12, 1.6), C(12, 12, 1.6), C(18.5, 12, 1.6)),
  'gear': ['M12 15.4 A 3.4 3.4 0 1 1 12 8.6 A 3.4 3.4 0 1 1 12 15.4 Z', 'M10.2 3.8 L10.6 2.4 L13.4 2.4 L13.8 3.8 L16 4.7 L17.3 4 L19.3 6 L18.6 7.3 L19.5 9.5 L21 9.9 L21 13 L19.5 13.4 L18.6 15.6 L19.3 16.9 L17.3 18.9 L16 18.2 L13.8 19.1 L13.4 20.6 L10.6 20.6 L10.2 19.1 L8 18.2 L6.7 18.9 L4.7 16.9 L5.4 15.6 L4.5 13.4 L3 13 L3 9.9 L4.5 9.5 L5.4 7.3 L4.7 6 L6.7 4 L8 4.7 Z'],
  'film': [RR(3.5, 5, 17, 14, 2.5), 'M8 5 V19', 'M16 5 V19', 'M3.5 12 H8', 'M16 12 H20.5'],
  'pin': ['M9 3.5 H15 L14 9 L18 13 V14.5 H6 V13 L10 9 Z', 'M12 14.5 V21'],
  'pin-filled': [...F('M9 3.5 H15 L14 9 L18 13 V14.5 H6 V13 L10 9 Z'), 'M12 14.5 V21'],
  'bag': [RR(5, 8, 14, 12, 2.5), 'M9 8 V6.5 C9 4.8 10.2 3.7 12 3.7 C13.8 3.7 15 4.8 15 6.5 V8'],
  'play': F('M8 5.2 C8 4.3 8.9 3.8 9.7 4.3 L19 11.1 C19.7 11.6 19.7 12.4 19 12.9 L9.7 19.7 C8.9 20.2 8 19.7 8 18.8 Z'),
  'pause': F(RR(7.2, 4.5, 3.4, 15, 1.5), RR(13.4, 4.5, 3.4, 15, 1.5)),
  'backward': F('M11.4 6 C11.4 5.2 12.5 4.8 13.2 5.3 L20 10.5 C20.6 10.9 20.6 11.7 20 12.1 L13.2 17.3 C12.5 17.8 11.4 17.4 11.4 16.6 Z', 'M3.4 6 C3.4 5.2 4.5 4.8 5.2 5.3 L12 10.5 C12.6 10.9 12.6 11.7 12 12.1 L5.2 17.3 C4.5 17.8 3.4 17.4 3.4 16.6 Z'),
  'forward': F('M12.6 6 C12.6 5.2 11.5 4.8 10.8 5.3 L4 10.5 C3.4 10.9 3.4 11.7 4 12.1 L10.8 17.3 C11.5 17.8 12.6 17.4 12.6 16.6 Z', 'M20.6 6 C20.6 5.2 19.5 4.8 18.8 5.3 L12 10.5 C11.4 10.9 11.4 11.7 12 12.1 L18.8 17.3 C19.5 17.8 20.6 17.4 20.6 16.6 Z'),
  'link': ['M10 14 C11.5 15.5 13.5 15.5 15 14 L18.5 10.5 C20 9 20 7 18.5 5.5 C17 4 15 4 13.5 5.5 L12 7', 'M14 10 C12.5 8.5 10.5 8.5 9 10 L5.5 13.5 C4 15 4 17 5.5 18.5 C7 20 9 20 10.5 18.5 L12 17'],
  'grid': [RR(3.5, 3.5, 7, 7, 2), RR(13.5, 3.5, 7, 7, 2), RR(3.5, 13.5, 7, 7, 2), RR(13.5, 13.5, 7, 7, 2)],
  'search': [C(10.5, 10.5, 6.3), 'M15.3 15.3 L20 20'],
  'camera': ['M4 8.5 C4 7.4 4.9 6.5 6 6.5 H8.2 L9.5 4.5 H14.5 L15.8 6.5 H18 C19.1 6.5 20 7.4 20 8.5 V17 C20 18.1 19.1 19 18 19 H6 C4.9 19 4 18.1 4 17 Z', C(12, 12.8, 3.5)],
  'arrow-right': ['M4 12 H20', 'M14 6 L20 12 L14 18'],
  'arrow-left': ['M20 12 H4', 'M10 6 L4 12 L10 18'],
  'arrow-up': ['M12 20 V4', 'M6 10 L12 4 L18 10'],
  'arrow-down': ['M12 4 V20', 'M6 14 L12 20 L18 14'],
  'arrow-up-right': ['M7 17 L17 7', 'M9 7 H17 V15'],
  'arrow-up-down': ['M8 4 V20', 'M4.5 7.5 L8 4 L11.5 7.5', 'M16 20 V4', 'M12.5 16.5 L16 20 L19.5 16.5'],
  'refresh': ['M20 11 C19.5 6.9 16.1 3.8 12 3.8 C8.7 3.8 5.8 5.6 4.3 8.3', 'M4 4 V8.5 H8.5', 'M4 13 C4.5 17.1 7.9 20.2 12 20.2 C15.3 20.2 18.2 18.4 19.7 15.7', 'M20 20 V15.5 H15.5'],
  'sync': ['M20 11 C19.5 6.9 16.1 3.8 12 3.8 C8.7 3.8 5.8 5.6 4.3 8.3', 'M4 4 V8.5 H8.5', 'M4 13 C4.5 17.1 7.9 20.2 12 20.2 C15.3 20.2 18.2 18.4 19.7 15.7', 'M20 20 V15.5 H15.5'],
  'restart': ['M20 12 C20 16.4 16.4 20 12 20 C7.6 20 4 16.4 4 12 C4 7.6 7.6 4 12 4 C14.8 4 17.2 5.4 18.7 7.5', 'M20 3.5 V8 H15.5'],
  'lock': [RR(5, 10.5, 14, 9.5, 2.5), 'M8.5 10.5 V7.5 C8.5 5.6 10 4 12 4 C14 4 15.5 5.6 15.5 7.5 V10.5'],
  'unlock': [RR(5, 10.5, 14, 9.5, 2.5), 'M8.5 10.5 V7.5 C8.5 5.6 10 4 12 4 C13.7 4 15.1 5.1 15.4 6.6'],
  'window': [RR(3, 4.5, 18, 15, 2.5), 'M3 9 H21'],
  'checkmark': ['M5 12.5 L10 17.5 L19.5 7'],
  'move': ['M12 3 V21', 'M3 12 H21', 'M9 6 L12 3 L15 6', 'M9 18 L12 21 L15 18', 'M6 9 L3 12 L6 15', 'M18 9 L21 12 L18 15'],
  'trash': ['M4.5 6.5 H19.5', 'M9.5 6.5 V4.8 C9.5 4 10 3.5 10.8 3.5 H13.2 C14 3.5 14.5 4 14.5 4.8 V6.5', 'M6.5 6.5 L7.2 18.6 C7.3 20 8 20.7 9.4 20.7 H14.6 C16 20.7 16.7 20 16.8 18.6 L17.5 6.5', 'M10 10.5 V16.8', 'M14 10.5 V16.8'],
  'volume-0': [...F('M11.5 5.2 C12.2 4.6 13.1 5 13.1 6 V18 C13.1 19 12.2 19.4 11.5 18.8 L7.2 15.2 H4.6 C3.5 15.2 2.8 14.5 2.8 13.4 V10.6 C2.8 9.5 3.5 8.8 4.6 8.8 H7.2 Z')],
  'volume-mute': [...F('M11.5 5.2 C12.2 4.6 13.1 5 13.1 6 V18 C13.1 19 12.2 19.4 11.5 18.8 L7.2 15.2 H4.6 C3.5 15.2 2.8 14.5 2.8 13.4 V10.6 C2.8 9.5 3.5 8.8 4.6 8.8 H7.2 Z'), 'M15.5 9.5 L20.5 14.5', 'M20.5 9.5 L15.5 14.5'],
  'volume-low': [...F('M11.5 5.2 C12.2 4.6 13.1 5 13.1 6 V18 C13.1 19 12.2 19.4 11.5 18.8 L7.2 15.2 H4.6 C3.5 15.2 2.8 14.5 2.8 13.4 V10.6 C2.8 9.5 3.5 8.8 4.6 8.8 H7.2 Z'), 'M15.6 9.4 C16.8 10.8 16.8 13.2 15.6 14.6'],
  'volume-medium': [...F('M11.5 5.2 C12.2 4.6 13.1 5 13.1 6 V18 C13.1 19 12.2 19.4 11.5 18.8 L7.2 15.2 H4.6 C3.5 15.2 2.8 14.5 2.8 13.4 V10.6 C2.8 9.5 3.5 8.8 4.6 8.8 H7.2 Z'), 'M15.2 9.2 C16.8 10.6 16.8 13.4 15.2 14.8', 'M17.8 6.7 C20.4 9.4 20.4 14.6 17.8 17.3'],
  'volume-high': [...F('M11.5 5.2 C12.2 4.6 13.1 5 13.1 6 V18 C13.1 19 12.2 19.4 11.5 18.8 L7.2 15.2 H4.6 C3.5 15.2 2.8 14.5 2.8 13.4 V10.6 C2.8 9.5 3.5 8.8 4.6 8.8 H7.2 Z'), 'M15 9.2 C16.5 10.6 16.5 13.4 15 14.8', 'M17.5 6.7 C20 9.4 20 14.6 17.5 17.3', 'M20 4.4 C23 8 23 16 20 19.6'],
  'cloud': ['M7 18.5 C4.5 18.5 2.8 16.6 2.8 14.2 C2.8 12 4.4 10.3 6.5 10 C7.2 6.9 9.8 4.7 12.9 4.7 C16.4 4.7 19.3 7.4 19.5 10.8 C21.1 11.3 22.3 12.8 22.3 14.6 C22.3 16.8 20.7 18.5 18.6 18.5 Z'],
  'terminal': [RR(3, 4.5, 18, 15, 2.5), 'M7 9 L10.5 12 L7 15', 'M12.5 15 H17'],
  'keyboard': [RR(2.5, 6, 19, 12, 2.5), 'M6 10 H6.2', 'M9.5 10 H9.7', 'M13 10 H13.2', 'M16.5 10 H16.7', 'M8.5 14.2 H15.5'],
  'paintbrush': ['M15.5 4.5 L19.5 8.5 L10.5 17.5 L6.5 13.5 Z', 'M13 6.5 L17.5 11', 'M6.5 13.5 C4.5 13.5 3.5 15 3.5 17 C3.5 18.5 3 20 2.5 20.5 C4.5 20.5 6.5 20 7.5 18.5 C8.2 17.5 8.2 16.2 7.5 15.5'],
  'cpu': [RR(7, 7, 10, 10, 2), RR(10, 10, 4, 4, 0.8), 'M9.5 3.5 V7', 'M14.5 3.5 V7', 'M9.5 17 V20.5', 'M14.5 17 V20.5', 'M3.5 9.5 H7', 'M3.5 14.5 H7', 'M17 9.5 H20.5', 'M17 14.5 H20.5'],
  'globe': [C(12, 12, 8.5), 'M3.5 12 H20.5', 'M12 3.5 C9.5 6 8.5 8.8 8.5 12 C8.5 15.2 9.5 18 12 20.5 C14.5 18 15.5 15.2 15.5 12 C15.5 8.8 14.5 6 12 3.5 Z'],
  'accessibility': [C(12, 5.5, 2), 'M5 9.5 C7.5 10.5 9.8 11 12 11 C14.2 11 16.5 10.5 19 9.5', 'M12 11 V15', 'M12 15 L8.5 20', 'M12 15 L15.5 20'],
  'person': [C(12, 8, 3.5), 'M5 20 C5 16.4 8 14 12 14 C16 14 19 16.4 19 20'],
  'clipboard': [RR(5, 5, 14, 15.5, 2.5), 'M9 5 V4.2 C9 3.5 9.5 3 10.2 3 H13.8 C14.5 3 15 3.5 15 4.2 V5', 'M9 5 H15', 'M9 11 H15', 'M9 15 H13'],
  'calendar': [RR(3.5, 5, 17, 15.5, 2.5), 'M3.5 10 H20.5', 'M8 3 V6.5', 'M16 3 V6.5'],
  'palette': ['M12 3 C7 3 3 7 3 12 C3 17 7 21 12 21 C13.3 21 14 20.2 14 19.2 C14 18 13 17.6 13 16.5 C13 15.5 13.8 15 15 15 H17 C19.3 15 21 13.4 21 11 C21 6.5 17 3 12 3 Z', C(8.6, 11.5, 1.3), C(11.3, 7.4, 1.3), C(16.1, 7.8, 1.3), C(17.5, 12, 1.3)],
  'undo': ['M8 5 L4 9 L8 13', 'M4 9 H14 C17.3 9 20 11.7 20 15 C20 18.3 17.3 21 14 21'],
  'open-with': ['M13 4 H20 V11', 'M20 4 L11 13', 'M10 6 H6.5 C5.1 6 4 7.1 4 8.5 V17.5 C4 18.9 5.1 20 6.5 20 H15.5 C16.9 20 18 18.9 18 17.5 V14'],
  'eye': ['M2.8 12 C5.3 7.8 8.5 5.8 12 5.8 C15.5 5.8 18.7 7.8 21.2 12 C18.7 16.2 15.5 18.2 12 18.2 C8.5 18.2 5.3 16.2 2.8 12 Z', C(12, 12, 3)],
  'warning': ['M10.4 4.8 C11.1 3.6 12.9 3.6 13.6 4.8 L21 17.4 C21.7 18.6 20.8 20.2 19.4 20.2 H4.6 C3.2 20.2 2.3 18.6 3 17.4 Z', 'M12 9.5 V14', C(12, 17.1, 1.1)],
  'tag': ['M3.5 11.5 V5 C3.5 4.2 4.2 3.5 5 3.5 H11.5 L20.5 12.5 L12.5 20.5 Z', C(7.8, 7.8, 1.4)],
  'taskview': [RR(3.2, 5, 12, 10, 2), RR(8.8, 9, 12, 10, 2)],
  'power': ['M12 3.5 V11', 'M7.2 6.3 C4.8 8 3.5 10.4 3.5 13.2 C3.5 17.9 7.3 21 12 21 C16.7 21 20.5 17.9 20.5 13.2 C20.5 10.4 19.2 8 16.8 6.3'],
  'shield': ['M12 3.5 L19.5 6.2 V11.5 C19.5 16 16.4 19.5 12 21 C7.6 19.5 4.5 16 4.5 11.5 V6.2 Z'],
  'captions': [RR(3, 5.5, 18, 13, 2.5), 'M10 10 C9.5 9.4 8.8 9.2 8 9.2 C6.6 9.2 5.8 10.3 5.8 12 C5.8 13.7 6.6 14.8 8 14.8 C8.8 14.8 9.5 14.6 10 14', 'M18.2 10 C17.7 9.4 17 9.2 16.2 9.2 C14.8 9.2 14 10.3 14 12 C14 13.7 14.8 14.8 16.2 14.8 C17 14.8 17.7 14.6 18.2 14'],
  'display': [RR(3, 4.5, 18, 13, 2.5), 'M12 17.5 V20.5', 'M8 20.5 H16'],
  'hifispeaker': [RR(5, 3, 14, 18, 3.5), C(12, 9, 2.8), C(12, 16, 1.6)],
  'info': [C(12, 12, 8.5), 'M12 11 V16.5', C(12, 7.8, 1.1)],
  'house': ['M3.5 11 L12 4 L20.5 11', 'M5.5 9.8 V19 C5.5 19.6 6 20 6.5 20 H9.5 V14.5 H14.5 V20 H17.5 C18 20 18.5 19.6 18.5 19 V9.8'],
  'clock': [C(12, 12, 8.5), 'M12 7.5 V12 L15.5 14'],
  'ethernet': ['M8 4 V8', 'M12 4 V8', 'M16 4 V8', 'M6 8 H18 V11 C18 13.8 15.8 16 13 16 H11 C8.2 16 6 13.8 6 11 Z', 'M12 16 V20.5'],
  'battery': [RR(2.5, 7.5, 16.5, 9, 2.5), 'M21.5 10.5 V13.5', ...F(RR(5, 10, 8, 4, 1))],
  'battery-empty': [RR(2.5, 7.5, 16.5, 9, 2.5), 'M21.5 10.5 V13.5'],
  'battery-charging': [RR(2.5, 7.5, 16.5, 9, 2.5), 'M21.5 10.5 V13.5', ...F('M12.8 8.2 L8.8 12.8 H11.6 L10.8 16.2 L15.2 11.4 H12.2 Z')],
  'scale': ['M14.5 4.5 H19.5 V9.5', 'M19.5 4.5 L13 11', 'M9.5 19.5 H4.5 V14.5', 'M4.5 19.5 L11 13'],
  'folder': ['M3 7 C3 5.6 3.7 5 5 5 H8.6 C9.4 5 9.9 5.2 10.4 5.8 L11.6 7 H19 C20.3 7 21 7.7 21 9 V17 C21 18.3 20.3 19 19 19 H5 C3.7 19 3 18.3 3 17 Z'],
  'folder-plus': ['M3 7 C3 5.6 3.7 5 5 5 H8.6 C9.4 5 9.9 5.2 10.4 5.8 L11.6 7 H19 C20.3 7 21 7.7 21 9 V17 C21 18.3 20.3 19 19 19 H5 C3.7 19 3 18.3 3 17 Z', 'M12 11.5 V15.5', 'M10 13.5 H14'],
  'folder-open': ['M3 8 C3 6.7 3.7 6 5 6 H8.6 C9.4 6 9.9 6.2 10.4 6.8 L11.6 8 H18 C19.3 8 20 8.7 20 10 V10.5', 'M3 8 V17 C3 18.3 3.7 19 5 19 H18.5 C19.4 19 20 18.5 20.2 17.7 L21.5 12.3 C21.7 11.5 21.2 11 20.4 11 H6 Z'],
  'scissors': [C(6.5, 17.5, 2.2), C(17.5, 17.5, 2.2), 'M8 16 L18 4.5', 'M16 16 L6 4.5'],
  'copy': [RR(8.5, 8.5, 11, 11.5, 2.2), 'M15.5 8.5 V6.5 C15.5 5.2 14.7 4.5 13.5 4.5 H6.2 C5 4.5 4.2 5.2 4.2 6.5 V15.5 C4.2 16.7 5 17.5 6.2 17.5 H8.5'],
  'sort-name': ['M4 7 H12', 'M4 12 H10', 'M4 17 H8', 'M17 5 V19', 'M14 16 L17 19 L20 16'],
  'music': ['M9 17.5 V6 L19 4 V15.5', ...F(C(6.8, 17.5, 2.8), C(16.8, 15.5, 2.8))],
  'phone': [RR(7, 2.5, 10, 19, 2.5), 'M10.5 18.5 H13.5'],
  'calculator': [RR(5, 3, 14, 18, 2.5), 'M5 8 H19', 'M8.5 11.5 H8.7', 'M12 11.5 H12.2', 'M15.5 11.5 H15.7', 'M8.5 15 H8.7', 'M12 15 H12.2', 'M15.5 15 H15.7', 'M8.5 18 H8.7', 'M12 18 H12.2', 'M15.5 18 H15.7'],
  'bookmark': ['M6.5 4.5 C6.5 3.7 7.2 3 8 3 H16 C16.8 3 17.5 3.7 17.5 4.5 V21 L12 17.2 L6.5 21 Z'],
  'context-menu': [RR(3.5, 4.5, 17, 15, 2.5), 'M3.5 9 H20.5', 'M7 12.5 H17', 'M7 15.5 H14'],
  'timer': [C(12, 13.5, 7), 'M12 13.5 V9.8', 'M9.5 3.5 H14.5', 'M12 3.5 V6.5', 'M18.5 6 L20 7.5'],
  'code': ['M8.5 7 L3.5 12 L8.5 17', 'M15.5 7 L20.5 12 L15.5 17', 'M13.5 4.5 L10.5 19.5'],
  'bolt': F('M13.4 2.6 L4.8 13 C4.3 13.6 4.6 14.2 5.4 14.2 H10.6 L8.9 20.8 C8.7 21.7 9.6 22.1 10.2 21.4 L19.2 10.8 C19.7 10.2 19.4 9.6 18.6 9.6 H13.4 L14.7 3.3 C14.9 2.4 14 1.9 13.4 2.6 Z'),
  'wrench': ['M14.5 6.5 C14.5 4.6 16 3 17.9 3 C18.5 3 19.1 3.2 19.6 3.4 L16.8 6.2 L17.8 7.2 L20.6 4.4 C20.8 4.9 21 5.5 21 6.1 C21 8 19.4 9.5 17.5 9.5 C17.1 9.5 16.7 9.4 16.4 9.3 L6.5 19.2 C5.9 19.8 5 19.8 4.4 19.2 L4 18.8 C3.4 18.2 3.4 17.3 4 16.7 L13.9 6.8'],
  'gauge': ['M4 17 C3.2 15.8 2.8 14.3 2.8 12.8 C2.8 7.7 6.9 3.6 12 3.6 C17.1 3.6 21.2 7.7 21.2 12.8 C21.2 14.3 20.8 15.8 20 17', 'M12 13.5 L16.5 9', C(12, 13.5, 1.5)],
  'list': ['M8.5 6.5 H20', 'M8.5 12 H20', 'M8.5 17.5 H20', C(4.5, 6.5, 1.2), C(4.5, 12, 1.2), C(4.5, 17.5, 1.2)],
  'sliders': ['M4 7 H8', 'M12 7 H20', 'M4 12 H14', 'M18 12 H20', 'M4 17 H6', 'M10 17 H20', C(10, 7, 2), C(16, 12, 2), C(8, 17, 2)],
  'log': [RR(4.5, 3.5, 15, 17, 2.5), 'M8 8.5 H16', 'M8 12 H16', 'M8 15.5 H13'],
  'doc-list': ['M6.5 3.5 H13.5 L18 8 V18.5 C18 19.6 17.1 20.5 16 20.5 H8 C6.9 20.5 6 19.6 6 18.5 V5 C6 4.2 6.2 3.5 6.5 3.5 Z', 'M13.5 3.5 V8 H18', 'M9 12.5 H15', 'M9 16 H13'],
  'doc-text': ['M6.5 3.5 H13.5 L18 8 V18.5 C18 19.6 17.1 20.5 16 20.5 H8 C6.9 20.5 6 19.6 6 18.5 V5 C6 4.2 6.2 3.5 6.5 3.5 Z', 'M13.5 3.5 V8 H18', 'M9 12 H15', 'M9 15.5 H15'],
  'pencil': ['M4.5 19.5 L5.5 15.2 L15.8 4.9 C16.6 4.1 17.8 4.1 18.6 4.9 L19.1 5.4 C19.9 6.2 19.9 7.4 19.1 8.2 L8.8 18.5 Z', 'M14 6.7 L17.3 10'],
  'puzzle': ['M9.5 4 C9.5 2.9 10.4 2 11.5 2 C12.6 2 13.5 2.9 13.5 4 V5 H16.5 C17.6 5 18.5 5.9 18.5 7 V9.5 H19.5 C20.6 9.5 21.5 10.4 21.5 11.5 C21.5 12.6 20.6 13.5 19.5 13.5 H18.5 V17 C18.5 18.1 17.6 19 16.5 19 H13.5 V19.5 C13.5 20.6 12.6 21.5 11.5 21.5 C10.4 21.5 9.5 20.6 9.5 19.5 V19 H6.5 C5.4 19 4.5 18.1 4.5 17 V13.5 H5 C6.1 13.5 7 12.6 7 11.5 C7 10.4 6.1 9.5 5 9.5 H4.5 V7 C4.5 5.9 5.4 5 6.5 5 H9.5 Z'],
  'bell': ['M6 10 C6 6.5 8.5 4 12 4 C15.5 4 18 6.5 18 10 C18 14 19.5 15.5 20 17 H4 C4.5 15.5 6 14 6 10 Z', 'M10 20 C10.5 20.8 11.2 21.2 12 21.2 C12.8 21.2 13.5 20.8 14 20'],
  'photo': [RR(3, 4.5, 18, 15, 2.5), 'M3 16.5 L8.5 11.5 L12.5 15.5 L15.5 13 L21 17.5', C(8.5, 9, 1.5)],
  'startup': [C(12, 12, 8.5), 'M12 16 V8', 'M8.5 11.5 L12 8 L15.5 11.5'],
  'drive': [RR(3, 6, 18, 12, 2.5), 'M3 12.5 H21', C(7, 15.2, 1.1)],
  'hibernate': ['M3.5 18.5 V6.5', 'M3.5 14.5 H20.5 V18.5', 'M20.5 14.5 V12 C20.5 11.2 19.8 10.5 19 10.5 H11 V14.5', C(6.5, 12, 1.6)],
};

// ---------- legacy Segoe Fluent Icons / MDL2 code point -> semantic icon ----------
const LEGACY = {
  E700: 'menu', E701: 'wifi', E702: 'aosp-bluetooth', E704: 'hotspot', E706: 'sun', E708: 'moon', E709: 'aosp-airplane',
  E70D: 'chevron-down', E70E: 'chevron-up', E70F: 'plus', E710: 'plus', E711: 'xmark', E712: 'ellipsis',
  E713: 'gear', E714: 'film', E718: 'pin', E719: 'bag', E71A: 'play', E71B: 'link', E71D: 'grid', E721: 'search',
  E722: 'camera', E72A: 'arrow-right', E72B: 'arrow-left', E72C: 'refresh', E72E: 'lock', E737: 'window',
  E73E: 'checkmark', E740: 'move', E74A: 'arrow-up', E74B: 'arrow-down', E74D: 'trash', E74F: 'volume-mute',
  E753: 'cloud', E756: 'terminal', E765: 'keyboard', E767: 'volume-high', E768: 'play', E769: 'pause',
  E76C: 'chevron-right', E771: 'paintbrush', E772: 'cpu', E774: 'globe', E775: 'globe', E776: 'accessibility',
  E777: 'restart', E77B: 'person', E77F: 'clipboard', E787: 'calendar', E790: 'palette', E7A7: 'undo',
  E7AC: 'open-with', E7B3: 'eye', E7BA: 'warning', E7C3: 'tag', E7C4: 'taskview', E7E8: 'power', E7EF: 'shield',
  E7F0: 'captions', E7F4: 'display', E7F5: 'hifispeaker', E7F8: 'info', E80A: 'grid', E80F: 'house',
  E81C: 'clock', E838: 'arrow-up-right', E839: 'ethernet', E83D: 'shield', E83E: 'battery-charging', E83F: 'battery',
  E840: 'pin-filled', E890: 'eye', E892: 'backward', E91B: 'photo', E8E5: 'folder-open', E893: 'forward', E894: 'trash', E895: 'sync', E896: 'download',
  E897: 'book', E8A5: 'doc-text', E8A7: 'pencil', E8A9: 'scale', E8AC: 'pencil', E8B7: 'folder', E8BB: 'xmark',
  E8C6: 'scissors', E8C8: 'copy', E8CB: 'arrow-up-down', E8CE: 'globe', E8D2: 'sort-name', E8D6: 'music',
  E8EA: 'phone', E8EF: 'calculator', E8F1: 'bookmark', E8F4: 'folder-plus', E8FD: 'context-menu', E915: 'clock',
  E916: 'timer', E921: 'bag', E943: 'code', E945: 'bolt', E946: 'info', E977: 'wrench', E992: 'volume-0',
  E993: 'volume-low', E994: 'volume-medium', E995: 'volume-high', E9D2: 'gauge', E9D9: 'list', E9E9: 'sliders',
  E9F5: 'wrench', E9F9: 'log', EA18: 'shield', EA37: 'doc-list', EA86: 'puzzle', EA8F: 'bell', EB9F: 'photo',
  EC4A: 'startup', EC4F: 'music', EC50: 'folder', EDA2: 'drive', F83D: 'hibernate', E823: 'hibernate',
};
// 'download' and 'book' are needed by the map but not defined above yet: add them
ICONS['download'] = ['M12 4 V15.5', 'M7.5 11.5 L12 16 L16.5 11.5', 'M4.5 20 H19.5'];
ICONS['book'] = ['M4.5 5 C4.5 4.2 5.2 3.5 6 3.5 H11 V19.5 H6 C5.2 19.5 4.5 18.8 4.5 18 Z', 'M19.5 5 C19.5 4.2 18.8 3.5 18 3.5 H13 V19.5 H18 C18.8 19.5 19.5 18.8 19.5 18 Z'];

// ---------- write SVG assets ----------
if (WRITE_SVG) {
  fs.mkdirSync(SVG_DIR, { recursive: true });
  for (const [name, shapes] of Object.entries(ICONS)) {
    const els = shapes.map((s) => {
      if (typeof s === 'string') {
        return '  <path d="' + s + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>';
      }
      return '  <path d="' + s.d + '" fill="currentColor" stroke="none"/>';
    });
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">\n' + els.join('\n') + '\n</svg>\n';
    fs.writeFileSync(path.join(SVG_DIR, name + '.svg'), svg);
  }
  console.log('wrote ' + Object.keys(ICONS).length + ' SVG files to ' + SVG_DIR);
}

// ---------- parse the SVG directory (source of truth) ----------
function parsePath(d) {
  const toks = d.match(/[MLCQHVZmlcqhvz]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const out = [];
  let i = 0, cur = [0, 0], cmd = '';
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/^[MLCQHVZmlcqhvz]$/.test(toks[i])) cmd = toks[i++].toUpperCase();
    if (cmd === 'Z') { out.push({ t: 'Z' }); cmd = ''; continue; }
    if (cmd === 'M') { const x = num(), y = num(); out.push({ t: 'M', p: [x, y] }); cur = [x, y]; cmd = 'L'; }
    else if (cmd === 'L') { const x = num(), y = num(); out.push({ t: 'L', p: [x, y] }); cur = [x, y]; }
    else if (cmd === 'H') { const x = num(); out.push({ t: 'L', p: [x, cur[1]] }); cur = [x, cur[1]]; }
    else if (cmd === 'V') { const y = num(); out.push({ t: 'L', p: [cur[0], y] }); cur = [cur[0], y]; }
    else if (cmd === 'C') { const p = [num(), num(), num(), num(), num(), num()]; out.push({ t: 'C', p }); cur = [p[4], p[5]]; }
    else if (cmd === 'Q') {
      const [qx, qy, x, y] = [num(), num(), num(), num()];
      const c1 = [cur[0] + (2 / 3) * (qx - cur[0]), cur[1] + (2 / 3) * (qy - cur[1])];
      const c2 = [x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y)];
      out.push({ t: 'C', p: [...c1, ...c2, x, y] });
      cur = [x, y];
    } else throw new Error('unsupported path command ' + cmd + ' in ' + d);
  }
  return out;
}
function parseSvg(name, text) {
  const shapes = [];
  const vb = text.match(/viewBox="([^"]+)"/);
  const viewBox = vb ? vb[1].trim().split(/\s+/).slice(2).map(Number) : [24, 24];
  const re = /<path\b([^>]*)\/>/g;
  let m;
  while ((m = re.exec(text))) {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    if (!attrs.d) continue;
    const fill = attrs.fill === 'currentColor';
    const stroke = attrs.stroke === 'currentColor';
    const sw = stroke ? parseFloat(attrs['stroke-width'] || '1.9') : 0;
    if (!fill && !stroke) continue;
    const raw = parsePath(attrs.d);
    // split into one figure per M so every shape is a single subpath
    let figure = null;
    const push = () => { if (figure && figure.length > 1) shapes.push({ fill, stroke: sw, cmds: figure }); };
    for (const c of raw) {
      if (c.t === 'M') { push(); figure = [c]; }
      else if (figure) figure.push(c);
    }
    push();
  }
  if (!shapes.length) throw new Error(name + ': no drawable paths');
  return { shapes, viewBox };
}

const names = fs.readdirSync(SVG_DIR).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();
const parsed = [];
for (const name of names) {
  const file = path.join(SVG_DIR, name + '.svg');
  if (!fs.existsSync(file)) throw new Error('missing SVG asset ' + name + '.svg (run with --write)');
  parsed.push({ name, ...parseSvg(name, fs.readFileSync(file, 'utf8')) });
}

// ---------- emit Rust data ----------
const variant = (name) => name.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('');
let rs = '// Generated by scripts/icons.mjs from assets/icons/*.svg. Do not edit by hand.\n\n';
rs += '#[derive(Clone, Copy, Debug)]\npub enum Cmd {\n    M(f32, f32),\n    L(f32, f32),\n    C(f32, f32, f32, f32, f32, f32),\n    Z,\n}\n\n';
rs += 'pub struct Shape {\n    pub fill: bool,\n    pub stroke: f32,\n    pub cmds: &\'static [Cmd],\n}\n\n';
rs += '#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]\npub enum Icon {\n';
for (const p of parsed) rs += '    ' + variant(p.name) + ',\n';
rs += '}\n\nimpl Icon {\n    pub const ALL: &\'static [Icon] = &[\n';
for (const p of parsed) rs += '        Icon::' + variant(p.name) + ',\n';
rs += '    ];\n\n    pub fn name(self) -> &\'static str {\n        match self {\n';
for (const p of parsed) rs += '            Icon::' + variant(p.name) + ' => "' + p.name + '",\n';
const f = (v) => { const s = Number(v).toFixed(2).replace(/\.?0+$/, ''); return s.includes('.') ? s : s + '.0'; };
rs += '        }\n    }\n\n    pub fn viewbox(self) -> (f32, f32) {\n        match self {\n';
for (const p of parsed) rs += '            Icon::' + variant(p.name) + ' => (' + f(p.viewBox[0]) + ', ' + f(p.viewBox[1]) + '),\n';
rs += '        }\n    }\n\n    pub fn shapes(self) -> &\'static [Shape] {\n        match self {\n';
for (const p of parsed) {
  rs += '            Icon::' + variant(p.name) + ' => &[\n';
  for (const sh of p.shapes) {
    const cmds = sh.cmds.map((c) => c.t === 'Z' ? 'Cmd::Z' : 'Cmd::' + c.t + '(' + c.p.map(f).join(', ') + ')').join(', ');
    rs += '                Shape { fill: ' + sh.fill + ', stroke: ' + f(sh.stroke) + ', cmds: &[' + cmds + '] },\n';
  }
  rs += '            ],\n';
}
rs += '        }\n    }\n}\n\n';
rs += '/// Maps a legacy Segoe Fluent Icons / MDL2 Assets code point to an icon of the new family.\npub fn legacy(ch: char) -> Option<Icon> {\n    match ch {\n';
for (const [code, name] of Object.entries(LEGACY).sort()) {
  if (!fs.existsSync(path.join(SVG_DIR, name + '.svg'))) throw new Error('legacy map points at unknown icon ' + name);
  rs += '        \'\\u{' + code + '}\' => Some(Icon::' + variant(name) + '),\n';
}
rs += '        _ => None,\n    }\n}\n';
fs.writeFileSync(OUT_RS, rs);

// ---------- audit: report PUA glyphs in the repo that the map does not cover ----------
const skipDirs = new Set(['target', '.git', 'node_modules', 'vendor']);
const missing = new Map();
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.rs') && !p.endsWith('emoji_data.rs')) {
      const text = fs.readFileSync(p, 'utf8');
      for (const m of text.matchAll(/\\u\{([EF][0-9A-Fa-f]{3})\}/g)) {
        const c = m[1].toUpperCase();
        if (['FEFF', 'FFFD', 'FFFC'].includes(c) || LEGACY[c]) continue;
        missing.set(c, (missing.get(c) || 0) + 1);
      }
    }
  }
}
walk(ROOT);
console.log('icons: ' + parsed.length + ', legacy code points: ' + Object.keys(LEGACY).length + ', wrote ' + path.relative(ROOT, OUT_RS));
if (missing.size) console.log('unmapped PUA code points: ' + [...missing].map(([c, k]) => 'U+' + c + ' x' + k).join(', '));
