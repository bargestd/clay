// The goods at arm's reach (close.py; src/render/tradeClose.ts) alone on the stalls' page, each kind laid out warm to iced,
// seen from all round: node tools/trade/hawkers/closeshots.mjs <outdir> [view,view] [--only=load-water,..] [--night]
// [--level=close|near] [--base=http://127.0.0.1:5391/]. Pictures are not for git.
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../../lib.mjs';
const args = process.argv.slice(2), [dir, pick] = args.filter((a) => !a.startsWith('--')), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const night = args.includes('--night'), level = opt('level', 'close'), only = opt('only', '')?.split(',').filter(Boolean);
const swaps = JSON.parse(await readFile(join(ROOT, 'src/render/tradeClose.json'), 'utf8')), kinds = JSON.parse(await readFile(join(ROOT, 'src/render/tradeKinds.json'), 'utf8'));
const loads = Object.keys(swaps.loads).map((n) => ({ n, close: swaps.loads[n], near: kinds.loads[n].slice(0, 2) }));
// (the pieces no one carries: by their place after the loads)
const named = new Set(loads.map((l) => l.close.join()));
swaps.swaps.filter((s) => !named.has(s.slice(2).join())).forEach((s, i) => loads.push({ n: ['bofrot-heap', 'bottle-row', 'bottle-row-sobolo', 'bottle-row-water'][i] ?? `piece${i}`, close: s.slice(2), near: s.slice(0, 2) }));
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.error(`${m.type()}:`, m.text().slice(0, 1500)); bad++; } });
  await page.goto(`${opt('base', 'http://127.0.0.1:5391/')}playground/trade.html?show=umbrella&n=1&level=close${night ? '&night=1' : ''}${opt('set', '') ? `&${opt('set', '')}` : ''}`);
  await page.waitForFunction(() => window.__trade, null, { timeout: 60000 });
  await page.evaluate(() => window.__trade.ready);
  await page.evaluate(() => { document.getElementById('at').style.display = 'none'; });
  for (const l of loads.filter((x) => !only?.length || only.includes(x.n))) {
    const box = await page.evaluate(([ids, closeLevel]) => {
      const t = window.__trade.trade, scene = t.group.parent;
      t.group.visible = false;
      (window.__mine ?? []).forEach((m) => scene.remove(m));
      window.__mine = [];
      let top = 0, half = 0;
      const geos = ids.map((g) => (g < 0 ? null : t.stuff.geoms[g].clone()));
      for (const g of geos) if (g) { g.computeBoundingBox(); top = Math.max(top, g.boundingBox.max.y); half = Math.max(half, g.boundingBox.max.x); }
      ids.forEach((g, part) => {
        if (g < 0) return;
        const geo = geos[part], isClose = g >= t.closeFrom, mat = t.mats[(isClose ? 2 : 0) + (part && t.mats.length > 1 ? 1 : 0)];
        const step = half * 2 + 0.16, m = new t.group.children[0].constructor(geo, mat, 4);
        const inst = new Float32Array(16), at = new Float32Array(64);
        for (let k = 0; k < 4; k++) {
          at.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (k - 1.5) * step, 0, 0, 1], k * 16);
          inst.set([0xd8 / 255 * 0 + 0xc83838, 0x3a6ea8, 0xe8e2d0, 17 + 64 * (k * 13 + 5) + 8192 * k], k * 4);
        }
        m.instanceMatrix.array.set(at); m.instanceMatrix.needsUpdate = true;
        const A = t.group.children.find((c) => c.geometry?.getAttribute('aInst'))?.geometry.getAttribute('aInst');
        geo.setAttribute('aInst', new A.constructor(inst, 4));
        m.castShadow = !part; m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = part ? 3 : 0;
        scene.add(m); window.__mine.push(m);
      });
      return { top, half, step: half * 2 + 0.16 };
    }, [level === 'close' ? l.close : l.near, level === 'close']);
    const w = box.step * 2, mid = [0, box.top * 0.45, 0], far = w * 1.15 + 0.2;
    const x = (k) => (k - 1.5) * box.step, d = box.half + 0.34;
    const views = { all: [[0, box.top + 0.45, far], mid, 46], back: [[0, box.top + 0.45, -far], mid, 46], down: [[0.01, far * 1.0 + 0.3, 0.02], [0, 0, 0], 50], low: [[w * 0.3, 0.14, far * 0.8], mid, 50], left: [[-far, 0.5, 0.4], mid, 40] };
    for (let k = 0; k < 4; k++) { views[`hand${k}`] = [[x(k) + 0.06, box.top + 0.17, d], [x(k), box.top * 0.6, 0], 46]; views[`macro${k}`] = [[x(k) + 0.05, box.top + 0.06, box.half + 0.06], [x(k) + 0.02, box.top * 0.75, 0.04], 42]; views[`side${k}`] = [[x(k) + 0.05, box.top * 0.55, d], [x(k), box.top * 0.5, 0], 46]; }
    for (const [name, [cam, to, fov]] of Object.entries(views)) {
      if (pick && pick !== 'every' && !pick.split(',').includes(name)) continue;
      await page.evaluate(([c, o, f]) => { window.__trade.look(c, o, f); window.__trade.draw(); window.__trade.draw(); }, [cam, to, fov]);
      await page.screenshot({ path: join(dir, `${l.n}-${name}.jpg`), type: 'jpeg', quality: 90 });
    }
    console.log(l.n, JSON.stringify(box), await page.evaluate(() => window.__trade.info.render.triangles));
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
