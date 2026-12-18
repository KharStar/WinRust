//! Centralized macOS-inspired system symbol renderer.
//!
//! Artwork lives in assets/icons/*.svg (24 x 24 grid, 1.9 px stroke, round caps), is compiled into
//! icons_data.rs by scripts/icons.mjs, and rasterized once per (icon, pixel size, colour) with GDI+.
//! Rasterized icons are cached as 32-bit premultiplied DIBs and blended with AlphaBlend, so repeated paints cost a
//! single blit and no SVG parsing. Colours come from the caller, which keeps the icons theme-aware in every style.

#![allow(unsafe_op_in_unsafe_fn)]

#[path = "icons_data.rs"]
mod icons_data;

use icons_data::{Cmd, Shape};
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::sync::OnceLock;
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::Graphics::Gdi::{
    AlphaBlend, CreateCompatibleDC, CreateDIBSection, DeleteObject, GetCurrentObject, GetObjectW, SelectObject,
    AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION, DIB_RGB_COLORS, HDC, HGDIOBJ, HBITMAP,
    LOGFONTW, OBJ_FONT,
};
use windows_sys::Win32::Graphics::GdiPlus::{
    GdipAddPathBezier, GdipAddPathLine, GdipClosePathFigure, GdipCreateBitmapFromScan0, GdipCreatePath,
    GdipCreatePen1, GdipCreateSolidFill, GdipDeleteBrush, GdipDeleteGraphics, GdipDeletePath, GdipDeletePen,
    GdipDrawPath, GdipFillPath, GdipGetImageGraphicsContext, GdipGraphicsClear, GdipSetPenEndCap, GdipSetPenLineJoin, GdipSetPenWidth,
    GdipSetPenStartCap, GdipSetPixelOffsetMode, GdipSetSmoothingMode, GdiplusStartup, GdiplusStartupInput, FillModeWinding,
    GpBrush, GpGraphics, GpPath, GpPen, GpSolidFill, LineCapRound, LineJoinRound, PixelOffsetModeHalf,
    SmoothingModeAntiAlias, UnitPixel,
};

pub use icons_data::Icon;

/// Stroke width of the icon family on its 24 x 24 grid.
pub const STROKE: f32 = 1.9;
/// Visual size of a vector icon relative to a Segoe icon-font glyph of the same nominal pixel height.
const LEGACY_GAIN: f32 = 1.12;
const PIXEL_FORMAT_32BPP_PARGB: i32 = 0x000E_200B;
const CACHE_LIMIT: usize = 768;

thread_local! {
    static CACHE: RefCell<HashMap<(Icon, u16, u16, u32), HBITMAP>> = RefCell::new(HashMap::new());
    static SCRATCH: Cell<HDC> = const { Cell::new(std::ptr::null_mut()) };
}

fn start_gdiplus() {
    static TOKEN: OnceLock<usize> = OnceLock::new();
    TOKEN.get_or_init(|| unsafe {
        let (mut token, mut input): (usize, GdiplusStartupInput) = (0, std::mem::zeroed());
        input.GdiplusVersion = 1;
        if GdiplusStartup(&mut token, &input, std::ptr::null_mut()) != 0 { 0 } else { token }
    });
}

unsafe extern "system" {
    fn GdipDisposeImage(image: *mut core::ffi::c_void) -> i32;
    fn GdipStartFigure(path: *mut GpPath) -> i32;
}

