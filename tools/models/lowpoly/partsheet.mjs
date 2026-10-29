// Every low-poly pick opened in the vehicles editor (src/editor/ui/VehiclesLibrary.tsx, View's Parts: Open all), from
// its front left and its rear right, into one sheet: the doors, windows, bonnets, boots and bumpers as the game moves
// them, for checking the outlines in tools/npc/panels.json. Against a dev server with the editor:
//   node tools/models/lowpoly/partsheet.mjs [--base=http://127.0.0.1:5206/] [--out=docs/screens/citylife/lowpoly/parts]
//   [--cars=lp-a,lp-b] [--only=Doors] (a Show only kind instead of Open all) [--shut] (as they are, nothing opened)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5206/';
const out = args.out ?? join(ROOT, 'docs/screens/citylife/lowpoly/parts');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?q=high#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.waitForTimeout(1500);
  const list = await page.evaluate(async () => (await (await import('/src/editor/vehiclePreview.ts')).vehicleList(`${window.__accra.editor.host.dataRoot}npc/`)).map((x) => ({ slot: x.slot, name: x.name })));
  const want = args.cars ? args.cars.split(',') : list.filter((x) => x.name.startsWith('lp-')).map((x) => x.name);
  const settled = () => page.waitForFunction(() => !document.querySelector('.fmod .fmod-wait') && !!document.querySelector('.veh-drawn'), null, { timeout: 120000, polling: 200 });
  for (const name of want) {
    const car = list.find((x) => x.name === name);
    if (!car) { console.log(`${name}: not in the list`); continue; }
    await page.evaluate(async (s) => (await import('/src/editor/ui/VehiclesLibrary.tsx')).openVehicles(s), car.slot);
    await page.waitForSelector('.fmod canvas');
    await settled();
    if (args.only) await page.getByRole('button', { name: args.only, exact: true }).click();
    else if (!args.shut) await page.getByRole('button', { name: 'Open all' }).click();
    const stage = await page.locator('.fmod-stage').boundingBox();
    for (const k of [0, 1]) {
      // (the far side: an orbit drag of half a turn, as the window turns the car: 0.01 rad a pixel)
      if (k) {
        const cx = stage.x + stage.width / 2, cy = stage.y + stage.height / 2;
        await page.mouse.move(cx - 157, cy); await page.mouse.down({ button: 'right' });
        await page.mouse.move(cx + 157, cy, { steps: 12 }); await page.mouse.up({ button: 'right' });
      }
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(out, `${name}-${k}.jpg`), type: 'jpeg', quality: 86, clip: { x: stage.x + 330, y: stage.y + 60, width: stage.width - 660, height: stage.height - 150 } });
    }
    console.log(`${name}: ${await page.evaluate(() => document.querySelector('.veh-drawn')?.textContent ?? '')}`);
  }
} finally {
  await browser.close();
}
