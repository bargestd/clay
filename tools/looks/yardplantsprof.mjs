// What the yards' planting costs (Quality.yardPlants / yardShrubs / yardPots; src/gen/yardPlants.ts,
// src/render/yardPlants.ts, wasm/accra-gen yardplants.rs), three ways, on one build:
//   pots   one page; at each pose the pots and ridges shown and hidden in turn (--rounds pairs, 240 uncapped frames each,
//          after the page is idle), the median of the pairs' differences; draws and triangles (all passes) per side
//   vegLive one page; at each pose the yards' plants switched off and back live (AccraApi.yardShare), --rounds pairs,
//          the median of the pairs' differences (15 Dec: the whole pages drifted from 12 to 25 ms by page order)
//   veg    whole pages, the preset as it is (A) and with yardPlants:0 (B: no yard trees, shrubs, pots), A B B A; at each
//          pose the median of three runs of 240 uncapped frames; the medians of each side's pages; draws, triangles and
//          the vegetation's instances per side
//   deal   in a page, the generation job's added work timed on the main thread (the same wasm the workers run): per
//          chunk of the district tiles the deal and merge (into a chunk's worth of vegetation records) and the props'
//          packing, ms per chunk (median, 90th, max), with what was dealt
//   node tools/looks/yardplantsprof.mjs [--base=http://127.0.0.1:5347/] [--q=high] [--rounds=5] [--size=1920x1080]
//     [--parts=pots,vegLive,veg,deal] [--poses=...] [--cycles=1 (A B B A each)] [--tiles=11_3,11_4,12_9,13_6,7_5,11_7,14_6]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5347/');
const rounds = Number(opt('rounds', 5));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const parts = opt('parts', 'pots,veg,deal').split(',');
const Q = opt('q', 'high');
// poses: x, y, height over the ground, heading, pitch
const POSES = {
  'nima-eye': [2352, -3060, 1.7, 180, 0],
  'nima-12m': [2352, -3060, 12, 180, -25],
  'nima-60m': [2352, -3000, 60, 180, -40],
  'legonh-8m': [7316, 2960, 8, 20, -25],
  'legonh-30m': [7300, 2930, 30, 20, -35],
  'madina-25m': [5793, 8420, 25, 0, -30],
  'tabora-12m': [-4650, 780, 12, 0, -25],
  'eastlegon-150m': [6457, 2700, 150, 0, -35],
};
const want = opt('poses', Object.keys(POSES).join(',')).split(',');
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 300));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const qsetOf = (extra) => ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', ''), extra].filter(Boolean).join(',');
const f2 = (v) => v.toFixed(2);

