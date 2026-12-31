// What some of the drawn things cost a frame, seen or not: their draws are swallowed as they are handed to the card, in turns with everything drawn, in one page. The most any cut of them can win.
//   node tools/perf/without.mjs --names='^life_(ped|pedcast|hairs)' [--names2=..] [--q=high] [--at=makola] [--rounds=5] [--frames=90]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  await p.evaluate((c) => window.__accra.look(...c), CITY[arg('at', 'makola')]); await p.evaluate(() => window.__accra.idle(20000)); await p.waitForTimeout(2000);
  const r = await p.evaluate(async ([names, rounds, frames]) => {
    const V = window.__accra, R = V.lighting?.o.renderer ?? V.mall().h.renderer, was = R.renderBufferDirect, f = () => new Promise((r) => requestAnimationFrame(r)); let no = null, n = 0, tris = 0;
    R.renderBufferDirect = function (c, s, g, m, o, gr) { if (no && no.test(o.name)) { n++; return; } return was.call(this, c, s, g, m, o, gr); };
    const sets = [null, ...names.map((x) => new RegExp(x))], ms = sets.map(() => []), cut = sets.map(() => 0);
    for (let r = 0; r < rounds; r++) for (let k = 0; k < sets.length; k++) { const i = r % 2 ? sets.length - 1 - k : k; no = sets[i]; for (let j = 0; j < 15; j++) await f(); n = 0; const t = []; let a = await f(); for (let j = 0; j < frames; j++) { const z = await f(); t.push(z - a); a = z; } cut[i] = n / frames; ms[i].push(t.sort((x, y) => x - y)[t.length >> 1]); }
    return { ms, cut };
  }, [[arg('names', '^life'), arg('names2', '')].filter(Boolean), +arg('rounds', 5), +arg('frames', 90)]);
  const mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1]; ['everything', arg('names', '^life'), arg('names2', '')].filter(Boolean).forEach((n, i) => console.log(`${n}: ${mid(r.ms[i]).toFixed(2)} ms (${r.ms[i].map((x) => x.toFixed(2)).join(' ')})  ${r.cut[i].toFixed(0)} draws left out, ${(mid(r.ms[0]) - mid(r.ms[i])).toFixed(2)} ms less`));
} finally { await b.close(); }