/// 32-bit DIB pixels of one rasterized icon: premultiplied ARGB in `color` (COLORREF: 0x00BBGGRR).
///
/// # Safety
/// `bits` must point to `px * px` writable u32 pixels.
unsafe fn render_into_sized(icon: Icon, w: i32, h: i32, color: u32, bits: *mut u32) -> bool {
    let w = w.clamp(4, 256);
    let h = h.clamp(4, 256);
    let mut bmp: *mut windows_sys::Win32::Graphics::GdiPlus::GpBitmap = std::ptr::null_mut();
    if GdipCreateBitmapFromScan0(w, h, w * 4, PIXEL_FORMAT_32BPP_PARGB, bits as *mut u8, &mut bmp) != 0 || bmp.is_null() {
        return false;
    }
    let mut g: *mut GpGraphics = std::ptr::null_mut();
    if GdipGetImageGraphicsContext(bmp as _, &mut g) != 0 || g.is_null() {
        return false;
    }
    GdipGraphicsClear(g, 0);
    GdipSetSmoothingMode(g, SmoothingModeAntiAlias);
    GdipSetPixelOffsetMode(g, PixelOffsetModeHalf);
    let rgb = (color & 255) << 16 | (color & 0xFF00) | (color >> 16 & 255);
    let argb = 0xFF00_0000 | rgb;
    let (vw, vh) = icon.viewbox();
    let (sx, sy) = (w as f32 / vw, h as f32 / vh);
    let mut brush: *mut GpSolidFill = std::ptr::null_mut();
    let mut pen: *mut GpPen = std::ptr::null_mut();
    GdipCreateSolidFill(argb, &mut brush);
    GdipCreatePen1(argb, STROKE * ((sx + sy) * 0.5), UnitPixel, &mut pen);
    GdipSetPenStartCap(pen, LineCapRound);
    GdipSetPenEndCap(pen, LineCapRound);
    GdipSetPenLineJoin(pen, LineJoinRound);
    for Shape { fill, stroke, cmds } in icon.shapes() {
        let mut path: *mut GpPath = std::ptr::null_mut();
        if GdipCreatePath(FillModeWinding, &mut path) != 0 || path.is_null() {
            continue;
        }
        let mut cur = (0.0f32, 0.0f32);
        let mut open = false;
        for cmd in *cmds {
            match *cmd {
                Cmd::M(x, y) => {
                    GdipStartFigure(path);
                    GdipAddPathLine(path, x * sx, y * sy, x * sx, y * sy);
                    cur = (x, y);
                    open = true;
                }
                Cmd::L(x, y) if open => {
                    GdipAddPathLine(path, cur.0 * sx, cur.1 * sy, x * sx, y * sy);
                    cur = (x, y);
                }
                Cmd::C(a, b, c, d, e, f) if open => {
                    GdipAddPathBezier(path, cur.0 * sx, cur.1 * sy, a * sx, b * sy, c * sx, d * sy, e * sx, f * sy);
                    cur = (e, f);
                }
                Cmd::Z => {
                    GdipClosePathFigure(path);
                    open = false;
                }
                _ => {}
            }
        }
        if *fill {
            GdipFillPath(g, brush as *mut GpBrush, path);
        } else if *stroke > 0.0 {
            GdipSetPenWidth(pen, stroke * ((sx + sy) * 0.5));
            GdipDrawPath(g, pen, path);
        }
        GdipDeletePath(path);
    }
    if !pen.is_null() {
        GdipDeletePen(pen);
    }
    if !brush.is_null() {
        GdipDeleteBrush(brush as *mut GpBrush);
    }
    GdipDeleteGraphics(g);
    GdipDisposeImage(bmp as _); // the bitmap wraps caller-owned DIB bits: release the wrapper only
    true
}

unsafe fn render_into(icon: Icon, px: i32, color: u32, bits: *mut u32) -> bool {
    render_into_sized(icon, px, px, color, bits)
}

unsafe fn bitmap(icon: Icon, w: i32, h: i32, color: u32) -> Option<HBITMAP> {
    start_gdiplus();
    let w = w.clamp(4, 256);
    let h = h.clamp(4, 256);
    let mut bi: BITMAPINFO = std::mem::zeroed();
    bi.bmiHeader = BITMAPINFOHEADER {
        biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: w,
        biHeight: -h,
        biPlanes: 1,
        biBitCount: 32,
        biCompression: 0,
        ..std::mem::zeroed()
    };
    let mut bits = std::ptr::null_mut();
    let hbmp = CreateDIBSection(std::ptr::null_mut(), &bi, DIB_RGB_COLORS, &mut bits, std::ptr::null_mut(), 0);
    if hbmp.is_null() || bits.is_null() {
        return None;
    }
    if !render_into_sized(icon, w, h, color, bits as *mut u32) {
        DeleteObject(hbmp as HGDIOBJ);
        return None;
    }
    Some(hbmp)
}

unsafe fn cached(icon: Icon, w: i32, h: i32, color: u32) -> Option<HBITMAP> {
    let w = w.clamp(4, 256);
    let h = h.clamp(4, 256);
    let key = (icon, w as u16, h as u16, color & 0x00FF_FFFF);
    if let Some(h) = CACHE.with_borrow(|c| c.get(&key).copied()) {
        return Some(h);
    }
    let hbmp = bitmap(icon, w, h, color)?;
    CACHE.with_borrow_mut(|c| {
        if c.len() >= CACHE_LIMIT {
            for (_, old) in c.drain() {
                DeleteObject(old as HGDIOBJ);
            }
        }
        c.insert(key, hbmp);
    });
    Some(hbmp)
}

/// Draws `icon` at (`x`, `y`) with side `px`, tinted in `color` (COLORREF: 0x00BBGGRR).
/// Returns false only when the DIB could not be created.
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn draw(dc: HDC, icon: Icon, x: i32, y: i32, px: i32, color: u32) -> bool {
    draw_stretch(dc, icon, x, y, px, px, color)
}

