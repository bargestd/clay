// The mall's own sounds where it stands in the city, the browser muted: they start once a key is pressed inside, the hall and the shops are heard there, the lift and a till too,
// and they stop outside.   node tools/mall/cityheard.mjs [--q=medium]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const q = process.argv.find((a) => a.startsWith('--q='))?.slice(4) ?? 'medium', b = await launchGpuBrowser(), A = [5178.9, 1337.8], G = 43.294; let bad = 0; const check = (ok, w) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}`); };
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => check(false, e.message.slice(0, 200)));
  // (a tap before each context's loudspeakers: how loud what goes out is)
  await p.addInitScript(() => { const join = AudioNode.prototype.connect; window.taps = []; AudioNode.prototype.connect = function (to, ...m) { if (to instanceof AudioDestinationNode) { const c = this.context; let t = window.taps.find((x) => x.c === c); if (!t) { const a = c.createAnalyser(); a.fftSize = 32768; join.call(a, to); window.taps.push((t = { c, a })); } return join.call(this, t.a, ...m); } return join.call(this, to, ...m); };
    window.loud = () => window.taps.map((t) => { const f = new Float32Array(t.a.fftSize); t.a.getFloatTimeDomainData(f); let s = 0, k = 0; for (const v of f) { s += v * v; k = Math.max(k, Math.abs(v)); } return { state: t.c.state, db: +(10 * Math.log10(s / f.length + 1e-12)).toFixed(1), peak: +k.toFixed(3) }; }); });
  await p.goto(`http://127.0.0.1:5271/?harness=1&game=1&q=${q}`); await waitForApp(p);
  const put = async (e, n, z) => { await p.evaluate(([x, y, z]) => { window.__accra.game.kit.place({ x, y: z, z: -y, heading: 0 }); }, [A[0] + e, A[1] + n, G + z]); await p.waitForTimeout(1500); };
  await put(20, -5, 0.2); await p.evaluate(() => window.__accra.idle(60000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 60000 }); await put(20, -5, 0.2);
  await p.keyboard.press('KeyW'); await p.waitForTimeout(6000);
  const st = () => p.evaluate(() => { const a = window.__accra.mall().alive, h = a?.heard; return { made: !!h, state: h ? h.ctx?.state ?? null : null, loud: window.loud(), stats: h?.stats ? JSON.stringify(h.stats).slice(0, 300) : null }; });
  const s = await st(); console.log('    ', JSON.stringify(s)); check(s.made, 'they start inside, after a key'); check(s.loud.some((l) => l.state === 'running' && l.db > -70), 'something is heard in the hall'); check(s.loud.every((l) => l.peak < 1), 'nothing clips');
  await put(-60, 160, 1); await p.waitForTimeout(4000); const o = await st(); console.log('    ', JSON.stringify(o)); check(!o.made || o.state !== 'running', 'and they stop outside');
  console.log(bad ? `${bad} FAILED` : 'all ok');
} finally { await b.close(); }
