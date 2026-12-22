import asyncio, sys
from playwright.async_api import async_playwright
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'test', 'shots') + '/'
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        t0 = asyncio.get_event_loop().time()
        await pg.goto('file://' + os.path.join(ROOT, 'site', 'index.html'))
        for i, ms in enumerate([300, 700, 1100, 1600, 2200]):
            await pg.wait_for_timeout(ms - (0 if i == 0 else [300, 700, 1100, 1600, 2200][i-1]))
            await pg.screenshot(path=f'{OUT}L{i}.png')
            print('t', ms, await pg.evaluate("()=>({mode:SITE.mode, pc:document.getElementById('ldpc')?.textContent, sys:document.getElementById('ldsys')?.textContent})"))
        # through the finish and intro
        for i in range(14):
            await pg.wait_for_timeout(450)
            info = await pg.evaluate("()=>({mode:SITE.mode, t:typeof introT!=='undefined'?introT.toFixed(2):null})")
            await pg.screenshot(path=f'{OUT}I{i:02d}.png')
            print('I', i, info)
            if info['mode'] == 'tour': break
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}T0.png')
        print('route', await pg.evaluate("()=>ROUTE.pts.map(p=>[p.x|0,p.y|0,p.h|0])"))
        fps = await pg.evaluate("""() => new Promise(r=>{let n=0,t0=performance.now();function f(){n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else r(n/((performance.now()-t0)/1000));} requestAnimationFrame(f);})""")
        print('fps hero', round(fps, 1))
        for k in range(1, 11):
            await pg.keyboard.press('PageDown')
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'{OUT}S{k:02d}a.png')
            await pg.wait_for_timeout(1400)
            await pg.screenshot(path=f'{OUT}S{k:02d}.png')
            print('stop', k, await pg.evaluate("()=>({pT:pT.toFixed(2), pD:pD.toFixed(2), arrive:arriveK, hash:location.hash, tally:document.getElementById('tally').textContent})"))
        print('ERRORS', errs[:12])
        await b.close()
asyncio.run(main())
