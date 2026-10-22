// The flags' levels (src/render/flags): does one pop where it gives way to the next? The clock held, a flag of the
// Supreme Court's size photographed from just inside and just outside each switch distance (the camera moved 2% along
// its line of sight), and the change in the flag's pixels between the two measured: a pop is a jump between the pair
// against the change the same 2% makes inside one level. Prints, per switch, the mean change of the pixels the flag
// covers (0..255) for the step across the switch and for a step beside it (tools/flags/flaglod.py reads the shots).
//   node tools/flags/flaglod.mjs [--base=http://127.0.0.1:5193/] [--q=high]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens/flags-lod');
await mkdir(out, { recursive: true });
const X0 = 3000, Y0 = -6850, FLY = 2.9, SWITCH = [8, 22, 55, 110, 220], SCALE = { high: 1, ultra: 1.4 }[args.q ?? 'high'];
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(async ([x0, y0]) => {
    const f = await import('/src/render/flags/flags.ts');
    window.__accra.flags.setGroup('test', [f.standing(x0, y0, window.__accra.groundAt(x0, y0), { height: 11, diameter: 0.16, finish: 0, plinth: true, fly: 2.9, hoist: 1.95, design: 0, seed: 0 })]);
    window.__accra.flags.holdTime = 12.3;
  }, [X0, Y0]);
  // the camera on a line from the flag's middle, out at bearing 300, 5 m up, looking at it
  const fx = X0 + 1.2 * FLY, fy = Y0 + 0.8 * FLY;
  // (from the north-west inland for the near switches; from the sea, south-east, for the far ones, past the trees)
  let b = (300 * Math.PI) / 180;
  const shot = async (d) => {
    const cx = fx + Math.sin(b) * d, cy = fy + Math.cos(b) * d, hd = ((Math.atan2(fx - cx, fy - cy) * 180) / Math.PI + 360) % 360;
    // (5 m up near, 40 m up far, over what stands between; the view narrowed with distance, so the flag keeps its size)
    const up = d > 200 ? 40 : 5;
    await page.evaluate(([x, y, h, d, fx, fy, up, fov]) => {
      const a = window.__accra, gc = Math.max(0, a.groundAt(x, y)), gf = a.groundAt(fx, fy);
      a.look(x, y, up, h, (Math.atan2(gf + 9.5 - (gc + up), d) * 180) / Math.PI);
      a.setFov(fov);
    }, [cx, cy, hd, d, fx, fy, up, Math.max(0.6, Math.min(60, (2 * Math.atan2(6, d) * 180) / Math.PI))]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(400);
    return page.screenshot({ type: 'png' });
  };
  // at 0.99 of each switch's distance, the camera and the clock still: the level the flag is drawn at there (the
  // distances at the preset's scale), then the next (the distances at 0.98 of it), then a step of the same size inside
  // the level (the octaves' fade alone: 0.995)
  for (let k = 0; k < SWITCH.length; k++) {
    const D = SWITCH[k] * SCALE * FLY * 0.99;
    b = (300 * Math.PI) / 180;
    await page.evaluate((s) => window.__accra.flags.setScale(s), SCALE);
    await writeFile(join(out, `switch${k}-in.png`), await shot(D));
    await page.evaluate(() => { window.__accra.flags.group.visible = false; });
    await writeFile(join(out, `switch${k}-none.png`), await shot(D));
    await page.evaluate(() => { window.__accra.flags.group.visible = true; });
    await page.evaluate((s) => window.__accra.flags.setScale(s), SCALE * 0.98);
    await writeFile(join(out, `switch${k}-out.png`), await shot(D));
    await page.evaluate((s) => window.__accra.flags.setScale(s), SCALE * 0.995);
    await writeFile(join(out, `switch${k}-beside.png`), await shot(D));
    console.log(`level ${k} -> ${k + 1} at ${D.toFixed(1)} m: shot`);
  }
} finally {
  await browser.close();
}
