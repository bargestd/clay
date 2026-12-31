// Every shader program the game makes at a round of places: does it build? The game does not ask (three's checkShaderErrors is off: the asking waits), so one that fails only leaves its things out of the
// picture. Counts too the loops without a fixed end that are left in the finished text (tools/core/loops.mjs), those of code from outside with them.
//   node tools/core/shaders.mjs [--q=high] [--at=street,sea,mall,hall,air] [--extra=night=1]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high');
const PLACES = { sea: '3330:-3120:2:180:-4', hall: '24880.5:18606.8:3:90:-3' };
const b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.addInitScript(() => { const G = WebGL2RenderingContext.prototype, link = G.linkProgram; window.made = []; G.linkProgram = function (x) { const r = link.call(this, x); window.made.push([this, x, this.getAttachedShaders(x)]); return r; }; });
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('extra', '') ? `&${arg('extra', '')}` : ''}`); await waitForApp(p);
  for (const at of arg('at', 'street,sea,mall,hall,air').split(',')) { await p.evaluate((c) => window.__accra.look(...c), CITY[PLACES[at] ?? at]); await p.evaluate(() => window.__accra.idle(9000)).catch(() => {}); await p.waitForTimeout(1500); }
  const r = await p.evaluate(() => { const bad = [], open = new Map(); let n = 0;
    for (const [gl, x, sh] of window.made) { if (!gl.isProgram(x)) continue; n++; if (!gl.getProgramParameter(x, gl.LINK_STATUS)) bad.push([gl.getProgramInfoLog(x), ...sh.map((s) => gl.getShaderInfoLog(s))].join(' ').slice(0, 300));
      for (const s of sh) { const t = (gl.getShaderSource(s) ?? '').replace(/\/\/[^\n]*/g, ''); for (const m of t.matchAll(/\bwhile\s*\([^\n]{0,60}|\bfor\s*\(([^;]*);([^;]*);[^)]*\)/g)) if (m[0].startsWith('while') || !/^\s*\w+\s*(<|<=|>|>=)\s*(-?[\d.]+[uU]?|[A-Z][A-Z0-9_]*)(\s*[-+/*]\s*[\dA-Z_]+)?\s*$/.test(m[2])) open.set(m[0].slice(0, 80), (open.get(m[0].slice(0, 80)) ?? 0) + 1); } }
    return { n, bad, open: [...open] }; });
  console.log(`${q}: ${r.n} programs, ${r.bad.length} do not build`); for (const x of r.bad.slice(0, 8)) console.log('  FAIL', x); for (const [k, n] of r.open) console.log(`  open loop in ${n}: ${k}`); process.exitCode = r.bad.length ? 1 : 0;
} finally { await b.close(); }
