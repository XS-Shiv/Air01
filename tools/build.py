"""Assemble site/src into one self-contained page at site/index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'site' / 'src'
import base64
# fonts are embedded so the page has no outside requests (all SIL Open Font License)
FONTS = [('Press Start 2P', 400, 'press-start-2p-latin-400-normal.woff2'),
         ('IBM Plex Sans', 400, 'ibm-plex-sans-latin-400-normal.woff2'),
         ('IBM Plex Sans', 500, 'ibm-plex-sans-latin-500-normal.woff2'),
         ('IBM Plex Sans', 600, 'ibm-plex-sans-latin-600-normal.woff2'),
         ('IBM Plex Mono', 400, 'ibm-plex-mono-latin-400-normal.woff2')]
FACES = '\n'.join(
    f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;"
    f"src:url(data:font/woff2;base64,{base64.b64encode((ROOT / 'site' / 'fonts' / f).read_bytes()).decode()}) format('woff2')}}"
    for fam, w, f in FONTS)
DESC = ("Portfolio of Shivanand Shukla, a product manager who builds with AI. An 8-bit fighter jet flies a route of "
        "islands, one per section: Kubik Scan (15K monthly users in 6 months), PeakX (paying users in month one), "
        "Saar Labs, a mission log, experiments, writing, about and contact. Press start to play the FLY jet game.")

head = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Shivanand Shukla · flight deck</title>
<meta name="description" content="{DESC}">
<meta name="claude:search" content="{DESC}">
<meta name="theme-color" content="#0b1626">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' fill='%230b1626'/%3E%3Cpath d='M8 2h1v4h5v2H9v4h2v1H6v-1h2V8H3V6h5z' fill='%23f0580e'/%3E%3C/svg%3E">
<style>
{FACES}
{(SRC / 'style.css').read_text()}
</style>
</head>
<body>
"""
page = (head + (SRC / 'body.html').read_text()
        + "\n<script>\n" + (SRC / 'engine.js').read_text() + "\n" + (SRC / 'site.js').read_text() + "\n</script>\n</body>\n</html>\n")
out = ROOT / 'site' / 'index.html'
out.write_text(page)
print(out, f'{len(page) / 1024:.0f} KB')
