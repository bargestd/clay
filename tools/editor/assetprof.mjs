// What placed assets cost the frame, uncapped, in play (the editor closed), at fixed poses: N assets of Clay's library
// (procedural props, a mix of models) scattered round the view, drawn and hidden in turn (interleaved rounds), with the
// build time (main thread) of the whole list and the draws, triangles and memory they add.
//   node tools/editor/assetprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--n=300] [--rounds=3] [--kit]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const n = Number(args.n ?? 300);
const rounds = Number(args.rounds ?? 3);
const POSES = { street: [1820, -5470, 25, 30, -8], air: [1700, -5700, 300, 25, -30] };
// --kit: the props kit's Accra models instead (src/render/kit: textured, one draw a model a block)
const KINDS = args.kit
  ? ['accra/container-shop#4', 'accra/kiosk#7', 'accra/umbrella#0', 'accra/monobloc', 'accra/polytank#1000', 'accra/canopy#0', 'accra/table-stall', 'accra/skip', 'accra/generator', 'accra/billboard#10']
  : ['proc/crate', 'proc/barrel', 'proc/bench', 'proc/lamp', 'proc/planter', 'proc/bollard', 'proc/watertower', 'proc/shed', 'proc/parasol', 'proc/rock'];

const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const [name, p] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?q=${preset}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
    const s0 = await page.evaluate(() => window.__accra.stats());
    // the list straight to the game's drawer (as world.json would give it): N assets within 300 m of the view's middle
    const built = await page.evaluate(async ([N, kinds, at]) => {
      const a = await window.__accra.editor.host.placedAssets();
      // (its programs warm as the editor opening warms them: a few seconds of drawing a triangle)
      await new Promise((r) => setTimeout(r, 4000));
      const list = [];
      let seed = 1;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < N; i++) {
        const r = 300 * Math.sqrt(rnd()), t = rnd() * Math.PI * 2;
        list.push({ id: `p${i}`, asset: kinds[i % kinds.length], x: at[0] + Math.cos(t) * r + 120, y: at[1] + Math.sin(t) * r + 120, dz: 0, turn: rnd() * 6.28, scale: [1, 1, 1] });
      }
      // the longest frame while it builds (the main thread's share), first with the models still to make, then again
      // (an edit: the models made)
      const timed = async () => {
        let worst = 0, last = performance.now(), on = true;
        const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (on) requestAnimationFrame(f); };
        requestAnimationFrame(f);
        const t0 = performance.now();
        await a.set(list);
        const ms = performance.now() - t0;
        await new Promise((r) => setTimeout(r, 100));
        on = false;
        return { ms, worst };
      };
      await a.set([]);
      const first = await timed(), again = await timed();
      a.update(window.__accra.editor.host.camera.position);
      return { first, again, batches: a.group.children.length, drawn: a.drawn };
    }, [n, KINDS, p]);
    await page.evaluate(() => window.__accra.idle(30000));
    const on = [], off = [];
    let sOn = null, sOff = null;
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(async () => { (await window.__accra.editor.host.placedAssets()).group.visible = true; });
      on.push(await measure(page));
      sOn = await page.evaluate(() => window.__accra.stats());
      await page.evaluate(async () => { (await window.__accra.editor.host.placedAssets()).group.visible = false; });
      off.push(await measure(page));
      sOff = await page.evaluate(() => window.__accra.stats());
    }
    await page.close();
    console.log(name.padEnd(6), `${n} assets (build ${built.first.ms.toFixed(0)} ms, longest frame ${built.first.worst.toFixed(1)} ms; again ${built.again.ms.toFixed(0)} ms, longest ${built.again.worst.toFixed(1)} ms; ${built.batches} batches, ${built.drawn} in range) | shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
      `| draws ${sOff.calls} -> ${sOn.calls}, tris ${(sOff.tris / 1e6).toFixed(2)}M -> ${(sOn.tris / 1e6).toFixed(2)}M | GPU MB ${s0.gpuMemMB.toFixed(1)} -> ${sOn.gpuMemMB.toFixed(1)} | assets ${JSON.stringify(sOn.memory?.assets ?? null)}`);
  }
} finally {
  await browser.close();
}
