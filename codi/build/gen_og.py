#!/usr/bin/env python3
"""Imatges Open Graph (1200x630, JPEG) per als municipis amb carril bici. Cal executar gen_pages.py abans (genera /tmp/og_src.json)."""
import json, base64, os, asyncio, html, re
from playwright.async_api import async_playwright
D = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'web')
SRC = json.load(open(os.path.join(__import__('tempfile').gettempdir(), 'og_src.json')))
F7 = base64.b64encode(open(f'{D}/fonts/instrument-sans-latin-700-normal.woff2', 'rb').read()).decode()
F6 = base64.b64encode(open(f'{D}/fonts/instrument-sans-latin-600-normal.woff2', 'rb').read()).decode()
CSS = f"""@font-face{{font-family:I;font-weight:700;src:url(data:font/woff2;base64,{F7})}}@font-face{{font-family:I;font-weight:600;src:url(data:font/woff2;base64,{F6})}}
*{{margin:0;box-sizing:border-box}}:root{{--pink:#e3166f;--green:#0f9358}}body{{width:1200px;height:630px;font-family:I,sans-serif;background:#d4ecf3;color:#0f1d26;display:grid;grid-template-columns:520px 1fr;overflow:hidden}}
.l{{padding:64px 0 56px 64px;display:flex;flex-direction:column}}.k{{font-weight:600;font-size:26px;color:#e3166f;letter-spacing:.01em}}
h1{{font-size:68px;line-height:1.02;letter-spacing:-.035em;margin:14px 0 18px}}h1.s{{font-size:54px}}h1.xs{{font-size:44px}}.km{{font-size:96px;font-weight:700;letter-spacing:-.04em;line-height:1}}.km small{{font-size:34px;letter-spacing:0;font-weight:600;color:#566770;margin-left:10px}}
.c{{font-size:26px;color:#566770;font-weight:600;margin-top:10px}}.b{{margin-top:auto;display:flex;align-items:center;gap:14px;font-weight:700;font-size:28px}}.b span{{font-weight:600;font-size:21px;color:#566770}}
.r{{padding:40px 40px 40px 10px;display:flex;align-items:center}}.r svg{{width:100%;height:auto;background:#bfe3ee;border-radius:28px}}
.mun{{fill:#f3f0e8;stroke:#c9d6dc;stroke-width:.7}}.me{{fill:#fff;stroke:#0f1d26;stroke-width:2}}.lane{{fill:none;stroke:#2459e0;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}}.cami{{stroke:#0f9358}}.rt{{fill:none;stroke:#e3166f;stroke-width:9;stroke-linecap:round;stroke-linejoin:round}}.rt[stroke]{{stroke:#fff}}"""
LOGO = '<svg width="44" height="44" viewBox="0 0 34 34"><circle cx="17" cy="17" r="16" fill="#0f1d26"/><path d="M8 22.5c4.5-1 5.5-10 10-10s4.5 6.5 9 4.5" fill="none" stroke="#ff4f9a" stroke-width="3.4" stroke-linecap="round"/></svg>'
FORCE = os.environ.get('OG_FORCE', '')   # '1' = totes; 'r/', 'm/' o 'c/' = només aquest grup
async def main():
    os.makedirs(f'{D}/og/m', exist_ok=True); os.makedirs(f'{D}/og/c', exist_ok=True); os.makedirs(f'{D}/og/r', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1200, 'height': 630})
        for i, m in enumerate(SRC):
            out = f"{D}/og/{m['p']}.jpg"
            if os.path.exists(out) and not (FORCE == '1' or FORCE and m['p'].startswith(FORCE)): continue
            nm = html.escape(m['n']); cls = '' if len(m['n']) < 14 else ('s' if len(m['n']) < 22 else 'xs')
            doc = (f"<html><head><style>{CSS}</style></head><body><div class='l'><div class='k'>{'Carril bici · comarca' if m['p'].startswith('c/') else 'Sortida des de Barcelona' if m['p'].startswith('r/') else 'Carril bici'}</div><h1 class='{cls}'>{nm}</h1>"
                   f"<div class='km'>{m['km']}<small>km</small></div><div class='c'>{html.escape(m['c'])}</div><div class='b'>{LOGO}<div>Rodem<br><span>mapabicicatalunya.com</span></div></div></div>"
                   f"<div class='r'>{re.sub(r'<text[^>]*>.*?</text>', '', m['svg'])}</div></body></html>")
            await pg.set_content(doc); await pg.wait_for_timeout(30)
            await pg.screenshot(path=out, type='jpeg', quality=82)
        await b.close()
asyncio.run(main())
print(len(SRC), 'og')
