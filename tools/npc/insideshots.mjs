// The vehicles' insides seen from every side (playground/interiors.html): each view of the page shot, and all of them on one sheet.
//   node tools/npc/insideshots.mjs --out=<folder> [--base=http://127.0.0.1:5276] [--car=lp-vw-golf-gti] [--q=high] [--was] [--light] [--only=<part of a name>,...] [--size=1100x760] [--night] [--sun=215,48]
//   --edges: the open front doors' edges instead, all round, close up, from the door's own frame (as it is turned)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => process.argv.includes(`--${k}`);
const out = opt('out', ''), base = opt('base', 'http://127.0.0.1:5276'), only = opt('only', '').split(',').filter(Boolean), [w, h] = opt('size', '1100x760').split('x').map(Number);
if (!out) throw new Error('--out=<folder>');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/^v\d\d-.*\.jpg$/.test(f)) rmSync(`${out}/${f}`);
const browser = await launchGpuBrowser();
// (never longer than this: a page that hangs is said, not waited for)
const over = setTimeout(() => { console.log('TIMED OUT'); void browser.close(); setTimeout(() => process.exit(1), 2000); }, 1000 * Number(opt('limit', '70')));
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /shader|program/i.test(m.text())) console.log('console:', m.text().slice(0, 1500)); });
  await page.goto(`${base}/playground/interiors.html?ui=0&hold=1&dpr=1&q=${opt('q', 'high')}&car=${opt('car', 'lp-vw-golf-gti')}${has('was') ? '&was=1' : ''}${has('light') ? '&light=1' : ''}`);
  await page.waitForFunction(() => window.__in, null, { timeout: 60000 });
  await page.evaluate(() => window.__in.ready);
  const names = (await page.evaluate(() => Object.keys(window.__in.views()))).filter((n) => !only.length || only.some((o) => n.toLowerCase().replace('\u2019', '').includes(o.toLowerCase())));
  if (has('night')) await page.evaluate(() => window.__in.night(true));
  if (opt('sun', '')) await page.evaluate(([a, e]) => window.__in.sun(a, e), opt('sun', '').split(',').map(Number));
  await page.evaluate(async () => { for (let i = 0; i < 12; i++) { window.__in.draw(2); await new Promise((r) => setTimeout(r, 60)); } });
  // (--hide=body | cabin: the other alone)
  if (opt('hide', '')) await page.evaluate((h) => { const c = window.__in.car.group.children; (h === 'body' ? c.slice(0, 2) : c.slice(2)).forEach((o) => { o.visible = false; }); }, opt('hide', ''));
  if (has('edges')) await page.evaluate(() => {
    const { rec } = window.__in.car, P = rec.panels, o = window.__in.car.made.doors[0].at, v = {};
    [[-1, 'Driver'], [1, 'Passenger']].forEach(([s, who], side) => {
      const h = P[side], foot = o.filter((q) => q[1] <= h[8] + 0.03).map((q) => q[0]), a = Math.min(...foot), b = Math.max(...foot), lo = Math.min(...o.map((q) => q[1])), sill = h[8], W = rec.cabin.box[6] + (rec.cabin.box[6] > 0.8 ? 0.12 : 0.17), mid = (a + b) / 2, m = (lo + sill) / 2;
      // (x along, y up, `d` in from the skin: turned with the door)
      const at = (x, y, d) => { const z = s * (W - d), A = h[4], q = [x - h[1], y - h[2], z - h[3]]; return [h[1] + q[0] * Math.cos(A) + q[2] * Math.sin(A), y, h[3] + q[2] * Math.cos(A) - q[0] * Math.sin(A)]; };
      const put = (n, f, t, fov = 40) => { v[`${who} ${n}`] = { from: at(...f), to: at(...t), fov, doors: s < 0 ? [1, 0, 0, 0] : [0, 1, 0, 0] }; };
      put('back edge top', [a - 0.42, sill + 0.12, 0.42], [a + 0.03, sill - 0.04, 0.04]); put('back edge foot', [a - 0.42, lo + 0.3, 0.42], [a + 0.03, lo + 0.12, 0.04]); put('back edge on', [a - 0.8, m + 0.1, 0.06], [a, m + 0.1, 0.06], 48);
      put('foot from below', [mid - 0.1, lo - 0.16, 0.6], [mid, lo + 0.04, 0.03], 60); put('hinge edge', [b - 0.5, m + 0.25, 0.55], [b, m, 0.04], 50); put('sill from above', [mid, sill + 0.4, 0.4], [mid, sill, 0.05], 60);
    });
    window.__in.views = () => v; window.__in.view = (n) => { window.__in.open({ doors: v[n].doors, boot: 0, bonnet: 0 }); window.__in.look(v[n].from, v[n].to, v[n].fov); };
  });
  const list = has('edges') ? await page.evaluate(() => Object.keys(window.__in.views())) : names;
  let k = 0;
  for (const n of list) {
    await page.evaluate(async (v) => { window.__in.view(v); window.__in.draw(4); await new Promise((r) => setTimeout(r, 30)); window.__in.draw(4); }, n);
    await page.screenshot({ path: `${out}/v${String(k++).padStart(2, '0')}-${n.replace(/[^\w]+/g, '-')}.jpg`, type: 'jpeg', quality: 90 });
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__in.info)));
} finally { clearTimeout(over); await browser.close(); }
execFileSync('pipeline/.venv/bin/python', ['-c', `
import sys, glob
from PIL import Image, ImageDraw
fs = sorted(glob.glob(sys.argv[1] + '/v*.jpg')); c = 4 if len(fs) > 6 else 2; W = 2000 // c; H = W * ${h} // ${w}
for k in range(0, len(fs), 12):
    q = fs[k:k + 12]; o = Image.new('RGB', (W * c, H * -(-len(q) // c)))
    for i, f in enumerate(q):
        im = Image.open(f).resize((W, H), Image.LANCZOS); ImageDraw.Draw(im).text((6, 4), f.split('/')[-1][4:-4], fill=(255, 255, 0)); o.paste(im, (i % c * W, i // c * H))
    o.save(f"{sys.argv[1]}/sheet{k // 12}.jpg", quality=88)
`, out]);
