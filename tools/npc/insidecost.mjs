// What a car's inside costs a frame: the new one, the light form other cars have and today's, switched on one page and timed in turns; one preset at a time, nothing else drawing.
//   node tools/npc/insidecost.mjs [--base=http://127.0.0.1:5421] [--q=high] [--cars=a,b] [--n=1] [--views=Driver,Outside] [--vs='name:query;name:query']   (--vs: the new one as it is against pages with these added, in turns: --vs='own reach:&reach=0')
import { launchGpuBrowser } from '../lib.mjs';
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; }, views = opt('views', 'Driver,Outside').split(','), vs = opt('vs', '').split(';').filter(Boolean).map((v) => [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]);
const base = opt('base', 'http://127.0.0.1:5421'), q = opt('q', 'high'), n = opt('n', '1'), cars = opt('cars', 'lp-vw-golf-gti,lp-sprinter-minibus').split(',');
const browser = await launchGpuBrowser(); const over = setTimeout(() => { console.log('TIMED OUT', q); process.exit(1); }, 1000 * Number(opt('limit', '110')));
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], num = (a) => `${med(a).toFixed(2)} (${Math.min(...a).toFixed(2)} to ${Math.max(...a).toFixed(2)})`, low = (a) => Math.min(...a);
const open = async (car, more = '') => { const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('page error:', e.message));
  // (what does not build is not drawn, and reads as cheap: no number from such a page)
  p.on('console', (m) => { if (m.type() === 'error' && /Shader Error|WebGL/.test(m.text())) { console.log('NOT TIMED, a program does not build:', more, m.text().match(/ERROR: .*/)?.[0] ?? m.text().slice(0, 200)); process.exit(1); } });
  await p.goto(`${base}/playground/interiors.html?ui=0&hold=1&dpr=1&q=${q}&car=${car}&n=${n}${more}`); await p.waitForFunction(() => window.__in, null, { timeout: 40000 }); await p.evaluate(() => window.__in.ready); return p; };
const time = (p, view, set) => p.evaluate(async ([view, set]) => { const I = window.__in; if (set) await I.set(set); I.view(Object.keys(I.views()).find((k) => k.startsWith(view))); await I.cost({ rounds: 1, frames: 10 }); const c = await I.cost({ rounds: 3, frames: 16 }); return [c.ms, I.info.calls, I.info.triangles]; }, [view, set]);
try {
  for (const car of cars) {
    if (vs.length) {
      const pages = [['as it is', await open(car)]]; for (const [name, more] of vs) pages.push([name, await open(car, more)]);
      for (const view of views) { const t = pages.map(() => []); for (const [, p] of pages) await time(p, view);
        for (let r = 0; r < 5; r++) for (let k = 0; k < pages.length; k++) t[k].push((await time(pages[k][1], view))[0]);
        console.log(car, q, view, pages.map(([name], k) => `${name} ${num(t[k])}${k ? ` = ${(med(t[k]) - med(t[0])).toFixed(2)}, quickest ${(low(t[k]) - low(t[0])).toFixed(2)}` : ''}`).join('  ')); }
      for (const [, p] of pages) await p.close(); continue;
    }
    const p = await open(car), forms = { was: { was: true }, light: { was: false, light: true }, full: { was: false, light: false } };
    for (const view of views) { const t = {}, seen = {}; for (const k in forms) { t[k] = []; await time(p, view, forms[k]); }
      for (let r = 0; r < 5; r++) for (const k in forms) { const [ms, calls, tris] = await time(p, view, forms[k]); t[k].push(ms); seen[k] = [calls, tris]; }
      console.log(car, q, `n=${n}`, view, Object.keys(forms).map((k) => `${k} ${num(t[k])} [${seen[k]}]`).join('  '), `| new ${(med(t.full) - med(t.was)).toFixed(2)} light ${(med(t.light) - med(t.was)).toFixed(2)} ms`); }
    await p.close();
  }
} finally { clearTimeout(over); await browser.close(); }
