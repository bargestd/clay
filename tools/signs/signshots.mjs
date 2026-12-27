// Look-dev of the road signs (src/render/signs): one of each put up on Black Star Square (a stop, a give way, three speed
// limits, a no entry, a bus stop, a name plate, a two- and a three-row board, an overhead board), photographed close and
// from a driver's distance; then the junctions' own boards and the city's signs from the road (tools/signs/poses.json
// and the boards found on the signalised junctions). Runs against a dev server; nothing is saved.
//   node tools/signs/signshots.mjs [--base=http://127.0.0.1:5193/] [--out=signs] [--q=high] [--only=a,b] [--qset=retro:0] [--night [--lamps]] [--both: by day, then by night with the lamps, in one load]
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
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.qset ? '&qset=' + args.qset : ''}${args.night && !args.both ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  // a row facing south (the camera stands south of them, looking north)
  const row = await page.evaluate(async ([x0, y0]) => {
    const s = await import('/src/render/signs/signs.ts'), f = await import('/src/render/signs/faces.ts'), a = window.__accra;
    const S = s.SIGN, R = s.row;
    const list = [
      [S.stop, f.designOf('stop')], [S.giveway, f.designOf('giveway')], [S.round, f.speedDesign(50)], [S.round, f.speedDesign(80)], [S.round, f.designOf('noentry')],
      [S.busstop, f.designOf('busstop')], [S.name, -1, ['Independence Avenue']],
      ...['ramp', 'noparking', 'nostopping', 'keepright', 'roundabout', 'crossroads', 'bendleft', 'bendright', 'crossing', 'speed30', 'speed100'].map((k) => [f.shapeOfDesign(f.designOf(k)), f.designOf(k)]),
      [S.board2, -1, [R('left', 'Osu / Labone'), R('up', 'Tema / Spintex')]],
      [S.board3, -1, [R('left', 'Accra / Adabraka'), R('up', 'Airport / Cantonments'), R('right', 'Madina / Legon')]],
      [S.overhead, -1, [R('upleft', 'Kaneshie'), R('up', 'Kasoa / Dansoman'), R('upright', 'Achimota')]],
    ];
    // the plates in one row, the later ones in a second behind the camera's first stand; then the boards; then six stop signs from new to worn out
    let x = x0; const at = (k) => (k < 7 ? [x0 + k * 2.2, y0] : k < 18 ? [x0 + (k - 7) * 1.6, y0 + 24] : [x0 + 18.4 + [0, 5, 10][k - 18], y0]);
    const recs = list.map(([shape, design, text], k) => {
      const [px, py] = at(k); x = px;
      return { x: px, y: py, z: a.groundAt(px, py), head: Math.PI, shape, design, text, green: shape === S.board3, route: shape === S.board3 ? 'N4' : shape === S.overhead ? 'N1' : undefined };
    });
    for (let k = 0; k < 6; k++) for (const [j, [sh, d, t]] of [[S.stop, f.designOf('stop')], [S.round, f.speedDesign(50)], [S.board2, -1, [R('left', 'Osu'), R('up', 'Tema')]]].entries()) {
      const px = x0 + k * (j === 2 ? 3 : 1.6), py = y0 + 48 + j * 12; recs.push({ x: px, y: py, z: a.groundAt(px, py), head: Math.PI, shape: sh, design: d, text: t, age: k / 5 });
    }
    a.signs.setGroup('test', recs);
    return recs.map((r) => [r.x, r.shape]);
  }, [X0, Y0]);
  const views = [
    { id: 'small', x: X0 + 6.6, y: Y0 - 9, h: 1.6, hd: 0, p: 7 },
    { id: 'stop-close', x: X0 + 1.1, y: Y0 - 2.6, h: 1.9, hd: 0, p: 6 },
    { id: 'stop-near', x: X0, y: Y0 - 1, h: 2.05, hd: 0, p: 3 },
    { id: 'speed-close', x: X0 + 5.5, y: Y0 - 2.6, h: 1.9, hd: 0, p: 6 },
    { id: 'name-bus', x: X0 + 12.1, y: Y0 - 3, h: 1.9, hd: 0, p: 10 },
    { id: 'more', x: X0 + 8, y: Y0 + 15, h: 1.6, hd: 0, p: 7 },
    { id: 'more-a', x: X0 + 2.4, y: Y0 + 20, h: 1.9, hd: 0, p: 7 },
    { id: 'more-b', x: X0 + 8, y: Y0 + 20, h: 1.9, hd: 0, p: 7 },
    { id: 'more-c', x: X0 + 13.6, y: Y0 + 20, h: 1.9, hd: 0, p: 7 },
    { id: 'ages', x: X0 + 4, y: Y0 + 42, h: 1.8, hd: 0, p: 5 },
    { id: 'ages-round', x: X0 + 4, y: Y0 + 54, h: 1.8, hd: 0, p: 5 },
    { id: 'ages-board', x: X0 + 7.5, y: Y0 + 60, h: 1.8, hd: 0, p: 6 },
    { id: 'boards', x: X0 + 21, y: Y0 - 9, h: 1.6, hd: 0, p: 8 },
    { id: 'board-close', x: X0 + 18.4, y: Y0 - 3.4, h: 1.7, hd: 0, p: 22 },
    { id: 'overhead', x: X0 + 25, y: Y0 - 16, h: 1.6, hd: 0, p: 16 },
    { id: 'back', x: X0 + 8, y: Y0 + 6, h: 1.6, hd: 180, p: 6 },
    { id: 'back-board', x: X0 + 21, y: Y0 + 5, h: 1.6, hd: 180, p: 14 },
    { id: 'back-close', x: X0 + 0.6, y: Y0 + 1.6, h: 1.9, hd: 200, p: 6 },
    { id: 'below', x: X0 + 18.4, y: Y0 + 1.2, h: 1.2, hd: 180, p: 50 },
    { id: 'foot', x: X0 + 18.2, y: Y0 - 2.2, h: 0.9, hd: 0, p: -14 },
    { id: 'far', x: X0 + 14, y: Y0 - 60, h: 1.6, hd: 0, p: 2 },
    { id: 'side', x: X0 - 5, y: Y0 - 5, h: 1.6, hd: 60, p: 6 },
    { id: 'down', x: X0 + 12, y: Y0 - 14, h: 14, hd: 0, p: -40 },
    { id: 'side-r', x: X0 + 27, y: Y0 - 5, h: 1.6, hd: 300, p: 8 },
    { id: 'back-far', x: X0 + 12, y: Y0 + 16, h: 1.6, hd: 180, p: 4 },
    { id: 'air', x: X0 + 12, y: Y0 - 45, h: 40, hd: 0, p: -35 },
    { id: 'mast', x: X0 + 30, y: Y0 - 4, h: 1.6, hd: 320, p: 28 },
  ];
  const only = args.only ? args.only.split(',') : null;
  for (const lit of args.both ? [false, true] : [!!args.lamps]) {
  if (args.both) await page.evaluate((n) => window.__accra.setNight(n), lit);
  for (const v of views) {
    if (only && !only.includes(v.id)) continue;
    await page.evaluate(([x, y, h, hd, p, on]) => {
      const a = window.__accra; a.look(x, y, h, hd, p);
      // (--lamps: a car's two head lamps under the eye, 0.65 m either side of it and 0.95 m up)
      if (!on) return;
      const t = Math.PI / 180, dx = Math.sin(hd * t), dy = Math.cos(hd * t), g = a.groundAt(x, y), rec = [];
      for (const s of [-0.65, 0.65]) rec.push(x + dy * s + dx * 0.9, g + 0.75, -(y - dx * s + dy * 0.9), 30, dx, 0, -dy, Math.tan(1 * t), 21500, 20000, 16500, 1 / Math.tan(24 * t), 0.08, 1 / Math.tan(12 * t), 2, 0, 0, 0, 0, 0);
      a.lightsDebug({ lamps: rec });
    }, [v.x, v.y, v.h, v.hd, v.p, lit]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(out, `${v.id}${lit ? '-lamps' : args.night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 90 });
    console.log(v.id, 'drawn', await page.evaluate(() => window.__accra.signs.shown.join('/')));
  }
  }
  void row;
} finally {
  await browser.close();
}