/// Draws `icon` stretched into a `w` by `h` box; used for wide symbols such as the battery.
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn draw_stretch(dc: HDC, icon: Icon, x: i32, y: i32, w: i32, h: i32, color: u32) -> bool {
    let w = w.clamp(4, 256);
    let h = h.clamp(4, 256);
    let Some(hbmp) = cached(icon, w, h, color) else { return false };
    let mem = SCRATCH.with(|s| {
        let mut d = s.get();
        if d.is_null() {
            d = CreateCompatibleDC(dc);
            s.set(d);
        }
        d
    });
    if mem.is_null() {
        return false;
    }
    let old = SelectObject(mem, hbmp as HGDIOBJ);
    let blend = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: 255, AlphaFormat: AC_SRC_ALPHA as u8 };
    let ok = AlphaBlend(dc, x, y, w, h, mem, 0, 0, w, h, blend) != 0;
    SelectObject(mem, old);
    ok
}

/// Draws `icon` inside `r` at the largest square that fits, centred.
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn draw_rect(dc: HDC, icon: Icon, r: RECT, color: u32) -> bool {
    let px = (r.right - r.left).min(r.bottom - r.top).max(1);
    let x = r.left + (r.right - r.left - px) / 2;
    let y = r.top + (r.bottom - r.top - px) / 2;
    draw(dc, icon, x, y, px, color)
}

/// Draws `icon` with its left/right edge and vertical centre following `flags` (DT_LEFT / DT_CENTER / DT_RIGHT).
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn draw_aligned(dc: HDC, icon: Icon, r: RECT, color: u32, px: i32, flags: u32) -> bool {
    let px = px.clamp(4, 256);
    let x = match flags & 3 {
        1 => (r.left + r.right - px) / 2,
        2 => r.right - px,
        _ => r.left,
    };
    let y = (r.top + r.bottom - px) / 2;
    draw(dc, icon, x, y, px, color)
}

/// Pixel height of the font currently selected into `dc` (positive), or 16 if it cannot be read.
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn selected_font_px(dc: HDC) -> i32 {
    let font = GetCurrentObject(dc, OBJ_FONT as u32);
    if font.is_null() {
        return 16;
    }
    let mut lf: LOGFONTW = std::mem::zeroed();
    if GetObjectW(font, std::mem::size_of::<LOGFONTW>() as i32, &mut lf as *mut _ as *mut _) == 0 {
        return 16;
    }
    let h = lf.lfHeight.abs();
    if h == 0 { 16 } else { h }
}

/// Maps a string that is a single legacy icon-font code point to its new icon.
pub fn icon_of_legacy(s: &str) -> Option<Icon> {
    let mut it = s.chars();
    let c = it.next()?;
    if it.next().is_some() || !('\u{E000}'..='\u{F8FF}').contains(&c) {
        return None;
    }
    icons_data::legacy(c)
}

fn legacy_px(font_px: i32) -> i32 {
    ((font_px.max(4) as f32) * LEGACY_GAIN).round() as i32
}

/// Draws the new vector icon for a legacy icon-font glyph string at `font_px`, aligned by `flags`.
/// Returns false when `s` is not a legacy icon glyph (caller then draws it as text).
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn draw_glyph(dc: HDC, s: &str, r: RECT, color: u32, flags: u32, font_px: i32) -> bool {
    let Some(icon) = icon_of_legacy(s) else { return false };
    draw_aligned(dc, icon, r, color, legacy_px(font_px), flags)
}

/// Like `draw_glyph`, taking the nominal pixel size from the font selected into `dc`.
///
/// # Safety
/// `dc` must be a valid device context.
pub unsafe fn try_draw_glyph(dc: HDC, s: &str, r: RECT, color: u32, flags: u32) -> bool {
    let Some(icon) = icon_of_legacy(s) else { return false };
    draw_aligned(dc, icon, r, color, legacy_px(selected_font_px(dc)), flags)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_icon_has_shapes() {
        for &i in Icon::ALL {
            assert!(!i.shapes().is_empty(), "{} is empty", i.name());
        }
    }

    #[test]
    fn legacy_map_resolves_to_real_icons() {
        let mut n = 0;
        for c in '\u{E000}'..='\u{F8FF}' {
            if let Some(i) = icons_data::legacy(c) {
                assert!(!i.shapes().is_empty());
                n += 1;
            }
        }
        assert!(n > 50);
    }

    #[test]
    fn icons_rasterize_with_visible_pixels() {
        start_gdiplus();
        for &i in Icon::ALL {
            let px = 32usize;
            let mut bits = vec![0u32; px * px];
            let ok = unsafe { render_into(i, px as i32, 0x00FF_FFFF, bits.as_mut_ptr()) };
            assert!(ok, "{} failed to render", i.name());
            let covered = bits.iter().filter(|p| (**p >> 24) > 24).count();
            assert!(covered > 12, "{} is nearly empty ({covered} px)", i.name());
        }
    }
}