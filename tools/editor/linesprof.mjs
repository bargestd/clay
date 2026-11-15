// What placed power lines cost the frame, uncapped, in play (the editor closed), at fixed poses: N lines of 9 poles
// round the view, drawn and hidden in turn (interleaved rounds), with the time to build them (main thread) and the
// draws and memory they add. Since 6 Nov 2026 `--look` gives the lines a look (src/data/powerLines.ts): city (the
// city's pole, three wires: as every line was before), wood (vertical, 4 wires, a lamp every second pole), concrete
// (horizontal, 3), tower (concrete, arms either side, 6), pylon (lattice towers 300 m apart, 6 and an earth wire), mix
// (each in turn, every eighth a pylon line). Since 7 Nov 2026 the pose `close` stands the camera 6 m up in the middle of
// the lines (the close-up level, Quality.powerNear, at work: --qset=powerNear:0 for the same without it), and
// --poses picks the poses.
//   node tools/editor/linesprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--qset=k:v] [--n=40] [--rounds=3]
//     [--look=city] [--poses=street,air,close] [--abnear]
// --abnear: three states interleaved in one page, the lines hidden, shown with the close-up level and shown without it
// (its range set to 0 and the ribbons hidden at run time: the far models everywhere), for the close-up level's own cost.
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const n = Number(args.n ?? 40);
const rounds = Number(args.rounds ?? 3);
const look = args.look ?? 'city';
const LOOKS = {
  city: {},
  wood: { pole: 'wood', arrange: 'vertical', wires: 4, height: 9, lamps: [0, 2, 4, 6, 8] },
  concrete: { pole: 'concrete', arrange: 'horizontal', wires: 3, height: 11 },
  tower: { pole: 'concrete', arrange: 'tower', wires: 6, height: 13 },
  pylon: { pole: 'pylon', arrange: 'tower', wires: 6, height: 36, interval: 300 },
};
const POSES = { street: [1820, -5470, 25, 30, -8], air: [1700, -5700, 300, 25, -30], close: [2030, -5260, 6, 30, 0] };
const poses = (args.poses ?? 'street,air').split(',');

// (Playwright's own Chromium, or Chrome where that is not installed, uncapped either way)
const browser = await launchGpuBrowser({ uncapped: true }).catch(() => chromium.launch({ headless: true, channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] }));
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
  for (const [name, p] of Object.entries(POSES).filter(([k]) => poses.includes(k))) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?q=${preset}${args.qset ? `&qset=${args.qset}` : ''}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
    const built = await page.evaluate(async ([N, at, look, LOOKS, around]) => {
      const l = await window.__accra.editor.host.powerLines();
      const list = [], kinds = ['wood', 'concrete', 'city', 'tower'];
      for (let i = 0; i < N; i++) {
        const k = look === 'mix' ? (i % 8 === 7 ? 'pylon' : kinds[i % 4]) : look;
        // (round the camera for `close`, ahead of it otherwise)
        const x0 = around ? at[0] - 210 : at[0] + 120, y0 = around ? at[1] - 175 : at[1] + 120;
        list.push({ id: `l${i}`, x: x0 + (i % 8) * 60, y: y0 + Math.floor(i / 8) * 70, turn: (i * 0.7) % 3.14, poles: 9, interval: 30, height: 9.2, timber: i % 2 === 1, ...LOOKS[k] });
      }
      // (the place worker makes them: the time from the list given to their draws made)
      const t0 = performance.now();
      l.set(list);
      while (!l.group.children.length && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 5));
      const ms = performance.now() - t0;
      l.update(window.__accra.editor.host.camera.position);
      return { ms, objects: l.group.children.length };
    }, [n, p, look, LOOKS, name === 'close']);
    await page.evaluate(() => window.__accra.idle(30000));
    const on = [], off = [];
    let sOn = null, sOff = null;
    if (args.abnear) {
      const near = [], far = [], none = [], st = {};
      const state = (k) => page.evaluate(async (k) => {
        const d = await window.__accra.editor.host.powerLines();
        d._range ??= d.near?.range ?? 0;
        d.group.visible = k !== 'none';
        if (d.near) d.near.range = k === 'near' ? d._range : 0;
        for (const b of d.batches) if (b.ribbon) b.ribbon.visible = k === 'near';
        d.nearX = NaN;
        d.update(window.__accra.editor.host.camera.position);
        return d.nearShown;
      }, k);
      let nearN = 0;
      for (let r = 0; r < rounds; r++) {
        for (const [k, arr] of [['near', near], ['far', far], ['none', none]]) {
          const n = await state(k);
          if (k === 'near') nearN = n;
          arr.push(await measure(page));
          st[k] = await page.evaluate(() => window.__accra.stats());
        }
      }
      await page.close();
      // (the least of each state's rounds too: with another page on the GPU now and then, a round is slow by whole
      // milliseconds, never fast)
      const f = (a) => `${med(a).toFixed(2)}, least ${Math.min(...a).toFixed(2)} (${a.map((v) => v.toFixed(2)).join('/')})`;
      console.log(name.padEnd(6), `${look}: ${n} lines | none ${f(none)} | far models ${f(far)} | near level ${f(near)} | near - far ${(med(near) - med(far)).toFixed(2)} ms, least ${(Math.min(...near) - Math.min(...far)).toFixed(2)} ms`,
        `| draws ${st.none.calls} / ${st.far.calls} / ${st.near.calls} | triangles ${st.none.tris} / ${st.far.tris} / ${st.near.tris} | near poles ${nearN}`);
      continue;
    }
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(async () => { (await window.__accra.editor.host.powerLines()).group.visible = true; });
      on.push(await measure(page));
      sOn = await page.evaluate(() => window.__accra.stats());
      await page.evaluate(async () => { (await window.__accra.editor.host.powerLines()).group.visible = false; });
      off.push(await measure(page));
      sOff = await page.evaluate(() => window.__accra.stats());
    }
    const nearN = await page.evaluate(async () => (await window.__accra.editor.host.powerLines()).nearShown);
    await page.close();
    console.log(name.padEnd(6), `${look}: ${n} lines of 9 poles (made and shown in ${built.ms.toFixed(1)} ms, ${built.objects} draws' objects) | shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
      `| draws ${sOff.calls} -> ${sOn.calls} | triangles ${sOff.tris} -> ${sOn.tris} | lines ${JSON.stringify(sOn.memory?.powerlines ?? null)} B | near poles ${nearN}`);
  }
} finally {
  await browser.close();
}
