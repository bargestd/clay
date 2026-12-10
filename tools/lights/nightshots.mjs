// Night look of the local lights (the light system session, 9 Dec 2026): the game at night from street poses where
// head lamps, tail lamps, traffic signals, street lamps and people under them show, a frame per pose, saved as JPEGs.
// Runs against a dev server; the page is silent (no sound).
//   node tools/lights/nightshots.mjs [--base=http://127.0.0.1:5176/] [--out=lights/audit] [--q=high] [--day]
//   [--only=jn-a,ring-eye] [--size=1600x1000] [--wait=4000] [--qset=name:value,...] [--pose=id:x,y,agl,heading,pitch]
//   [--lamp] (also: the camera beside the street lamp nearest each pose, looking at it from the pavement)
//   [--ldebug='{"on":false}'] (handed to __accra.lightsDebug before the shots: the local lights' switches) [--tag=x]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5176/';
const out = join(ROOT, 'docs/screens', args.out ?? 'lights/audit');
await mkdir(out, { recursive: true });
const [W, H] = (args.size ?? '1600x1000').split('x').map(Number);

/** id: [x, y, height above ground, heading (degrees from north), pitch (degrees)] in the game's local metres */
const POSES = {
  'jn-a': [2110.4, -6142.3, 1.7, 37.4, 4],          // a signalled junction, 28 m back from the stop line
  'jn-a-air': [2090.9, -6167.8, 35, 37.4, -25],     // the same from 35 m
  'jn-b': [3458.5, -1638.7, 1.7, 302.5, 4],
  'ring-eye': [1089.9, -4328.8, 1.7, 77, -6],       // Ring Road Central, along the road
  'ring-back': [1089.9, -4328.8, 1.7, 257, -6],     // the same, looking the other way (tail lamps)
  'ring-air': [1060, -4335, 25, 77, -30],
};
if (args.pose) for (const p of args.pose.split(';')) { const [id, v] = p.split(':'); POSES[id] = v.split(',').map(Number); }

const qs = `?harness=1&q=${args.q ?? 'high'}${args.day ? '' : '&night=1'}&qset=sounds:0,engineVoices:0,sfxVoices:0${args.qset ? ',' + args.qset : ''}`;
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(base + qs);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  if (args.ldebug) await page.evaluate((v) => window.__accra.lightsDebug?.(v), JSON.parse(args.ldebug));
  const only = args.only ? args.only.split(',') : Object.keys(POSES);
  for (const id of only) {
    const [x, y, agl, hd, pitch] = POSES[id];
    await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [x, y, agl, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    // (street life fills in round the camera after a jump)
    await page.waitForTimeout(Number(args.wait ?? 4000));
    const file = join(out, `${id}${args.day ? '-day' : ''}${args.tag ? '-' + args.tag : ''}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    const st = await page.evaluate(() => { const s = window.__accra.stats?.(); return s ? { lights: s.lights, life: s.life && { veh: s.life.vehicles, ped: s.life.people } } : null; });
    console.log(file.replace(ROOT, ''), JSON.stringify(st));
    if (!args.lamp) continue;
    // the street lamp nearest the pose: the camera 8 m off it across its heading, at eye level, looking at its foot
    const lamp = await page.evaluate(([x, y]) => {
      let best = null, bd = Infinity;
      for (const a of window.__accra.poles.lights.chunks.values()) for (let i = 0; i < a.length; i += 6) {
        const d = (a[i] - x) ** 2 + (a[i + 1] - y) ** 2;
        if (d < bd) { bd = d; best = [a[i], a[i + 1], a[i + 3]]; }
      }
      return best;
    }, [x, y]);
    if (!lamp) { console.log('  no lamp near', id); continue; }
    for (const [tag, side, back] of [['lamp', 1, 8], ['lamp-under', 1, 3.5]]) {
      const hx = Math.sin(lamp[2]), hy = Math.cos(lamp[2]);
      const cx = lamp[0] + hy * back * side, cy = lamp[1] - hx * back * side;
      const hd = ((Math.atan2(lamp[0] - cx, lamp[1] - cy) * 180) / Math.PI + 360) % 360;
      await page.evaluate(([x, y, h]) => window.__accra.look(x, y, 1.7, h, 8), [cx, cy, hd]);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(Number(args.wait ?? 4000));
      const f = join(out, `${id}-${tag}${args.day ? '-day' : ''}${args.tag ? '-' + args.tag : ''}.jpg`);
      await page.screenshot({ path: f, type: 'jpeg', quality: 90 });
      console.log(f.replace(ROOT, ''), `lamp at ${lamp.map((n) => n.toFixed(1))}`);
    }
  }
} finally {
  await browser.close();
}
