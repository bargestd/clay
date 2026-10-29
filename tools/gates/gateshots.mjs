// Look-dev of the compound gates (src/render/gates.ts, src/render/kit/gates.ts): a wall drawn across Black Star Square
// and a row of test gates placed in it facing south (as the editor places them: world edits in memory, the walls job
// cutting their openings and building their piers), every style as a double gate, then a gate for people and a wide
// one, some piers with lamps, photographed from in front, at a slant, from behind and from far off (the far level);
// then the city's gates from the street. Runs against a dev server; nothing is saved but the pictures.
//   node tools/gates/gateshots.mjs [--base=http://127.0.0.1:5193/] [--out=<dir>] [--q=high] [--only=a,b] [--night] [--city=<json> --n=4]
import { mkdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/gates');
await mkdir(out, { recursive: true });
const X0 = 2985, Y0 = -6880, GAP = 5;
/** the row: style, width, paint, piers' colour, flags (1 piers, 2 lamps) */
const ROW = [[0, 3.0, 0x0e0e10, 0xe6dccb, 1], [1, 3.0, 0x3e1212, 0xd9c7a4, 3], [2, 3.0, 0x0e0e10, 0xeae6dc, 1], [3, 3.0, 0x3e1212, 0xcfc3ad, 1],
  [4, 3.0, 0x1a284a, 0xe6dccb, 1], [5, 3.0, 0xb4b6b8, 0xd8d2c4, 1], [6, 3.0, 0x1e3424, 0xeae6dc, 3], [7, 4.2, 0x6e7276, 0xd9c7a4, 1],
  [0, 1.3, 0x0e0e10, 0xe6dccb, 1], [5, 1.3, 0x0e0e10, 0xe6dccb, 1], [1, 4.4, 0x0e0e10, 0xe6dccb, 1]];
const gx = (k) => X0 + k * GAP;
/** a camera at (x, y) looking at (tx, ty, tz) */
const aim = (id, x, y, h, tx, ty, tz, fov) => ({ id, x, y, h, hd: (Math.atan2(tx - x, ty - y) * 180) / Math.PI, tx, ty, tz, fov });
const views = [
  aim('row', gx(-2), Y0 - 14, 2.2, gx(5), Y0, 1.2),
  ...ROW.slice(0, 8).map((_, k) => aim(`s${k}`, gx(k) + 1.2, Y0 - 5.2, 1.6, gx(k), Y0, 1.1)),
  aim('narrow', gx(8.5) + 0.6, Y0 - 5.5, 1.6, gx(8.5), Y0, 1.1),
  aim('wide', gx(10.3) + 1.5, Y0 - 6.5, 1.6, gx(10.3), Y0, 1.1),
  aim('slant', gx(1) + 5, Y0 - 3.2, 1.6, gx(1), Y0, 1.1),
  aim('behind', gx(4) - 1.5, Y0 + 5.5, 1.6, gx(4), Y0, 1.1),
  aim('far', gx(4) + 100, Y0 - 140, 1.7, gx(4), Y0, 1.1, 5),
];
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  // the wall and the gates, in the editor's world edits (in memory: nothing is saved), the block's walls made again
  await page.evaluate(async ([row, x0, y0, gap]) => {
    const h = window.__accra.editor.host, f = h.frame;
    const key = `${Math.floor((x0 + 20 - f.detail[0]) / f.chunk)},${Math.floor((y0 - f.detail[1]) / f.chunk)}`;
    const b = (h.worldEdits.data.blocks[key] ??= {});
    b.walls = { added: [{ id: 'lookdev', pts: [[x0 - 6, y0], [x0 + 11 * gap + 4, y0]], h: 2.2, mat: 1, colour: '#d8c9a8' }] };
    b.gates = { added: row.map(([st, w, c, , fl], k) => ({ id: `lookdev${k}`, x: x0 + (k === 10 ? 10.3 : k) * gap, y: y0, hd: 180, w, h: 2.1, style: st,
      colour: '#' + c.toString(16).padStart(6, '0'), ...(fl & 2 ? { lamps: true } : {}) })) };
    const { regenBlock } = await import('/src/editor/regen.ts');
    regenBlock(key, ['walls']);
    return key;
  }, [ROW, X0, Y0, GAP]);
  await page.waitForTimeout(1500);
  // (the pictures without the game's readouts; the editor's status bar stays: the view is laid out round it)
  await page.addStyleTag({ content: '#top, #labels { display: none !important; }' });
  const only = args.only ? args.only.split(',') : null;
  const shoot = async (v) => {
    await page.evaluate(([fov]) => window.__accra.setFov(fov), [v.fov ?? null]);
    const dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    const p = (Math.atan2(v.tz - v.h, dist) * 180) / Math.PI;
    await page.evaluate(([x, y, h, hd, p]) => window.__accra.look(x, y, h, hd, p), [v.x, v.y, v.h, v.hd, p]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1800);
    await page.screenshot({ path: join(out, `${v.id}${args.night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 90 });
    console.log(v.id, 'near/far', await page.evaluate(() => window.__accra.gates.shown.join('/')), 'draws', await page.evaluate(() => window.__accra.gates.draws));
  };
  for (const v of views) if (!only || only.includes(v.id)) await shoot(v);
  // the city's: a few from the street in front of them (a list of x, y, facing in degrees: --city=<json>)
  if (args.city) {
    const list = JSON.parse(await readFile(args.city, 'utf8')).slice(0, Number(args.n ?? 4));
    for (const [k, [x, y, hdeg]] of list.entries()) {
      const h = (hdeg * Math.PI) / 180, fx = Math.sin(h), fy = Math.cos(h);
      await shoot(aim(`city${k}`, x + fx * 6 - fy * 3, y + fy * 6 + fx * 3, 1.6, x, y, 1.1));
    }
  }
} finally {
  await browser.close();
}
