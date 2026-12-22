import asyncio
import os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(ROOT, 'test', 'shots'), exist_ok=True)
OUT = os.path.join(ROOT, 'test', 'shots') + '/'
URL = 'file://' + os.path.join(ROOT, 'site', 'index.html')
async def wait_mode(pg, m, limit=15000):
    for _ in range(limit // 100):
        if await pg.evaluate('()=>SITE.mode') == m: return True
        await pg.wait_for_timeout(100)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        errs = []
        def hook(pg):
            pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); hook(pg)
        await pg.goto(URL)
        await wait_mode(pg, 'intro')
        for tt, name in [(1.6, 'J1'), (2.7, 'J2'), (3.9, 'J3')]:
            while await pg.evaluate('()=>introT') < tt: await pg.wait_for_timeout(40)
            await pg.screenshot(path=f'{OUT}{name}.png')
        await wait_mode(pg, 'tour'); await pg.wait_for_timeout(1800)
        await pg.screenshot(path=f'{OUT}H0.png')
        print('route', await pg.evaluate("()=>ROUTE.pts.map(p=>p.c)"))
        for k in [2, 5]:
            await pg.evaluate(f'()=>jumpTo({k}, false)'); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'{OUT}K{k}.png')
        await pg.evaluate('()=>jumpTo(2,false)'); await pg.wait_for_timeout(900)
        await pg.click('[data-dossier="kubik"]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}D1.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        print('sheet hidden', await pg.evaluate("()=>document.getElementById('sheet').hidden"))
        # play: hangar, fly, eject, debrief
        await pg.click('#btnPlay'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f'{OUT}P0.png')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}P1.png')
        await pg.click('#ejectBtn'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}P2.png')
        await pg.wait_for_timeout(4200)
        await pg.screenshot(path=f'{OUT}P3.png')
        print('after eject', await pg.evaluate("()=>({mode:SITE.mode, debrief:!document.getElementById('debrief').hidden, scroll:scrollY, playing:document.documentElement.classList.contains('playing'), tally:document.getElementById('tally').textContent})"))
        await pg.click('#dbWork'); await pg.wait_for_timeout(1500)
        print('after work btn', await pg.evaluate("()=>({k:Math.round(pD), hash:location.hash})"))
        # mayday
        await pg.keyboard.type('mayday'); await pg.wait_for_timeout(1200)
        print('mayday', await pg.evaluate("()=>({k:Math.round(pT), toast:document.getElementById('toast').textContent})"))
        await pg.close()
        # phone
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2); hook(pg)
        await pg.goto(URL); await wait_mode(pg, 'intro'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f'{OUT}M0.png')
        await wait_mode(pg, 'tour'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}M1.png')
        for k in [1, 5, 8]:
            await pg.evaluate(f'()=>jumpTo({k}, false)'); await pg.wait_for_timeout(1400)
            await pg.screenshot(path=f'{OUT}M{k+1}.png')
        await pg.close()
        # reduced motion + deep link
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
        pg = await ctx.new_page(); hook(pg)
        t0 = asyncio.get_event_loop().time()
        await pg.goto(URL); ok = await wait_mode(pg, 'tour')
        print('reduced: tour after', round(asyncio.get_event_loop().time() - t0, 2), 's', ok)
        await pg.wait_for_timeout(900); await pg.screenshot(path=f'{OUT}R0.png')
        await pg.goto(URL + '#peakx'); await pg.reload(); ok = await wait_mode(pg, 'tour')
        await pg.wait_for_timeout(1200); await pg.screenshot(path=f'{OUT}R1.png')
        print('deep', await pg.evaluate("()=>({k:Math.round(pT), hash:location.hash})"))
        print('ERRORS', errs[:10])
        await b.close()
asyncio.run(main())
