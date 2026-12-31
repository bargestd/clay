// What a frame costs in the mall as it stands in the city: main thread or picture, and which part. One page; every part is hidden and shown in turns, so what else the
// machine does meanwhile is in both. About a minute a preset; nothing is written.
//   node tools/mall/cityprof.mjs [--q=medium] [--at=in_hall] [--rounds=3] [--frames=60] [--size=1920x1080] [--parts=Group,mall] [--qset=k:v,..]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from './city.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'medium'), rounds = +arg('rounds', 3), frames = +arg('frames', 60), [w, h] = arg('size', '1920x1080').split('x').map(Number);
const A = [5178.9, 1337.8], DATUM = 43.294, b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'in_hall').split(',')) {
    const [e, n, agl, hd, t, z] = PLACES[at], look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : DATUM + z]);
    await look(); await p.evaluate(() => window.__accra.idle(60000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(1500); await look(); await p.waitForTimeout(1200);
    const only = arg('parts', '').split(',').filter(Boolean), names = (await p.evaluate(() => { const g = new Map(), s = window.__accra.mall().h.scene; window.parts = g; for (const c of s.children) { let n = 0; c.traverseVisible((o) => { if (o.isMesh) n++; }); if (n) { const k = c.name ? c.name.split(/[_:0-9]/)[0] : `${c.type} ${s.children.indexOf(c)} (${(() => { let r = ''; c.traverse((o) => { if (!r && (o.name || o.material)) r = o.name || o.material.name || o.material.type; }); return r; })()} ${n})`; if (!g.has(k)) g.set(k, []); g.get(k).push(c); } } return [...g].map(([k, v]) => [k, v.length]); })).filter(([k]) => !only.length || only.some((o) => k.startsWith(o)));
    const run = (hide) => p.evaluate(([k, N]) => new Promise((ok) => { const l = k ? window.parts.get(k).filter((o) => o.visible) : []; for (const o of l) o.layers.disableAll(), o.traverse((c) => { c.wasL = c.layers.mask; c.layers.mask = 0; }); const d = []; let t0 = 0, i = 0; const f = () => { const n = performance.now(); if (i > 6) d.push(n - t0); t0 = n; if (++i < N + 7) requestAnimationFrame(f); else { for (const o of l) o.traverse((c) => { if (c.wasL !== undefined) c.layers.mask = c.wasL; }); for (const o of l) o.layers.enable(0); d.sort((a, b) => a - b); const s = window.__accra.stats(); ok({ p50: d[N >> 1], p99: d[Math.floor(N * 0.98)], cpu: s.cpuMs, calls: s.calls }); } }; requestAnimationFrame(f); }), [hide, frames]);
    const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], all = new Map([['', []], ...names.map(([k]) => [k, []])]); let last;
    for (let r = 0; r < rounds; r++) for (const [k, v] of all) { const s = await run(k); v.push(s.p50); if (!k) last = s; }
    const base = med(all.get('')); console.log(`${q} ${at}: ${base.toFixed(2)} ms a picture, ${last.calls} draws; main thread ${JSON.stringify(last.cpu)}`);
    console.log('  hidden, it takes less by:', [...all].filter(([k]) => k).map(([k, v]) => [k, base - med(v)]).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
  }
} finally { await b.close(); }
