// What laying the roads flush on the ground costs (tools/roads/flushcheck.mjs checks that they are): at street poses,
// one page, uncapped, 1920 x 1080: the road layers' triangles in the scene (base: carriageways, decks, decals; detail:
// sidewalks, kerbs), the mean generation time of a road base chunk and a street detail chunk over every chunk the visit
// made, and the median frame interval over `--rounds` x 240 frames at each pose.
//   node tools/roads/flushprof.mjs --base=http://127.0.0.1:5233/ [--q=high] [--rounds=3] [--tag=before]
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const POSES = {
  street: [1089.5, -4326.9, 1.7, 77, -3],          // tools/profile.mjs street
  kerb: [2123.3, -6134.7, 1.8, 22, -4],
  hills: [-2930, 3833, 20, 320, -20],
  tabora: [-4728.5, 472.3, 1.7, 3, -4],
  makola: [1452, -6845, 12, 200, -22],
};
const base = args.base ?? 'http://127.0.0.1:5233/';
if (args.poses) for (const k of Object.keys(POSES)) if (!args.poses.split(',').includes(k)) delete POSES[k];
const rounds = Number(args.rounds ?? 3);
const flags = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
const browser = await launchGpuBrowser({ uncapped: true }).catch(() => chromium.launch({ headless: true, channel: 'chrome', args: flags }));
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  const out = [];
  for (const [id, p] of Object.entries(POSES)) {
    await page.evaluate((q) => window.__accra.look(...q), p);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(1500);
    const fr = [];
    for (let k = 0; k < rounds; k++) {
      fr.push(await page.evaluate(async () => {
        const dt = [];
        let last = performance.now();
        await new Promise((res) => {
          let n = 0;
          const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
          requestAnimationFrame(f);
        });
        dt.sort((a, b) => a - b);
        return dt[dt.length >> 1];
      }));
      await page.waitForTimeout(300);
    }
    fr.sort((a, b) => a - b);
    const s = await page.evaluate(() => {
      const st = window.__accra.stats(), L = st.layers ?? {};
      // (and by mesh: the road surfaces, their decals, the street detail, as loaded)
      const by = { roads: 0, decals: 0, detail: 0 };
      let root = null;
      window.__accra.life?.group && (root = window.__accra.life.group);
      while (root?.parent) root = root.parent;
      root?.traverse((o) => { const m = /^(roads|decals|detail)_/.exec(o.name); if (m && o.isMesh && o.geometry.index) by[m[1]] += o.geometry.index.count / 3; });
      return { roads: L.roads, detail: L.detail, tris: st.tris, calls: st.calls, programs: st.timings?.programs ?? 0, by };
    });
    const row = { id, frame: +fr[fr.length >> 1].toFixed(2), frames: fr.map((v) => +v.toFixed(2)), roadTris: s.roads?.tris, roadGen: +(s.roads?.genMsAvg ?? 0).toFixed(2),
      detailTris: s.detail?.tris, detailGen: +(s.detail?.genMsAvg ?? 0).toFixed(2), roadMB: +(s.roads?.geometryMB ?? 0).toFixed(1), detailMB: +(s.detail?.geometryMB ?? 0).toFixed(1),
      sceneTris: s.tris, calls: s.calls, programs: s.programs, by: s.by };
    out.push(row);
    console.log(`${id.padEnd(7)} frame ${row.frame.toFixed(2)} ms [${row.frames.join(', ')}]  road base ${row.roadTris} tris ${row.roadMB} MB, ${row.roadGen} ms a chunk;`
      + ` detail ${row.detailTris} tris ${row.detailMB} MB, ${row.detailGen} ms a chunk; scene ${(row.sceneTris / 1e6).toFixed(2)} M tris, ${row.calls} draws, ${row.programs} programs;`
      + ` loaded: surfaces ${s.by.roads}, decals ${s.by.decals}, detail ${s.by.detail} tris`);
  }
  if (args.tag) console.log(JSON.stringify({ tag: args.tag, rows: out }));
} finally {
  await browser.close();
}
