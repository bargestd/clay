// Thatch on a few of the city's houses, looked at in the game (the roof kind of playground/roofs.html where it lives).
// The edits are given to the page alone: its copy of world.json has the test houses' roofs, the file is not touched, and
// every request but a read is refused. Pictures are not for git.
//   node tools/looks/thatchcity.mjs <outdir> '<name>@x,y,agl|zABS,heading,pitch;…' [--q=ultra] [--set=<qset>] [--night] [--age=0.3] [--ages=0,0.5,1 (dealt over the houses in turn)] [--kind=thatch] [--base=http://127.0.0.1:5391] [--fov=55] [--size=1400x900]
//   the houses (Legon's edge, HOUSES below): an L plan at 7285,2962, a gable at 7299,2936, sheds at 7299,2998, hips at 7279,2987 and 7326,2999, a placed one at 7311,2981
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [dir, what = 'air@7300,2900,45,0,-35', ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const age = opt.age === undefined ? undefined : Number(opt.age), kind = opt.kind ?? 'thatch', [width, height] = (opt.size ?? '1400x900').split('x').map(Number);
const ages = opt.ages?.split(',').map(Number);
let dealt = 0;
const aged = () => (ages ? { roofAge: ages[dealt++ % ages.length] } : age === undefined ? {} : { roofAge: age });
const HOUSES = {
  '54,25': { 'w1190705560': {}, 'w1190705576': { roof: 'hip' }, 'w1190705561': { roof: 'gable' }, 'ob@7299.4,2997.8': { roof: 'skillion' }, 'ob@7325.9,2998.9': { roof: 'hip' }, 'w1190493898': { roof: 'gable' }, 'w1190493897': {}, 'w1190705562': { roof: 'gable' } },
};
const PLACED = { '54,25': [{ id: 'pb_thatchtest', category: 'house', x: 7311, y: 2981, w: 8, d: 6, turn: 0.3, floors: 1, typ: 2, roof: 'gable', roofMat: 'thatch' }] };
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  await page.route(/edits\/world\.json/, async (r) => {
    const got = await r.fetch(), w = await got.json();
    for (const [c, hs] of Object.entries(HOUSES)) {
      const b = ((w.blocks ??= {})[c] ??= {});
      b.buildings ??= {};
      for (const [id, e] of Object.entries(hs)) b.buildings[id] = { ...b.buildings[id], ...e, roofKind: kind, ...aged() };
      if (kind === 'thatch') b.placed = [...(b.placed ?? []), ...PLACED[c].map((p) => ({ ...p, ...aged() }))];
    }
    await r.fulfill({ response: got, json: w });
  });
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (m.type() === 'error') { console.error('error:', m.text().slice(0, 900)); bad++; } });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'ultra'}&qset=${set}${opt.url ? `&${opt.url}` : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  for (const s of what.split(';')) {
    const [name, p] = s.split('@'), v = p.split(',').map((n) => (n[0] === 'z' ? n : Number(n)));
    await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, typeof agl === 'string' ? Number(agl.slice(1)) - window.__accra.groundAt(x, y) : agl, hd, pt), v);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(400);
    const url = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(document.getElementById('c').toDataURL('image/jpeg', 0.92))))));
    await (await import('node:fs/promises')).writeFile(join(dir, `${name}${'night' in opt ? '-night' : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, v.join(','));
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
