import asyncio, os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'test', 'shots') + '/'; os.makedirs(OUT, exist_ok=True)
URL = 'file://' + os.path.join(ROOT, 'site', 'index.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        errs = []
        for vw, vh, tag in [(1280, 800, 'd'), (390, 844, 'm')]:
            pg = await b.new_page(viewport={'width': vw, 'height': vh})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL)
            for _ in range(200):
                if await pg.evaluate('()=>SITE.mode') == 'tour': break
                await pg.wait_for_timeout(100)
            await pg.wait_for_timeout(800)
            await pg.evaluate('()=>{ enterPlay(); start(); }'); await pg.wait_for_timeout(1200)
            for v in (1, 2):
                await pg.evaluate(f'()=>{{ S.view = {v}; }}'); await pg.wait_for_timeout(900)
                await pg.screenshot(path=f'{OUT}C{tag}{v}.png')
            await pg.keyboard.press('KeyV'); await pg.wait_for_timeout(300)
            print(tag, 'view after V', await pg.evaluate('()=>S.view'), 'hint shown', await pg.evaluate("()=>!$('hint').classList.contains('hide')"))
            await pg.close()
        print('errors', errs)
        await b.close()
asyncio.run(main())
