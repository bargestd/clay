// the hair workers' kept grows over a crowd's run: requests answered by a copy, grown, the time they took, and (with
// ?hairkeepcheck=1) the copies grown again and compared
// node hairwatch.mjs [--q=<query>] [--secs=60] [--people=60] [--port=4312] [--sim=<s>] [--cap=<s>]
// --sim: run until the crowd has lived that many seconds of its own time (each frame's step as the playground takes it,
// at most 0.1 s: a page slowed by the machine's load walks its crowd slower, and fewer switches come in a wall second),
// but no more than --cap wall seconds; the counts are printed with the crowd's seconds
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const q = opt('q', 'hairkeep=256&hairkeepcheck=1'), secs = Number(opt('secs', '60')), people = Number(opt('people', '60')), port = Number(opt('port', '4312')), sim = Number(opt('sim', '0')), cap = Number(opt('cap', '1200'));
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0&${q}`, { timeout: 900000 });
  for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people).catch(() => false); if (ok) break; await page.waitForTimeout(500); }
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const read = () => page.evaluate(() => {
    const w = new Map();
    for (const p of window.__street.people) { const k = p.h.figure.hair?.status?.keep; if (!k) continue; const o = w.get(k.worker); if (!o || o.hits + o.misses < k.hits + k.misses) w.set(k.worker, k); }
    return [...w.values()];
  });
  // (the crowd's own time: each frame's step as the playground takes it, min(0.1, the interval))
  await page.evaluate(() => { let last = performance.now(); window.__simT = 0; const f = (now) => { window.__simT += Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  for (let t = 0; sim > 0 ? t < cap : t < secs; t += 15) {
    await page.waitForTimeout(15000);
    const ws = await read(), sum = (f) => ws.reduce((a, k) => a + k[f], 0), st = await page.evaluate(() => window.__simT);
    console.log(`${t + 15} s (the crowd's ${st.toFixed(1)} s): workers ${ws.length} hits ${sum('hits')} grown ${sum('misses')} ms ${sum('ms').toFixed(0)} kept ${sum('n')} (${(sum('bytes') / 1048576).toFixed(1)} MB) checked ${sum('checked')} bad ${sum('bad')} ${ws.map((k) => k.badWhat).filter(Boolean).join(' ')}`);
    if (sim > 0 && st >= sim) break;
  }
  const ws = await read();
  for (const k of ws) console.log(JSON.stringify(k));
} finally { await browser.close(); await server.close(); }
