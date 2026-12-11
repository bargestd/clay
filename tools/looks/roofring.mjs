// The roofs' look check (Quality.roofKit; materials.ts ROOF_GLSL, ROOF_BODY): at each district, straight down from 25,
// 60 and 150 m (the no-repeat rule's heights), obliques from 30 m on four sides, the street looking up at the eaves,
// and the district from 300 m; one page a variant, into docs/screens/looks/roofs/<tag>/ (git-ignored).
//   node tools/looks/roofring.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=ring1] [--sites=nima,jamestown]
//     [--variants='{"on":"","off":"roofKit:0"}'] [--views=down25,obl_n] [--size=1600x900]
//     [--uv=1|2]   (1 each roof face's u as red bands, which must run down the slope; 2 its v as green, along the eave)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const tag = opt('tag', 'ring');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const variants = JSON.parse(opt('variants', '{"on":""}'));
const silent = 'sounds:0,engineVoices:0,sfxVoices:0';

/** a district's middle (local m) and a street there (x, y, heading) to look up at the eaves from */
const SITES = {
  nima: { x: 3020, y: -1600, street: [3020.0, -1573.5, 121] },
  jamestown: { x: 300, y: -8350, street: [300, -8350, 0] },
  chorkor: { x: -2600, y: -7600, street: [-2600, -7600, 90] },
  osu: { x: 4520, y: -6150, street: [4519.6, -6148.7, 64] },
  madina: { x: 5212, y: 8164, street: [5211.6, 8163.9, 60] },
  legon: { x: 7316, y: 2984, street: [7315.6, 2984.2, 0] },
};
/** [id, dx, dy, agl, heading, pitch] round the middle */
const VIEWS = [
  ['down25', 0, 0, 25, 0, -89], ['down60', 0, 0, 60, 0, -89], ['down150', 0, 0, 150, 0, -89],
  ...[['n', 0], ['e', 90], ['s', 180], ['w', 270]].map(([d, h]) => {
    const r = (h * Math.PI) / 180;
    return [`obl_${d}`, -Math.sin(r) * 40, -Math.cos(r) * 40, 30, h, -35];
  }),
  ['far300', -Math.sin(Math.PI / 6) * 520, -Math.cos(Math.PI / 6) * 520, 300, 30, -30],
];
const want = opt('sites', Object.keys(SITES).join(',')).split(',');
const only = opt('views', '').split(',').filter(Boolean);
const outDir = join(ROOT, 'docs/screens/looks/roofs', tag);
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  for (const [vname, qset] of Object.entries(variants)) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('  page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
    await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${[silent, qset].filter(Boolean).join(',')}`);
    await waitForApp(page);
    if (opt('uv', '')) await page.evaluate(async (w) => { const m = await import('/src/render/materials.ts'); m.ROOF_KIT_U.uRoofKit.value.w = w; }, Number(opt('uv', '1')));
    for (const sid of want) {
      const s = SITES[sid];
      const views = [...VIEWS.map(([id, dx, dy, agl, hd, pt]) => [id, s.x + dx, s.y + dy, agl, hd, pt]),
        ['street', s.street[0], s.street[1], 1.7, s.street[2], 6]].filter(([id]) => !only.length || only.includes(id));
      for (const [id, x, y, agl, hd, pt] of views) {
        await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, agl, hd, pt]);
        await page.evaluate(() => window.__accra.idle(90000));
        await page.waitForTimeout(1500);
        const file = join(outDir, `${sid}-${id}-${vname}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
        console.log(file);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
