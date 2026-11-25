#!/usr/bin/env python3
"""Generates the ManeFrame lion crest (original, programmatic) as assets/crest.svg (+ crest-mono.svg)."""
import math
def petal(cx, cy, ang, r0, r1, w):
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
    px, py = -sa, ca
    p0 = (cx + ca*r0, cy + sa*r0); p1 = (cx + ca*r1, cy + sa*r1)
    mid = (cx + ca*(r0+(r1-r0)*0.45), cy + sa*(r0+(r1-r0)*0.45))
    c1 = (mid[0] + px*w, mid[1] + py*w); c2 = (mid[0] - px*w, mid[1] - py*w)
    # curl tip slightly
    tip = (p1[0] + px*w*0.35, p1[1] + py*w*0.35)
    d = f"M{p0[0]:.2f} {p0[1]:.2f} Q{c1[0]:.2f} {c1[1]:.2f} {tip[0]:.2f} {tip[1]:.2f} Q{c2[0]:.2f} {c2[1]:.2f} {p0[0]:.2f} {p0[1]:.2f}Z"
    # centre vein
    v = f"M{p0[0]+ca*3:.2f} {p0[1]+sa*3:.2f} L{(p0[0]+tip[0])/2+ca*3:.2f} {(p0[1]+tip[1])/2+sa*3:.2f}"
    return d, v
def build(id_pre='mf'):
    cx = cy = 100
    outer = []; veins = []
    N = 18
    for i in range(N):
        d, v = petal(cx, cy, -90 + i*360/N, 48, 94, 11); outer.append(d); veins.append(v)
    inner = []
    for i in range(N):
        d, v = petal(cx, cy, -90 + (i+0.5)*360/N, 40, 76, 8.5); inner.append(d); veins.append(v)
    deep = []
    for i in range(N):
        d, v = petal(cx, cy, -90 + i*360/N + 6, 52, 84, 6.5); deep.append(d)
    # face (right half), mirrored
    face_r = "M100 46 C112 46 126 52 134 66 C141 78 142 96 138 112 C134 128 124 142 112 150 C107 153 103 154 100 154"
    half = {
      'face': face_r,
      'brow': "M100 74 C108 70 120 70 130 76",
      'eye': "M108 90 C115 82 127 83 134 91 C126 98 115 98 108 90Z",
      'pupil': "M118 90 a4 4 0 1 0 0.01 0Z",
      'nosebridge': "M100 74 L100 108",
      'nostril': "M100 106 L113 106 C116 110 109 118 100 121Z",
      'cheek': "M100 133 C110 124 124 127 125 137 C123 146 109 148 100 143",
      'mouth': "M100 121 L100 131 C101 139 109 142 116 139",
      'ear': "M122 52 C134 42 146 46 148 58 C146 66 138 68 132 66",
      'whisk': "M110 134 a1.4 1.4 0 1 0 0.01 0Z M117 136 a1.4 1.4 0 1 0 0.01 0Z M110 140 a1.4 1.4 0 1 0 0.01 0Z M116 142 a1.3 1.3 0 1 0 0.01 0Z",
      'furl': "M126 104 C130 110 130 118 126 124 M130 96 C136 104 136 116 131 126",
    }
    g = lambda body: f'<g>{body}</g><g transform="translate(200 0) scale(-1 1)">{body}</g>'
    face_fill = f'<path d="{half["face"]} L100 154Z" fill="url(#fc)"/>'
    parts = []
    parts.append(f'<path d="{half["ear"]}" fill="url(#gd)" stroke="#2a1d06" stroke-width="1.2"/>')
    outline = g(parts[0])
    faceg = g(f'<path d="{half["face"]} L100 46Z" fill="url(#fc)" stroke="#3a2808" stroke-width="1.4"/>'
              f'<path d="{half["brow"]}" fill="none" stroke="#3a2808" stroke-width="2.2" stroke-linecap="round"/>'
              f'<path d="{half["eye"]}" fill="#1a1105" stroke="#F6E6A0" stroke-width="0.9"/>'
              f'<path d="{half["pupil"]}" fill="#F6E6A0"/>'
              f'<path d="{half["cheek"]}" fill="none" stroke="#3a2808" stroke-width="1.6" stroke-linecap="round"/>'
              f'<path d="{half["mouth"]}" fill="none" stroke="#3a2808" stroke-width="2" stroke-linecap="round"/>'
              f'<path d="{half["furl"]}" fill="none" stroke="#7a5a14" stroke-width="1.3" stroke-linecap="round"/>'
              f'<path d="{half["nostril"]}" fill="#2a1d06" stroke="#F6E6A0" stroke-width="0.6"/>'
              f'<path d="{half["whisk"]}" fill="#2a1d06"/>')
    nose = '<path d="M100 74 L100 110" stroke="#3a2808" stroke-width="2" stroke-linecap="round"/>'
    ring_dots = ''.join(f'<circle cx="{100+97*math.cos(math.radians(i*10)):.1f}" cy="{100+97*math.sin(math.radians(i*10)):.1f}" r="{1.1 if i%3 else 1.9}" fill="url(#gd)"/>' for i in range(36))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="Lion crest">
<defs>
<linearGradient id="gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--g1,#FBEFB5)"/><stop offset=".45" stop-color="var(--g2,#D9B445)"/><stop offset="1" stop-color="var(--g3,#7C5A12)"/></linearGradient>
<linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--g1,#FBEFB5)"/><stop offset=".5" stop-color="var(--g2,#D9B445)"/><stop offset="1" stop-color="var(--g3,#6A4B0E)"/></linearGradient>
<radialGradient id="fc" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="var(--g1,#FBEFB5)"/><stop offset=".55" stop-color="var(--g2,#D9B445)"/><stop offset="1" stop-color="var(--g3,#8a6516)"/></radialGradient>
</defs>
<circle cx="100" cy="100" r="97" fill="none" stroke="url(#gd)" stroke-width="1.6"/>
{ring_dots}
<g fill="url(#gm)" stroke="#2a1d06" stroke-width=".8" stroke-linejoin="round">{''.join(f'<path d="{d}"/>' for d in outer)}</g>
<g fill="url(#gd)" stroke="#2a1d06" stroke-width=".8" stroke-linejoin="round" opacity=".96">{''.join(f'<path d="{d}"/>' for d in inner)}</g>
<g fill="url(#gm)" stroke="#2a1d06" stroke-width=".7" stroke-linejoin="round" opacity=".9">{''.join(f'<path d="{d}"/>' for d in deep)}</g>
<g fill="none" stroke="#3a2808" stroke-width=".9" stroke-linecap="round" opacity=".6">{''.join(f'<path d="{v}"/>' for v in veins)}</g>
{outline}
{faceg}
{nose}
</svg>'''
    return svg
open('assets/crest.svg', 'w').write(build())
print('ok')