const browser = await launchGpuBrowser({ uncapped: true });
const open = async (extra) => {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&ui=0&q=${Q}&qset=${qsetOf(extra)}`);
  await waitForApp(page);
  return page;
};
const at = async (page, id) => {
  await page.evaluate((p) => window.__accra.look(...p), POSES[id]);
  await page.evaluate(() => window.__accra.idle(90000));
  await measure(page);
};
const counts = (page) => page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris, gpu: s.gpuMs, cpu: JSON.stringify(s.cpuMs ?? null), veg: JSON.stringify(s.veg ?? null).slice(0, 200) }; });
try {
  console.log(`${Q}, ${W}x${H}`);
  if (parts.includes('pots')) {
    const page = await open('');
    await page.waitForFunction(() => !!window.__accra.yardPots, null, { timeout: 60000 }).catch(() => { throw new Error('no yardPots (Quality.yardPots 0 on this preset?)'); });
    console.log(`\npots: ${rounds} pairs a pose; on = pots and ridges shown, off = hidden`);
    const show = (on) => page.evaluate((on) => window.__accra.yardPots.show(on), on);
    for (const id of want) {
      await show(true);
      await at(page, id);
      const on = [], off = [];
      for (let r = 0; r < rounds; r++) for (const side of r % 2 === 0 ? [true, false] : [false, true]) { await show(side); (side ? on : off).push(await measure(page)); }
      await show(true); await measure(page); const sOn = await counts(page);
      await show(false); await measure(page); const sOff = await counts(page);
      const d = med(on.map((v, i) => v - off[i]));
      console.log(`  ${id.padEnd(15)} on ${f2(med(on))} off ${f2(med(off))} ms: ${d >= 0 ? '+' : ''}${f2(d)} ms; draws ${sOn.calls} vs ${sOff.calls}, tris ${sOn.tris} vs ${sOff.tris}`);
    }
    await page.close();
  }
  if (parts.includes('vegLive')) {
    // (one page, the yards' plants switched off and back live (AccraApi.yardShare: the workers told, every loaded chunk
    // of plants made again), alternated: the page-to-page drift of the A B B A pages does not come in)
    const page = await open('');
    console.log(`\nveg live: ${rounds} pairs a pose in one page; on = the yards' plants as the preset deals them, off = none (the pots and ridges shown throughout)`);
    const share = async (on) => {
      await page.evaluate((on) => window.__accra.yardShare(on), on);
      await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
      await page.evaluate(() => window.__accra.idle(90000));
      await page.evaluate(() => new Promise((r) => setTimeout(r, 1500)));
    };
    const plants = (c) => { try { return JSON.parse(c.veg)?.plants ?? '?'; } catch { return c.veg.match(/"plants":(\d+)/)?.[1] ?? '?'; } };
    for (const id of want) {
      await share(true);
      await at(page, id);
      const on = [], off = [];
      for (let r = 0; r < rounds; r++) for (const side of r % 2 === 0 ? [true, false] : [false, true]) { await share(side); (side ? on : off).push(await measure(page)); }
      await share(true); await measure(page); const sOn = await counts(page);
      await share(false); await measure(page); const sOff = await counts(page);
      const d = med(on.map((v, i) => v - off[i]));
      console.log(`  ${id.padEnd(15)} on ${f2(med(on))} off ${f2(med(off))} ms: ${d >= 0 ? '+' : ''}${f2(d)} ms (pairs ${on.map((v, i) => f2(v - off[i])).join(' ')}); plants ${plants(sOn)} vs ${plants(sOff)}, draws ${sOn.calls} vs ${sOff.calls}, tris ${sOn.tris} vs ${sOff.tris}`);
      console.log(`    gpu on ${JSON.stringify(sOn.gpu)} off ${JSON.stringify(sOff.gpu)}; cpu on ${sOn.cpu} off ${sOff.cpu}`);
    }
    await share(true);
    await page.close();
  }
  if (parts.includes('veg')) {
    console.log('\nveg: pages A (as the preset) and B (yardPlants:0), A B B A; median of 3 x 240 frames a pose');
    const res = { A: {}, B: {} }, st = { A: {}, B: {} };
    for (const side of Array.from({ length: Number(opt('cycles', 1)) }, () => ['A', 'B', 'B', 'A']).flat()) {
      const page = await open(side === 'B' ? 'yardPlants:0' : '');
      for (const id of want) {
        await at(page, id);
        const m = med([await measure(page), await measure(page), await measure(page)]);
        (res[side][id] ??= []).push(m);
        st[side][id] = await counts(page);
      }
      await page.close();
    }
    for (const id of want) {
      const a = med(res.A[id]), b = med(res.B[id]);
      console.log(`  ${id.padEnd(15)} A ${res.A[id].map(f2).join(' ')} | B ${res.B[id].map(f2).join(' ')}: ${a - b >= 0 ? '+' : ''}${f2(a - b)} ms; draws ${st.A[id].calls} vs ${st.B[id].calls}, tris ${st.A[id].tris} vs ${st.B[id].tris}`);
      console.log(`    gpu A ${JSON.stringify(st.A[id].gpu)} B ${JSON.stringify(st.B[id].gpu)}; cpu A ${st.A[id].cpu} B ${st.B[id].cpu}`);
      console.log(`    veg A ${st.A[id].veg}\n    veg B ${st.B[id].veg}`);
    }
  }
  if (parts.includes('deal')) {
    const page = await browser.newPage();
    await page.goto(`${base}?harness=1&ui=0&q=low&qset=${qsetOf('')}`);
    await waitForApp(page);
    const tiles = opt('tiles', '11_3,11_4,12_9,13_6,7_5,11_7,14_6').split(',');
    const r = await page.evaluate(async (tiles) => {
      const Y = await import('/src/gen/yardPlants.ts');
      const C = await import('/src/data/container.ts');
      const P = await import('/src/data/pack.ts');
      const ground = { drawnAt: () => 0 };
      const ms = { veg: [], props: [] };
      const dealt = { chunks: 0, added: 0, pots: 0 };
      // (a chunk's worth of the city's own records to merge into: 6,000 trees and shrubs in the 16 cells)
      const N = 6000, inst = new Float32Array(N * 4), prm = new Uint8Array(N * 4), cells = new Uint16Array(16).fill(N / 16);
      for (let i = 0; i < N; i++) { inst[i * 4] = ((i * 37) % 500) - 250; inst[i * 4 + 2] = ((i * 91) % 500) - 250; inst[i * 4 + 3] = 1; prm[i * 4 + 1] = 5; }
      for (const t of tiles) {
        const { container } = await C.fetchContainer(`/data/v1/packs/p_${t}.bin`);
        const pk = P.decodePack(container, 0);
        for (const sl of pk.chunks) {
          const j = { url: `/data/v1/packs/g_${t}.bin`, slice: sl, key: sl.ci * 4096 + sl.cj, centre: [0, 0], size: 500, share: 1, level: 3, ed: null, ready: null };
          await Y.yardMerge(null, j, ground);    // (the file fetched and the kit made outside the timing)
          Y.yardForget();
          let t0 = performance.now();
          const v = await Y.yardMerge({ n: N, inst, prm, cells, centre: [0, 0], genMs: 0 }, j, ground);
          ms.veg.push(performance.now() - t0);
          Y.yardForget();
          t0 = performance.now();
          const p = await Y.yardProps(j, ground);
          ms.props.push(performance.now() - t0);
          dealt.chunks++; dealt.added += (v?.n ?? N) - N; dealt.pots += (p?.length ?? 0) / Y.YARD_PACKED;
        }
      }
      return { ms, dealt };
    }, tiles);
    const q = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))];
    console.log(`\ndeal (main thread, the workers' wasm; ${r.dealt.chunks} chunks of ${tiles.length} tiles; ${(r.dealt.added / r.dealt.chunks).toFixed(0)} plants and ${(r.dealt.pots / r.dealt.chunks).toFixed(0)} pots and ridge pieces a chunk on average)`);
    for (const k of ['veg', 'props']) console.log(`  ${k.padEnd(6)} median ${f2(q(r.ms[k], 0.5))} ms, 90th ${f2(q(r.ms[k], 0.9))}, max ${f2(q(r.ms[k], 1))} a chunk (an await of a cached file inside)`);
    await page.close();
  }
} finally {
  await browser.close();
}
