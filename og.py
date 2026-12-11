"""Renders the link-preview images (assets/og/*.png) shown when pages are shared on X and elsewhere.
Run after content changes:  node build.mjs && python3 og.py && node build.mjs
Needs: Python Playwright, plus fonts and logo in FONT_DIR (see below)."""
import json, base64, os, sys, html
from playwright.sync_api import sync_playwright
FONT_DIR = os.environ.get("OG_ASSETS", "/home/claude/ogfonts")
cards = json.load(open("og-cards.json"))
m = json.load(open("data/map.json"))
T = {t["id"]: t for t in json.load(open("data/theaters.json"))}
b64 = lambda f: base64.b64encode(open(os.path.join(FONT_DIR, f), "rb").read()).decode()
fonts = f"""@font-face{{font-family:S;src:url(data:font/woff2;base64,{b64('source-serif-4-latin-600-normal.woff2')})}}
@font-face{{font-family:I;font-weight:400;src:url(data:font/woff2;base64,{b64('inter-latin-400-normal.woff2')})}}
@font-face{{font-family:I;font-weight:600;src:url(data:font/woff2;base64,{b64('inter-latin-600-normal.woff2')})}}"""
logo = b64("logo-light-big.png")
COL = {"watch": "#8f93ab", "elevated": "#818cf8", "active": "#f97360"}
LBL = {"watch": "Watch", "elevated": "Elevated", "active": "Active"}
os.makedirs("assets/og", exist_ok=True)
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={"width": 1200, "height": 630})
    for c in cards:
        mk = ""
        th = T.get(c["slug"].replace("theaters-", "")) if c["slug"].startswith("theaters-") else None
        for t in T.values():
            x, y = m["pts"][t["map"]]
            on = th is None or th["id"] == t["id"]
            mk += f'<circle cx="{x}" cy="{y}" r="{20 if on and th else 13}" fill="{COL[t["status"]]}" opacity="{1 if on else .25}" stroke="#1b1846" stroke-width="4"/>'
        pill = f'<div class="pill"><i style="background:{COL[c["status"]]}"></i>{LBL[c["status"]]}</div>' if c["status"] else ""
        doc = f"""<!DOCTYPE html><html><head><style>{fonts}
*{{box-sizing:border-box;margin:0}}body{{width:1200px;height:630px;background:#1b1846;color:#fff;font-family:I;position:relative;overflow:hidden}}
.map{{position:absolute;right:-120px;top:-20px;width:820px;height:624px}}
.fade{{position:absolute;inset:0;background:linear-gradient(90deg,#1b1846 38%,rgba(27,24,70,.55) 70%,rgba(27,24,70,.2))}}
.c{{position:absolute;left:72px;top:64px;bottom:64px;width:760px;display:flex;flex-direction:column}}
img{{height:52px;width:auto;align-self:flex-start}}
.k{{margin-top:auto;color:#f97360;font:600 28px I}}
h1{{font:600 66px/1.08 S;letter-spacing:-.5px;margin-top:14px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}}
.s{{margin-top:20px;font:400 27px/1.4 I;color:#c9cbea;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}}
.pill{{display:inline-flex;align-items:center;gap:12px;margin-top:22px;font:600 26px I}}.pill i{{width:18px;height:18px;border-radius:50%}}
.u{{position:absolute;right:72px;bottom:64px;font:600 24px I;color:#c9cbea}}
.bar{{position:absolute;left:0;right:0;bottom:0;height:10px;background:#f97360}}
</style></head><body>
<svg class="map" viewBox="0 0 {m['W']} {m['H']}"><path d="{m['land']}" fill="#2c2869"/><path d="{m['borders']}" fill="none" stroke="#1b1846" stroke-width="1.5"/>{mk}</svg>
<div class="fade"></div>
<div class="c"><img src="data:image/png;base64,{logo}"><div class="k">{html.escape(c['kicker'])}</div><h1>{html.escape(c['title'])}</h1>{pill}{'' if pill else f'<div class="s">{html.escape(c["sub"])}</div>'}</div>
<div class="u">camilot.app</div><div class="bar"></div></body></html>"""
        pg.set_content(doc); pg.wait_for_timeout(150)
        pg.screenshot(path=f"assets/og/{c['slug']}.png")
    br.close()
print(f"Rendered {len(cards)} preview images")
