// Look-dev of the road signs (src/render/signs): one of each put up on Black Star Square (a stop, a give way, three speed
// limits, a no entry, a bus stop, a name plate, a two- and a three-row board, an overhead board), photographed close and
// from a driver's distance; then the junctions' own boards and the city's signs from the road (tools/signs/poses.json
// and the boards found on the signalised junctions). Runs against a dev server; nothing is saved.
//   node tools/signs/signshots.mjs [--base=http://127.0.0.1:5193/] [--out=signs] [--q=high] [--only=a,b] [--night]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'signs');
await mkdir(out, { recursive: true });
const X0 = 2985, Y0 = -6880;
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  // a row facing south (the camera stands south of them, looking north)
  const row = await page.evaluate(async ([x0, y0]) => {
    const s = await import('/src/render/signs/signs.ts'), f = await import('/src/render/signs/faces.ts'), a = window.__accra;
    const S = s.SIGN, R = s.row;
    const list = [
      [S.stop, f.designOf('stop')], [S.giveway, f.designOf('giveway')], [S.round, f.speedDesign(50)], [S.round, f.speedDesign(80)], [S.round, f.designOf('noentry')],
      [S.busstop, f.designOf('busstop')], [S.name, -1, ['Independence Avenue']],
      [S.board2, -1, [R('left', 'Osu / Labone'), R('up', 'Tema / Spintex')]],
      [S.board3, -1, [R('left', 'Accra / Adabraka'), R('up', 'Airport / Cantonments'), R('right', 'Madina / Legon')]],
      [S.overhead, -1, [R('upleft', 'Kaneshie'), R('up', 'Kasoa / Dansoman'), R('upright', 'Achimota')]],
    ];
    let x = x0;
    const recs = list.map(([shape, design, text]) => {
      const r = { x, y: y0, z: a.groundAt(x, y0), head: Math.PI, shape, design, text };
      x += shape >= S.board2 ? (shape === S.overhead ? 12 : 6) : 2.2;
      return r;
    });
    a.signs.setGroup('test', recs);
    return recs.map((r) => [r.x, r.shape]);
  }, [X0, Y0]);
  const views = [
    { id: 'small', x: X0 + 7.7, y: Y0 - 9, h: 1.6, hd: 0, p: 7 },
    { id: 'small-close', x: X0 + 2.2, y: Y0 - 3.2, h: 1.9, hd: 0, p: 5 },
    { id: 'name-bus', x: X0 + 12.1, y: Y0 - 4, h: 1.8, hd: 0, p: 8 },
    { id: 'boards', x: X0 + 21, y: Y0 - 14, h: 1.6, hd: 0, p: 6 },
    { id: 'overhead', x: X0 + 32.7, y: Y0 - 22, h: 1.6, hd: 5, p: 10 },
    { id: 'back', x: X0 + 8, y: Y0 + 8, h: 1.6, hd: 180, p: 6 },
  ];
  const only = args.only ? args.only.split(',') : null;
  for (const v of views) {
    if (only && !only.includes(v.id)) continue;
    await page.evaluate(([x, y, h, hd, p]) => window.__accra.look(x, y, h, hd, p), [v.x, v.y, v.h, v.hd, v.p]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(out, `${v.id}${args.night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 90 });
    console.log(v.id, 'drawn', await page.evaluate(() => window.__accra.signs.shown.join('/')));
  }
  void row;
} finally {
  await browser.close();
}
