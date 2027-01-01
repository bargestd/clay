// Where the main thread's time goes in a frame, by function (Chrome's own sampling profiler), at a place in or by the mall, or any of waste.mjs's. A tiny picture, so waiting for pixels is not in it.
//   node tools/perf/cpuprof.mjs [--q=high] [--at=in_main] [--size=320x180] [--ms=6000] [--qset=k:v,..] [--top=28] [--turn]     --turn: the eye turns 60 degrees a second and walks 3 m a second in a circle, so what is chosen by the view is chosen all the time
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from '../mall/city.mjs';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '320x180').split('x').map(Number), A = [5178.9, 1337.8], b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  const [e, n, agl, hd, t, z] = PLACES[arg('at', 'in_main')] ?? ((c) => [c[0] - A[0], c[1] - A[1], ...c.slice(2)])(CITY[arg('at')]), look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : 43.294 + z]);
  await look(); await p.evaluate(() => window.__accra.idle(60000)); if (/^(in_|front|louvre|west|court|top)/.test(arg('at', 'in_main'))) await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(1200); await look(); await p.waitForTimeout(2000);
  const c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 200 });
  const f0 = await p.evaluate((go) => { window.nf = 0; const V = window.__accra, t0 = performance.now(), f = () => { window.nf++; if (go) { const s = (performance.now() - t0) / 1000, a = s * 60; V.look(go[0] + 3 * Math.sin(s), go[1] + 3 * Math.cos(s), go[2], (go[3] + a) % 360, go[4]); } requestAnimationFrame(f); }; f(); return 0; }, process.argv.includes('--turn') ? [A[0] + e, A[1] + n, agl, hd, t] : null); await c.send('Profiler.start'); await p.waitForTimeout(+arg('ms', 6000)); const { profile } = await c.send('Profiler.stop'), frames = await p.evaluate(() => window.nf) - f0;
  const id = new Map(profile.nodes.map((x) => [x.id, x])), self = new Map(), incl = new Map(), up = new Map(); for (const x of profile.nodes) for (const k of x.children ?? []) up.set(k, x.id);
  const nm = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').slice(-2).join('/').split('?')[0]}:${x.callFrame.lineNumber + 1}`;
  profile.samples.forEach((s, i) => { const dt = (profile.timeDeltas[i] ?? 0) / 1000, x = id.get(s); self.set(nm(x), (self.get(nm(x)) ?? 0) + dt); const seen = new Set(); for (let k = s; k; k = up.get(k)) { const m = nm(id.get(k)); if (!seen.has(m)) { seen.add(m); incl.set(m, (incl.get(m) ?? 0) + dt); } } });
  const show = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +arg('top', 28)).map(([k, v]) => `${(v / frames).toFixed(3).padStart(7)}  ${k}`).join('\n');
  console.log(`${q} ${arg('at', 'in_main')} ${w}x${h}: ${frames} frames, ${(+arg('ms', 6000) / frames).toFixed(2)} ms each\n-- itself (ms a frame)\n${show(self)}\n-- with all it calls\n${show(incl)}`);
} finally { await b.close(); }
