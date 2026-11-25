#!/usr/bin/env python3
"""ManeFrame brand assets, generated from brand.json (nameParts) so the name stays one config hook.

Writes: assets/mark.svg (Saturn mark), assets/favicon.svg (16px-safe tile), assets/wordmark.svg and assets/logo.svg (outlined type, no font needed at runtime).
Needs: fontTools + uharfbuzz and Cormorant Garamond (OFL) variable TTFs:  MF_FONT_DIR=<dir with CG.ttf>  python3 scripts/make_brand.py
Rasters (favicon PNGs, OG image, Fire TV banner/icon) are produced by scripts/brand_raster.py (headless Chrome)."""
import json, math, os, sys
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FD = os.environ.get('MF_FONT_DIR', os.path.join(ROOT, 'brand-src'))
brand = json.load(open(os.path.join(ROOT, 'brand.json')))
A, B = brand['nameParts']

GOLD_HI, GOLD, GOLD_LO, MID = '#FBEFB5', '#D9B445', '#7C5A12', '#07101f'

def text_path(ttf, text, wght, size, track=0.0, x0=0.0, y0=0.0):
    blob = hb.Blob.from_file_path(os.path.join(FD, ttf)); face = hb.Face(blob); font = hb.Font(face)
    font.set_variations({'wght': wght}); upem = face.upem; sc = size / upem
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf, {'kern': True, 'liga': False})
    x = x0; d = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(None, ntos=lambda v: f'{v:.2f}')
        font.draw_glyph_with_pen(info.codepoint, TransformPen(pen, (sc, 0, 0, -sc, x + pos.x_offset * sc, y0 - pos.y_offset * sc)))
        d.append(pen.getCommands()); x += pos.x_advance * sc + track * size
    return ' '.join(d), x - x0 - track * size

def mark_group(uid, detail=True):
    """Saturn on a 128 box. Ring is an ellipse tilted -20deg; its far half passes behind the planet, its near half in front."""
    cx = cy = 64; r = 29; rx, ry = 60, 16.5; rot = -20
    ring = lambda rx, ry, w, op=1, grad='ring': f'<ellipse cx="0" cy="0" rx="{rx}" ry="{ry}" fill="none" stroke="url(#{uid}{grad})" stroke-width="{w}" opacity="{op}"/>'
    half = lambda rx, ry, w, front, grad='ring': f'<path d="M{-rx} 0A{rx} {ry} 0 0 {0 if front else 1} {rx} 0" fill="none" stroke="url(#{uid}{grad})" stroke-width="{w}" stroke-linecap="butt"/>'
    back = half(rx, ry, 5.2, False) + (half(rx - 9.5, ry - 3.4, 1.7, False, 'ringthin') if detail else '')
    front = half(rx, ry, 5.2, True) + (half(rx - 9.5, ry - 3.4, 1.7, True, 'ringthin') if detail else '')
    bands = (f'<g clip-path="url(#{uid}clip)" opacity=".34"><path d="M30 52q34 -9 68 0" fill="none" stroke="{GOLD_LO}" stroke-width="3.2"/><path d="M33 66q31 -7 62 0" fill="none" stroke="{GOLD_LO}" stroke-width="2"/><path d="M38 78q26 -5 52 0" fill="none" stroke="{GOLD_LO}" stroke-width="1.6"/></g>' if detail else '')
    return (f'<defs>'
            f'<linearGradient id="{uid}ring" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{GOLD_LO}"/><stop offset=".22" stop-color="{GOLD}"/><stop offset=".5" stop-color="{GOLD_HI}"/><stop offset=".78" stop-color="{GOLD}"/><stop offset="1" stop-color="{GOLD_LO}"/></linearGradient>'
            f'<linearGradient id="{uid}ringthin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{GOLD_LO}" stop-opacity=".7"/><stop offset=".5" stop-color="{GOLD_HI}" stop-opacity=".95"/><stop offset="1" stop-color="{GOLD_LO}" stop-opacity=".7"/></linearGradient>'
            f'<radialGradient id="{uid}pl" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="{GOLD_HI}"/><stop offset=".38" stop-color="{GOLD}"/><stop offset=".8" stop-color="#8a6516"/><stop offset="1" stop-color="#3b2a08"/></radialGradient>'
            f'<clipPath id="{uid}clip"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath></defs>'
            f'<g transform="translate({cx} {cy}) rotate({rot})">{back}</g>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#{uid}pl)"/>{bands}'
            f'<circle cx="{cx}" cy="{cy}" r="{r - .6}" fill="none" stroke="{GOLD_HI}" stroke-opacity=".35" stroke-width="1"/>'
            f'<g transform="translate({cx} {cy}) rotate({rot})">{front}</g>')

