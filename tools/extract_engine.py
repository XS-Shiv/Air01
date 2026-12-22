"""Pull the FLY v2 engine out of the standalone game and patch it for the site."""
import re, sys
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, 'game', 'index.html')).read()
js = src.split("<script>\n'use strict';", 1)[1].split('</script>')[0]
# drop the standalone frame loop and boot; the site supplies its own
js = js.split('let gframe = 0;')[0]

def sub(old, new, count=1):
    global js
    n = js.count(old)
    if n != count:
        sys.exit(f'patch failed ({n} matches): {old[:70]!r}')
    js = js.replace(old, new)

# 1. world generation as a generator that reports progress
sub('function genWorld(seed) {', 'function* genWorldGen(seed) {')
sub("""  for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) {
    let v = 0, amp = 0.5, norm = 0;""", """  for (let y = 0; y < MS; y++) { if ((y & 15) === 0) yield 0.62 * y / MS; for (let x = 0; x < MS; x++) {
    let v = 0, amp = 0.5, norm = 0;""")
sub("""    N2[y * MS + x] = w / norm;
  }""", """    N2[y * MS + x] = w / norm;
  } }""")
sub("""  for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) {
    const i = y * MS + x, n = N[i], hq = HQ[i];""", """  for (let y = 0; y < MS; y++) { if ((y & 63) === 0) yield 0.62 + 0.2 * y / MS; for (let x = 0; x < MS; x++) {
    const i = y * MS + x, n = N[i], hq = HQ[i];""")
sub("""    CMAP[i] = col;
  }""", """    CMAP[i] = col;
  } }
  yield 0.84;""")
sub("  // villages: red roofs on low flat land", "  yield 0.94;\n  // villages: red roofs on low flat land")
# 2. sound is off until the visitor turns it on
sub("const AU = { ctx: null, on: true, vol: 0.6 };", "const AU = { ctx: null, on: false, vol: 0.6 };")
# 3. game keys only while playing; the page keeps its own keys otherwise
sub("addEventListener('keydown', e => {\n", "addEventListener('keydown', e => {\n  if (!window.SITE || SITE.mode !== 'play') return;\n")
sub("cv.addEventListener('pointerdown', e => {\n", "cv.addEventListener('pointerdown', e => {\n  if (!window.SITE || SITE.mode !== 'play') return;\n")
# 4. attract flight can be steered by the site (keeps the hero jet near its island)
sub("""    sx = Math.sin(S.time * 0.17) * 0.35 + Math.sin(S.time * 0.05) * 0.25;""",
    """    const at = window.ATTRACT ? ATTRACT(j) : null;
    sx = at ? at.sx : Math.sin(S.time * 0.17) * 0.35 + Math.sin(S.time * 0.05) * 0.25;""")
# 5. hooks
sub("  msgEl.style.opacity = 0; renderHangar();\n}", "  msgEl.style.opacity = 0; renderHangar();\n  if (window.SITE && SITE.onHangar) SITE.onHangar();\n}")
sub("function render(dt) {\n  setupCamera(dt);", "function render(dt, noCam) {\n  if (!noCam) setupCamera(dt);")
sub("function toggleSound() { AU.on = !AU.on;", "function toggleSound() { AU.on = !AU.on; if (window.SITE && SITE.onSound) SITE.onSound();")
open(os.path.join(ROOT, 'site', 'src', 'engine.js'), 'w').write("'use strict';\n/* FLY engine, extracted from the standalone game by tools/extract_engine.py */\n" + js.strip() + '\n')
print('engine lines:', js.count('\n'))
