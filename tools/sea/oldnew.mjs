// node tools/sea/oldnew.mjs <high|ultra> <out folder> [--cases=sea:0,edge:0,...] [--same]: the sea as an older copy of its code draws it (older.mjs) and as today's
// does, the same moment of both; a case is a view, or x/y/up/heading/pitch, then how it is (rain, night), then how many frames of 1/60 s in. --same: today's twice, for what differs by itself
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { older } from './older.mjs';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url).pathname)('playwright');
const [Q = 'high', out] = process.argv.slice(2).filter((a) => !a.startsWith('--')), arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const CASES = arg('cases', 'sea,edge,oblique,sea:rain').split(',').map((c) => c.split(':'));
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, 150000);
try {
  const open = async (old) => {
    const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 300)));
    page.on('console', (m) => { if (m.type() === 'error' || /WGSL|GPUValid/i.test(m.text())) console.log(old ? 'old:' : 'new:', m.text().slice(0, 600)); });
    if (old) await older(page);
    await page.goto(`${arg('base', 'http://localhost:5401')}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1&qset=seaWorker:0`);
    await page.evaluate(() => window.__surf.ready);
    return page;
  };
  const pages = await Promise.all([open(!process.argv.includes('--same')), open(false)]);
  for (const [view, how = '', n = '40'] of CASES) {
    const shots = await Promise.all(pages.map((p) => p.evaluate(async ([view, how, n]) => {
      const S = window.__surf, c = document.getElementById('pg-view');
      if (how === 'rain') S.sky(0.9, 0.8); if (how === 'night') S.night(true);
      S.views.offshore ??= [9040, S.views.sea[1] - 900, 3, 165, -3];
      S.look(...(S.views[view] ?? view.split('/').map(Number)));
      for (let k = 0; k < n; k++) { S.step(1 / 60); if (k % 4 === 3) await new Promise((r) => setTimeout(r, 0)); }
      await S.sea.ocean.programs?.settled; S.step(0); S.step(0);
      const off = document.createElement('canvas'); off.width = c.width; off.height = c.height; const x = off.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
      const url = off.toDataURL('image/png');
      if (how === 'rain') S.sky(0.3, 0); if (how === 'night') S.night(false);
      return url;
    }, [view, how, +n])));
    const r = await pages[1].evaluate(async ([a, b]) => {
      const of = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
      const [p, q] = [await of(a), await of(b)]; let most = 0, n = 0, sum = 0; for (let i = 0; i < p.length; i++) { const d = Math.abs(p[i] - q[i]); most = Math.max(most, d); sum += d; if (d > 4) n++; }
      return `most ${most}, over 4: ${(n / p.length * 100).toFixed(3)} %, mean ${(sum / p.length).toFixed(4)}`;
    }, shots);
    const id = `${Q}-${view.replaceAll('/', '_')}${how ? '-' + how : ''}`; console.log(id.padEnd(30), r);
    if (out) { mkdirSync(out, { recursive: true }); shots.forEach((s, k) => writeFileSync(`${out}/${id}-${k ? 'new' : 'old'}.png`, Buffer.from(s.slice(22), 'base64'))); }
  }
} catch (e) { console.log('failed', e.message.slice(0, 600)); } finally { clearTimeout(stop); await b.close(); }
