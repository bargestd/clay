// What the high-voltage grid (src/render/grid) costs a frame in the game: shown and not shown, in turns, on one page, uncapped.
//   node tools/gridprof.mjs --q=high [--base=http://localhost:5271/] [--rounds=5] [--frames=120]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const q = args.q ?? 'high', base = args.base ?? 'http://localhost:5271/', rounds = Number(args.rounds ?? 5), frames = Number(args.frames ?? 120);
// (x, y, height over the ground, heading, pitch: at a tower's foot; down the line along the street; over it; the line behind)
const POSES = args.only ? JSON.parse(args.poses) : { foot: [-4384, -419, 2, 34, 22], street: [-4170, -216, 3, 48, 8], air: [-4640, -620, 160, 49, -16], behind: [-4170, -216, 3, 228, 0], ...JSON.parse(args.poses ?? "{}") };
const b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(`${base}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,npcs:0${args.qset ? "," + args.qset : ""}`);
  await waitForApp(p);
  await p.evaluate(async () => { const l = await window.__accra.powerLines(); for (let i = 0; i < 100 && !l.grid; i++) await new Promise((r) => setTimeout(r, 100)); window.__g = l.grid.grid; });
  for (const [name, at] of Object.entries(POSES)) {
    await p.evaluate((a) => window.__accra.look(...a), at);
    await p.evaluate(() => window.__accra.idle(8000)); await p.waitForTimeout(600);
    const r = await p.evaluate(async ([rounds, frames]) => {
      const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], run = (n) => new Promise((res) => { const d = []; let last = performance.now(), k = 0; const f = () => { const t = performance.now(); if (k++ > 6) d.push(t - last); last = t; if (k < n) requestAnimationFrame(f); else res(med(d)); }; requestAnimationFrame(f); });
      const on = [], off = []; let st;
      for (let i = 0; i < rounds; i++) for (const s of i % 2 ? [true, false] : [false, true]) { window.__g.setShown(s); (s ? on : off).push(await run(frames)); if (s) st = { ...window.__g.stats }; }
      window.__g.setShown(true); return { on: med(on), off: med(off), d: med(on.map((v, i) => v - off[i])), spread: Math.max(...off) - Math.min(...off), st };
    }, [rounds, frames]);
    console.log(`${q} ${name}: ${r.off.toFixed(2)} -> ${r.on.toFixed(2)} ms (${r.d >= 0 ? '+' : ''}${r.d.toFixed(2)}; off spread ${r.spread.toFixed(2)}), ${r.st.draws} draws, ${r.st.tris} triangles`);
  }
} finally { await b.close(); }
