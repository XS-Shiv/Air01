import asyncio
import os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(ROOT, 'test', 'shots'), exist_ok=True)
OUT = os.path.join(ROOT, 'test', 'shots') + '/'
URL = 'file://' + os.path.join(ROOT, 'site', 'index.html')
POS = "()=>({x:+player.x.toFixed(1), y:+player.y.toFixed(1), z:+player.z.toFixed(1), v:+FL.v.toFixed(0), goal:goalK, pD:+pD.toFixed(2)})"
async def wait_mode(pg, m, limit=20000):
    for _ in range(limit // 100):
        if await pg.evaluate('()=>SITE.mode') == m: return True
        await pg.wait_for_timeout(100)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        errs = []
        pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL); await wait_mode(pg, 'tour'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}V0.png')
        fps = await pg.evaluate("""() => new Promise(r=>{let n=0,t0=performance.now();function f(){n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else r(n/((performance.now()-t0)/1000));} requestAnimationFrame(f);})""")
        print('fps', round(fps, 1))
        for k in range(1, 11):
            await pg.keyboard.press('PageDown'); await pg.wait_for_timeout(2600)
            a = await pg.evaluate(POS); await pg.screenshot(path=f'{OUT}V{k:02d}.png')
            await pg.wait_for_timeout(1000); c = await pg.evaluate(POS)
            moved = round(((a['x']-c['x'])**2 + (a['y']-c['y'])**2) ** .5, 1)
            print('stop', k, a, 'moved in 1s:', moved)
        # long jump back to the start, then to landing (cloud cut)
        await pg.click('#logo'); await pg.wait_for_timeout(1500); print('home', await pg.evaluate(POS))
        await pg.click('.b-list'); await pg.wait_for_timeout(200); await pg.screenshot(path=f'{OUT}Vflash.png'); await pg.wait_for_timeout(1500)
        print('landing', await pg.evaluate(POS))
        await pg.click('#btnPlay'); await pg.wait_for_timeout(600); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2000)
        print('play alive', await pg.evaluate("()=>({alive:player.alive, title:S.title, mode:SITE.mode})"))
        await pg.click('#ejectBtn'); await pg.wait_for_timeout(6000)
        print('back', await pg.evaluate("()=>({mode:SITE.mode, debrief:!document.getElementById('debrief').hidden})"))
        await pg.click('#dbClose'); await pg.wait_for_timeout(1500); print('after play flying', await pg.evaluate(POS))
        await pg.close()
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        await pg.goto(URL); await wait_mode(pg, 'tour'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}W0.png')
        for k in [2, 8]:
            await pg.evaluate(f'()=>jumpTo({k}, false)'); await pg.wait_for_timeout(2500); await pg.screenshot(path=f'{OUT}W{k}.png')
        print('ERRORS', errs[:10])
        await b.close()
asyncio.run(main())
