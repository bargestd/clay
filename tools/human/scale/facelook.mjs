// The faces held by their height on the screen (ladder.ts faceShows, FACE.px), looked at (Adam at scale, 14 Dec 2026).
// One page of the street playground's crowd (60 people on High, the ladder, seed 7, the screen at 2x as the crowd
// numbers were taken), run live a while, then held (the page's pause: nothing updated, the frame still drawn) and each
// person's face made where a rule says so, as update makes it, so the bodies stay as they are; shot three ways:
//   rule: the faces as the half-pixel rule leaves them (held under the line, made at every step above it);
//   live: every face made at the same moment (FACE.px nearly 0: no one held but the far stand-ins);
//   old:  the ladder's rung alone (FACE.px 0: L3 and L4 never made), after the crowd ran on a while that way, against
//   rule2: the rule again at those same bodies.
// rule against live is what the rule's held faces cost the picture (it should be under half a pixel of move: nothing
// to see); old against rule2 is what the rule gives back (the tall L3 faces frozen by the rung alone). Each pair
// compared pixel by pixel over the whole frame and in each person's head box; the worst heads cropped at 4x, side by
// side, into .cache/human-scale/face-look/. No timing: no lock.
// node facelook.mjs [--people=60] [--q=high] [--port=4587] [--run=15] [--on=2.5]
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '60')), Q = opt('q', 'high'), port = Number(opt('port', '4587')), RUN = Number(opt('run', '15')), ON = Number(opt('on', '2.5'));
const DIR = ROOT + '.cache/human-scale/face-look/';
mkdirSync(DIR, { recursive: true });
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0&q=${Q}&facepx=0.5`, { timeout: 900000 });
  // (made, all of them; not "none waiting to show": walkers come into view all the time)
  // (at most 20 minutes for the last few under a loaded machine: then on with those made, said)
  await page.waitForFunction((n) => { const s = window.__street; return s?.state.ready && s.people.length >= n; }, people, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction((n) => window.__street.people.filter((p) => p.h.made).length >= n, people, { timeout: 1200000, polling: 1000 }).catch(() => {});
  console.log(`made: ${await page.evaluate(() => window.__street.people.filter((p) => p.h.made).length)} of ${people}; failed: ${await page.evaluate(() => JSON.stringify(window.__street.state.failed ?? []))}`);
  await page.waitForTimeout(RUN * 1000);
  const wait = (ms) => page.waitForTimeout(ms);
  // (the page held (its pause: nothing updated, the frame still drawn), then each person's face made as update makes it,
  // by the Rust rig's face kernel at the person's own time, where the rule at FACE.px says so: the bodies stay as they
  // are and only the faces made change)
  // (the head's hair hidden by Adam's own switch, the Teeth & Eyeball tool's (figure.hairHidden: its lashes as cards):
  // hair still arriving from the hair workers while the page is held would differ between shots, and covers faces)
  const hold = async () => {
    await page.evaluate(() => { const s = window.__street; s.street.set({ paused: true }); for (const p of s.people) if (p.h.figure) p.h.figure.hairHidden = true; });
    await wait(1500);
  };
  const tick = async (px) => {
    const n = await page.evaluate((px) => {
      const s = window.__street; s.FACE.px = px; let n = 0;
      for (const p of s.people) { const h = p.h; if (h.made && !h.dead && h.rig && h.faceTicked(h.step)) { h.faceTick(h.rig); n++; } }
      return n;
    }, px);
    await wait(500);
    return n;
  };
  const who = () => page.evaluate(() => {
    const s = window.__street, T = s.THREE, v = new T.Vector3(), W = s.renderer.domElement.width, H = s.renderer.domElement.height;
    return s.people.map((p, i) => {
      const h = p.h, o = h.object;
      o.updateMatrixWorld();
      v.set(0, h.statureM * 0.92, 0).applyMatrix4(o.matrixWorld).project(s.camera);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H, r = Math.max(6, (h.screenPx || 0) * 0.06);
      return { i, level: h.ladderLevel, low: !!h.ladderLow, px: Math.round(h.screenPx || 0), faceOn: h.faceOn, far: !!h.farStand, seen: h.inView !== false && v.z < 1, talk: h.face?.clip, box: [Math.round(x - r), Math.round(y - r), Math.round(x + r), Math.round(y + r)] };
    });
  });
  // (the views: the page's own camera on the crowd, and 0.9 m in front of the faces of the K tallest at the middle
  // level and the two tallest at the near level, picked at the first hold and followed to where they stand at the
  // second; the levels stay as they were picked at the page's camera, for nothing is updated while held)
  const K = Number(opt('faces', '6'));
  let chosen = null;
  const views = () => page.evaluate(([K, chosen]) => {
    const s = window.__street, T = s.THREE;
    const out = [{ name: 'crowd', at: s.camera.position.toArray(), look: s.controls.target.toArray() }];
    const ps = s.people.map((p, i) => ({ h: p.h, i })).filter(({ h }) => h.made && h.ladderLevel >= 0 && h.inView !== false);
    const tall = (l, n) => ps.filter(({ h }) => h.ladderLevel === l).sort((a, b) => b.h.screenPx - a.h.screenPx).slice(0, n).map(({ i }) => i);
    const ids = chosen ?? [...tall(3, K), ...tall(2, 2)];
    for (const i of ids) {
      const h = s.people[i]?.h; if (!h) continue;
      const o = h.object; o.updateMatrixWorld();
      const head = new T.Vector3(0, h.statureM * 0.92, 0).applyMatrix4(o.matrixWorld);
      const fwd = new T.Vector3(0, 0, 1).transformDirection(o.matrixWorld); fwd.y = 0; fwd.normalize();
      out.push({ name: `face-${i}`, i, level: h.ladderLevel, low: !!h.ladderLow, px: Math.round(h.screenPx), faceOn: h.faceOn, talk: h.face?.clip, at: head.clone().addScaledVector(fwd, 0.9).toArray(), look: head.toArray() });
    }
    return out;
  }, [K, chosen]);
  const shoot = async (tag, vs) => {
    for (const v of vs) {
      await page.evaluate((v) => new Promise((ok) => {
        const s = window.__street; s.camera.position.set(...v.at); s.controls.target.set(...v.look); s.controls.update();
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)));
      }), v);
      await page.screenshot({ path: `${DIR}${tag}-${v.name}.png`, type: 'png' });
    }
    // (the page's own camera back)
    await page.evaluate((v) => { const s = window.__street; s.camera.position.set(...v.at); s.controls.target.set(...v.look); s.controls.update(); }, vs[0]);
    await wait(300);
  };
  await hold();
  const crowd = await who(), v1 = await views();
  chosen = v1.filter((v) => v.i !== undefined).map((v) => v.i);
  await shoot('rule', v1);
  console.log(`faces made for the live shot: ${await tick(1e-9)}`);
  await shoot('live', v1);
  // (the crowd run on by the rung alone, so the L3 faces fall behind, then held and shot; then the rule's faces made at
  // the same bodies)
  await page.evaluate(() => { const s = window.__street; s.FACE.px = 0; s.street.set({ paused: false }); });
  await wait(ON * 1000);
  await hold();
  const crowd2 = await who(), v2 = await views();
  await shoot('old', v2);
  console.log(`faces made by the rule at the old shot's bodies: ${await tick(0.5)}`);
  await shoot('rule2', v2);
  await page.evaluate(() => { const s = window.__street; for (const p of s.people) if (p.h.figure) p.h.figure.hairHidden = false; s.street.set({ paused: false }); });
  writeFileSync(`${DIR}people.json`, JSON.stringify({ crowd, crowd2, v1, v2 }, null, 1));
  // (the comparing in Python's PIL: the whole frame and each seen head's box)
  const py = `
import json, sys
from PIL import Image, ImageChops
D = sys.argv[1]
J = json.load(open(D + 'people.json'))
NEAR = Image.Resampling.NEAREST
def load(n): return Image.open(D + n + '.png').convert('RGB')
def stats(d):
    h = d.histogram(); return sum(h[1:]), sum(h[16:]), max((i for i, c in enumerate(h) if c), default=0)
def cmp(a, b, crowd, views, tag):
    A = load(a + '-crowd'); B = load(b + '-crowd'); d = ImageChops.difference(A, B).convert('L')
    n, big, mx = stats(d)
    print(f'{a} against {b}, the crowd view: {n} pixels differ ({big} by 16/255 or more), most {mx}/255')
    rows = []
    for p in crowd:
        if not p['seen']: continue
        x0, y0, x1, y1 = p['box']; x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(A.width, x1), min(A.height, y1)
        if x1 <= x0 or y1 <= y0: continue
        c = d.crop((x0, y0, x1, y1)); k, kb, m = stats(c); rows.append((kb, m, k, p))
    by = {}
    for kb, m, k, p in rows:
        key = f"L{p['level']}{'-' if p['low'] else ''} {'made' if p['faceOn'] else 'held'}"
        e = by.setdefault(key, [0, 0, 0, 0]); e[0] += 1; e[1] += 1 if kb else 0; e[2] = max(e[2], m); e[3] = max(e[3], p['px'])
    for key, e in sorted(by.items()): print(f'  {key:>12}: {e[0]} heads in view, {e[1]} with pixels moved by 16/255 or more, most {e[2]}/255, tallest {e[3]} px')
    rows.sort(key=lambda r: (-r[0], -r[1]))
    tiles = []
    for kb, m, k, p in [r for r in rows if r[1] > 0][:6]:
        x0, y0, x1, y1 = p['box']
        print(f"  crowd view, person {p['i']} L{p['level']}{'-' if p['low'] else ''} {p['px']} px ({p['talk']}): {k} pixels differ, {kb} by 16+, most {m}/255")
        row = []
        for I in (A, B, ImageChops.difference(A, B)):
            t = I.crop((x0, y0, x1, y1)); row.append(t.resize((t.width * 4, t.height * 4), NEAR))
        tiles.append(row)
    for v in views:
        if 'i' not in v: continue
        A2 = load(a + '-' + v['name']); B2 = load(b + '-' + v['name'])
        W, H = A2.size; box = (W // 2 - 360, H // 2 - 400, W // 2 + 360, H // 2 + 320)
        dd = ImageChops.difference(A2, B2).convert('L'); k, kb, m = stats(dd.crop(box)); kw, kbw, mw = stats(dd)
        print(f"  {v['name']} (L{v['level']}{'-' if v['low'] else ''}, {v['px']} px at the crowd's camera, {v['talk']}): its face box {k} pixels differ, {kb} by 16+, most {m}/255; the whole view {kw} / {kbw}")
        tiles.append([I.crop(box) for I in (A2, B2, ImageChops.difference(A2, B2))])
    if tiles:
        cw = max(t.width for r in tiles for t in r); S = Image.new('RGB', (cw * 3, sum(max(t.height for t in r) for r in tiles)), (40, 40, 40)); y = 0
        for r in tiles:
            for j, t in enumerate(r): S.paste(t, (j * cw, y))
            y += max(t.height for t in r)
        S.save(D + f'sheet-{tag}.png'); print(f'  the sheet ({a} | {b} | difference): {D}sheet-{tag}.png')
cmp('rule', 'live', J['crowd'], J['v1'], 'rule-live')
cmp('old', 'rule2', J['crowd2'], J['v2'], 'old-rule')
`;
  console.log(execFileSync('python3', ['-c', py, DIR], { encoding: 'utf8' }));
  const lv = {};
  for (const p of crowd) { const k = `L${p.level}${p.low ? '-' : ''}`; lv[k] ??= [0, 0, 0]; lv[k][0]++; if (p.faceOn) lv[k][1]++; lv[k][2] = Math.max(lv[k][2], p.px); }
  console.log('the crowd at the first stop (level: people, faces made by the rule, tallest px):', JSON.stringify(lv));
} finally { await browser.close(); await server.close(); }
process.exit(0);
