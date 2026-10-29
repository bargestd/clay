// The game's doors and bumpers (src/game/draw.ts panels, Quality.lifePanels): in ?game=1, a street car the game has
// taken near the player (a converted car, with panels) has its driver's door opened as if someone got out and a front
// bumper's half knocked off; what draw.ts writes into its record texture is read back (the slot in the flags float, the
// state in row 0), and the page pictured with the chase camera turned towards it.
//   node tools/models/lowpoly/doorcheck.mjs [--url=http://127.0.0.1:5206/] [--out=docs/screens/citylife/lowpoly/panels-wip]
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../../lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5206/');
const out = opt('out', join(ROOT, 'docs/screens/citylife/lowpoly/panels-wip'));
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${url}?harness=1&q=high&bm=makola&game=1`);
  await waitForApp(page);
  await page.waitForFunction(() => { const g = window.__accra.game; return g && g.snapshot && g.snapshot[3] === 1; }, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(90000));
  // (a taken car with panels: the game takes the street's cars near the player; else the player's own, spawned: the
  // built saloon, whose record is written the same though it has no panels to show)
  const find = () => page.evaluate(() => {
    const d = window.__accra.game.draw, names = window.__accra.life.kit?.veh?.names;
    if (!d || !names) return null;
    const all = [...d.veh].map(([slot, vm]) => ({ slot, model: vm.model, name: names[vm.model] }));
    return all.find((x) => x.name?.startsWith('lp-')) ?? all[0] ?? null;
  });
  await page.waitForTimeout(20000);
  let pick = await find();
  if (!pick?.name?.startsWith('lp-')) {
    await page.evaluate(() => window.__accra.game.press(1024));
    await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
    await page.waitForTimeout(1500);
    pick = await find();
  }
  if (!pick) throw new Error('no vehicle of the game\'s');
  console.log(`taken car: slot ${pick.slot}, ${pick.name}`);
  const read = () => page.evaluate((slot) => {
    const d = window.__accra.game.draw, r = d.rec, t = (256 + slot * 3) * 4, at = (112 + slot * 4) * 4;
    return { flags: r[t + 9], slotInFlags: Math.floor(r[t + 9] / 512), state: Array.from(r.slice(at, at + 16)).map((v) => +v.toFixed(2)) };
  }, pick.slot);
  console.log('before', JSON.stringify(await read()));
  await page.evaluate((slot) => {
    const d = window.__accra.game.draw, vm = d.veh.get(slot), half = window.__accra.life.kit?.veh?.half?.[vm.model] ?? 2;
    const m = vm.body.matrix.elements, x = half - 0.2, y = 0.4, z = 0.5;
    d.door(slot, true);
    d.knock(slot, m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], 10);
  }, pick.slot);
  await page.waitForTimeout(450);
  console.log('0.45 s after', JSON.stringify(await read()));
  await page.screenshot({ path: join(out, `game-door-${pick.name}.jpg`), quality: 85 });
  await page.waitForTimeout(1200);
  console.log('1.65 s after', JSON.stringify(await read()));
} finally {
  await browser.close();
}
