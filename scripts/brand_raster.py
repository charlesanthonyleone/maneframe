#!/usr/bin/env python3
"""Rasterises the brand SVGs with headless Chrome (playwright): favicon/app icons, OG image, Fire TV banner + icon.
Run after scripts/make_brand.py:  python3 scripts/brand_raster.py"""
import asyncio, json, os, random, io
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import threading, functools, http.server, socketserver
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(_Q, directory=ROOT)); threading.Thread(target=_srv.serve_forever, daemon=True).start()
A = f'http://127.0.0.1:{_srv.server_address[1]}/assets/'
brand = json.load(open(os.path.join(ROOT, 'brand.json')))
random.seed(7)
def stars(n, w, h, maxr=1.6):
    return ''.join(f'<i style="left:{random.random()*w:.0f}px;top:{random.random()*h:.0f}px;width:{r:.1f}px;height:{r:.1f}px;opacity:{random.uniform(.25,.9):.2f}"></i>' for r in [random.uniform(.6, maxr) for _ in range(n)])
BASE = '''<style>*{margin:0;box-sizing:border-box}body{background:#040913}.s{position:relative;overflow:hidden;background:radial-gradient(ellipse at 70% 15%,#12305a 0,#0a1a33 38%,#050b17 80%)}.s i{position:absolute;border-radius:50%;background:#fff}</style>'''
def tile(size, pad):  # app icon: midnight square, mark centred
    return f'{BASE}<div class="s" style="width:{size}px;height:{size}px;background:radial-gradient(circle at 50% 40%,#13284a,#050b17 75%)">{stars(14,size,size,size/200)}<img src="{A}mark.svg" style="position:absolute;left:{pad}px;top:{pad}px;width:{size-2*pad}px;height:{size-2*pad}px;filter:drop-shadow(0 0 {size/40}px rgba(217,180,69,.45))"></div>'
def og():
    return f'''{BASE}<div class="s" style="width:1200px;height:630px">{stars(90,1200,630)}
<div style="position:absolute;left:830px;top:70px;width:290px;height:290px;border-radius:50%;box-shadow:0 0 70px rgba(238,234,216,.38),0 0 220px rgba(190,205,235,.2)"><img src="{A}moon/moon-512.webp" style="width:100%;height:100%;border-radius:50%;filter:brightness(1.05)"><div style="position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 34% 30%,transparent 52%,rgba(3,7,16,.28) 78%,rgba(3,7,16,.6))"></div></div>
<div style="position:absolute;left:0;right:0;bottom:0;height:150px;background:linear-gradient(180deg,transparent,#06101f 70%)"></div>
<img src="{A}logo.svg" style="position:absolute;left:72px;top:200px;width:720px;filter:drop-shadow(0 0 22px rgba(217,180,69,.25))">
<div style="position:absolute;left:78px;top:352px;font:600 34px 'Cormorant Garamond',Georgia,serif;font-style:italic;color:#d9cfae;letter-spacing:.01em">{brand['tagline']}</div>
<div style="position:absolute;left:78px;top:430px;font:700 15px Manrope,sans-serif;letter-spacing:.24em;color:#D9B445">PUBLIC-DOMAIN TV · LIVE CHANNELS · ACHIEVEMENTS</div>
<div style="position:absolute;left:0;right:0;bottom:0;height:3px;background:linear-gradient(90deg,transparent,#D9B445,transparent)"></div></div>'''
def banner(w=1280, h=720):
    return f'''{BASE}<div class="s" style="width:{w}px;height:{h}px">{stars(40,w,h,3)}
<div style="position:absolute;right:-40px;top:-60px;width:360px;height:360px;border-radius:50%;opacity:.9;box-shadow:0 0 80px rgba(238,234,216,.3)"><img src="{A}moon/moon-512.webp" style="width:100%;height:100%;border-radius:50%"></div>
<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,11,23,.2),rgba(5,11,23,.55) 55%,rgba(5,11,23,.15))"></div>
<img src="{A}logo.svg" style="position:absolute;left:50%;top:50%;width:1000px;transform:translate(-50%,-62%);filter:drop-shadow(0 0 30px rgba(217,180,69,.3))">
<div style="position:absolute;left:0;right:0;top:505px;text-align:center;font:700 30px Manrope,sans-serif;letter-spacing:.3em;color:#cdbf8f">FREE PUBLIC-DOMAIN TV</div></div>'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=False, args=['--headless=new'])
        async def shot(html, w, h, out, scale=1, resize=None):
            pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=scale)
            pg.on('requestfailed', lambda r: print('FAILED', r.url, r.failure))
            await pg.set_content(html, wait_until='load'); await pg.wait_for_timeout(900)
            png = await pg.screenshot(clip={'x': 0, 'y': 0, 'width': w, 'height': h}); await pg.close()
            im = Image.open(io.BytesIO(png)).convert('RGB')
            if resize: im = im.resize(resize, Image.LANCZOS)
            im.save(out, optimize=True); print(out, im.size)
        o = ROOT + '/assets/'
        # favicon from the dedicated 16px-safe SVG
        for n, sz in (('favicon-32.png', 32), ('apple-touch-icon.png', 180)):
            pg = await b.new_page(viewport={'width': sz, 'height': sz}); await pg.set_content(f'<style>*{{margin:0}}body{{background:transparent}}</style><img src="{A}favicon.svg" width="{sz}" height="{sz}">')
            await pg.wait_for_timeout(300); await pg.screenshot(path=o + n, omit_background=True); await pg.close(); print(n)
        await shot(tile(512, 56), 512, 512, o + 'icon-512.png'); await shot(tile(192, 22), 192, 192, o + 'icon-192.png')
        await shot(tile(512, 100), 512, 512, o + 'icon-maskable-512.png')
        await shot(og(), 1200, 630, o + 'og.png')
        f = ROOT + '/firetv/'
        await shot(banner(), 1280, 720, f + 'res/drawable/banner.png', resize=(320, 180))
        await shot(tile(512, 56), 512, 512, f + 'icon512.png'); await shot(tile(192, 22), 192, 192, f + 'res/drawable/icon.png')
        await b.close()
asyncio.run(main())
