// What leaving out the unseen is worth in the mall, in the city: each of it switched off and on in turns in one page, so what else the machine does is in both. Under a minute a place or two.
//   node tools/mall/cuts.mjs [--q=high] [--at=in_main,in_hall,in_court,front] [--rounds=4] [--frames=70] [--size=1920x1080] [--each]     --each: one at a time as well as all of it
//     --pictures  instead: 'before' has the shops as plain forms to 35 m, not as pictures from Quality.mallPanes on
//     --shut      instead: 'before' has nothing of the city through the ways out, the most that drawing less there could save
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from './city.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), each = process.argv.includes('--each');
const A = [5178.9, 1337.8], DATUM = 43.294, b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'in_main,in_hall').split(',')) {
    const [e, n, agl, hd, t, z] = PLACES[at], look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : DATUM + z]);
    await look(); await p.evaluate(() => window.__accra.idle(30000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(800); await look(); await p.waitForTimeout(800);
    const r = await p.evaluate(async ({ rounds, frames, each, pics, shut }) => {
      const { mainCull: m } = await import('/src/render/mainCull.ts'), { stillMatrices } = await import('/src/render/stillMatrices.ts'), M = window.__accra.mall(), S = M.h.scene, fit = M.mall.fitout;
      const pin = (k, off) => { if (off) Object.defineProperty(m, k, { configurable: true, get: () => null, set: () => {} }); else { delete m[k]; m[k] = null; } };
      const sw = { places: (on) => stillMatrices(on ? S : null), 'sky and city': (on) => { pin('air', !on); pin('past', !on); }, 'sun shadows': (on) => pin('sunlit', !on), shops: (on) => fit?.askWalls(on) };
      if (pics) { for (const k of Object.keys(sw)) delete sw[k]; const far = fit.far_[0]; sw['shops as they are'] = (on) => { fit.far_[0] = on ? far : 35; fit.at.x = Infinity; }; }
      if (shut) { for (const k of Object.keys(sw)) delete sw[k]; sw['the city through the ways out'] = (on) => { if (on) { delete m.sealed; m.sealed = false; } else Object.defineProperty(m, 'sealed', { configurable: true, get: () => true, set: () => {} }); }; }
      const names = Object.keys(sw), sets = { now: names, before: [] }; if (each) for (const k of names) sets[`without ${k}`] = names.filter((q) => q !== k);
      const frame = () => new Promise((r) => requestAnimationFrame(r)), got = {}; let last = [];
      for (let i = 0; i < rounds; i++) for (const [name, on] of Object.entries(sets)) {
        for (const k of names) if (on.includes(k) !== last.includes(k) || !i) sw[k](on.includes(k)); last = on; for (let j = 0; j < 20; j++) await frame();
        let t = performance.now(); const l = (got[name] ??= { t: [], calls: 0, tris: 0, cpu: [] }); for (let j = 0; j < frames; j++) { await frame(); const u = performance.now(); l.t.push(u - t); t = u; } const s = window.__accra.stats(); l.cpu.push(s.cpuMs?.frame ?? 0); l.calls = M.h.renderer.info.render.calls; l.tris = M.h.renderer.info.render.triangles;
      }
      for (const k of names) sw[k](true);
      return Object.entries(got).map(([k, v]) => { v.t.sort((a, b) => a - b); const at = (f) => v.t[Math.floor(v.t.length * f)]; return [k, at(0.5), at(0.99), v.cpu.sort((a, b) => a - b)[v.cpu.length >> 1], v.calls, v.tris]; });
    }, { rounds: +arg('rounds', 4), frames: +arg('frames', 70), each, pics: process.argv.includes('--pictures'), shut: process.argv.includes('--shut') });
    console.log(`${q} ${at}`); for (const [k, m, x, c, d, tr] of r) console.log(`  ${k.padEnd(22)} ${m.toFixed(2)} ms, 1 in 100 over ${x.toFixed(1)}; main thread ${c.toFixed(2)}; ${d} draws, ${(tr / 1e6).toFixed(2)}M triangles`);
  }
} finally { await b.close(); }