def star(x, y, s, fill=GOLD_HI):
    return f'<path d="M{x} {y - s}Q{x + s * .14} {y - s * .14} {x + s} {y}Q{x + s * .14} {y + s * .14} {x} {y + s}Q{x - s * .14} {y + s * .14} {x - s} {y}Q{x - s * .14} {y - s * .14} {x} {y - s}Z" fill="{fill}"/>'

def mark_svg():
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="{A}{B} mark">{mark_group("m")}{star(109, 22, 8)}</svg>\n'

def favicon_svg():
    # 16px-safe: no hairlines. One thick ring, one planet, midnight tile.
    cx = cy = 32; r = 13.6; rx, ry = 26.5, 7.6
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>'
            f'<linearGradient id="fr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B98F25"/><stop offset=".5" stop-color="{GOLD_HI}"/><stop offset="1" stop-color="#B98F25"/></linearGradient>'
            f'<radialGradient id="fp" cx=".36" cy=".3" r=".9"><stop offset="0" stop-color="{GOLD_HI}"/><stop offset=".45" stop-color="{GOLD}"/><stop offset="1" stop-color="#7C5A12"/></radialGradient>'
            f'<linearGradient id="fb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1c36"/><stop offset="1" stop-color="{MID}"/></linearGradient></defs>'
            f'<rect width="64" height="64" rx="14" fill="url(#fb)"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="13.3" fill="none" stroke="{GOLD}" stroke-opacity=".55" stroke-width="1.5"/>'
            f'<g transform="translate({cx} {cy}) rotate(-20)"><path d="M{-rx} 0A{rx} {ry} 0 0 1 {rx} 0" fill="none" stroke="url(#fr)" stroke-width="4.6"/></g>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#fp)"/>'
            f'<g transform="translate({cx} {cy}) rotate(-20)"><path d="M{-rx} 0A{rx} {ry} 0 0 0 {rx} 0" fill="none" stroke="url(#fr)" stroke-width="4.6"/></g></svg>\n')

def wordmark(height_cap=100):
    """Outlined wordmark: 'Mane' in gold SemiBold, 'Frame' in cream Medium, one optical line. Returns (svg-inner, width, height)."""
    size = 118; track = .012
    d1, w1 = text_path('CG.ttf', A, 690, size, track, 0, 0)
    d2, w2 = text_path('CG.ttf', B, 540, size, track, 0, 0)
    gap = size * .015
    asc = size * .72; desc = size * .24
    inner = (f'<defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{GOLD_HI}"/><stop offset=".55" stop-color="{GOLD}"/><stop offset="1" stop-color="#A57F1F"/></linearGradient></defs>'
             f'<path d="{d1}" fill="url(#wg)" transform="translate(0 {asc:.2f})"/>'
             f'<path d="{d2}" fill="#F3EACB" transform="translate({w1 + gap:.2f} {asc:.2f})"/>')
    return inner, w1 + gap + w2, asc + desc

def build():
    out = os.path.join(ROOT, 'assets')
    open(os.path.join(out, 'mark.svg'), 'w').write(mark_svg())
    open(os.path.join(out, 'favicon.svg'), 'w').write(favicon_svg())
    inner, w, h = wordmark()
    open(os.path.join(out, 'wordmark.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}" role="img" aria-label="{A}{B}">{inner}</svg>\n')
    # horizontal lockup: mark scaled so the planet reads at the same weight as the type
    mh = 112; sm = 1.5 * mh / 128; gapx = 18; mw = (121 - 8) * sm
    wm = f'<g transform="translate({mw + gapx:.1f} {(mh - h) / 2 + 3:.1f})">{inner}</g>'
    open(os.path.join(out, 'logo.svg'), 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {mw + gapx + w:.1f} {mh}" role="img" aria-label="{A}{B}"><g transform="translate({-8 * sm:.2f} {mh / 2 - 64 * sm:.2f}) scale({sm:.4f})">{mark_group("l")}</g>{wm}</svg>\n')
    print('brand assets written for', A + B)

if __name__ == '__main__':
    build()
