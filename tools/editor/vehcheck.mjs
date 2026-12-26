// The vehicles' viewer (src/editor/ui/VehiclesLibrary.tsx, src/editor/vehiclePreview.ts), checked on the real GPU
// against a dev server: the Assets panel's Vehicles section opened (nothing of the traffic's models read before), its
// cards and their pictures; a card's window, the car at each level of detail (what each fetched: a converted car's near
// level by a range of its file), night, a taxi, the next car with →; errors. Screenshots into --out (nothing is saved).
//   node tools/editor/vehcheck.mjs --out=<dir> [--base=http://127.0.0.1:5186/] [--q=high] [--car=toyota-corolla-2020]
import { mkdir } from 'node:fs/promises';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const out = args.out ?? join(ROOT, 'docs/screens/looks/vehicles');
const CAR = args.car ?? 'toyota-corolla-2020';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text().slice(0, 300); if (m.type() === 'error') errors.push(t); console.error(`  console ${m.type()}:`, t); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  const asked = [];
  page.on('request', (r) => { if (/\/npc\/vehicles/.test(r.url())) asked.push(`${r.url().replace(/^.*\/npc\//, '')}${r.headers().range ? ` [${r.headers().range}]` : ''}`); });
  page.on('response', (r) => { if (/\/npc\/vehicles0c/.test(r.url())) console.log(`  response ${r.status()} ${r.headers()['content-length'] ?? '?'} bytes`); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.waitForTimeout(1500);
  const shot = async (name, clip) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 88, ...(clip ? { clip } : {}) }); console.log('shot', name); };

  // the Assets panel, the section shut: nothing of the traffic's models asked for by the viewer
  await page.evaluate(async () => (await import('/src/editor/frame/commands.ts')).run('assets'));
  await page.waitForTimeout(1200);
  const n0 = asked.length;
  const title = page.locator('.section-title', { hasText: /^\W*Vehicles$/ });
  await title.first().scrollIntoViewIfNeeded();
  await title.first().click();
  const t0 = Date.now();
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('.veh-card img')]; return i.length > 10 && i.every((x) => x.complete && x.naturalWidth > 0); }, null, { timeout: 60000, polling: 200 });
  console.log(`opened: ${await page.locator('.veh-card').count()} cards, their pictures in ${Date.now() - t0} ms; asked`, JSON.stringify(asked.slice(n0)));
  const dock = await page.evaluate(() => { const el = document.querySelector('.veh-card')?.closest('.dock-group-body') ?? document.querySelector('.veh-card')?.closest('.panel-body'); el?.querySelector('.veh-card')?.scrollIntoView({ block: 'start' }); const r = el?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; });
  if (dock) await shot('1-panel', dock);

  // a card's tab
  const list = await page.evaluate(async () => (await import('/src/editor/vehiclePreview.ts')).vehicleList(`${window.__accra.editor.host.dataRoot}npc/`));
  const v = list.find((x) => x.name === args.car) ?? list.find((x) => x.name === CAR) ?? list[8];
  await page.locator('.veh-card').filter({ hasText: v.title }).first().click();
  await page.waitForSelector('.fmod-stage canvas');
  const settled = async () => {
    await page.waitForFunction(() => !document.querySelector('.fmod-stage .fmod-wait') && !!document.querySelector('.veh-drawn'), null, { timeout: 120000, polling: 200 });
    await page.waitForTimeout(500);
    return page.evaluate(() => document.querySelector('.veh-drawn')?.textContent);
  };
  const level = async (k) => {
    const n = asked.length, t = Date.now();
    await page.locator('.fmod-look .fmod-tools button').nth(k).click();
    const d = await settled();
    console.log(`${v.name} level ${k}: ${d} (${Date.now() - t} ms; asked ${JSON.stringify(asked.slice(n))})`);
  };
  console.log(`window on ${v.title}: ${await settled()}`);
  await shot('2-window');
  await level(0);
  await shot('3-near');
  await level(1);
  await shot('4-middle');
  await level(2);
  await shot('5-far');
  await level(0);
  await page.locator('.fmod-look label', { hasText: 'Night' }).locator('input').check();
  await shot('6-night');
  await page.locator('.fmod-look label', { hasText: 'Night' }).locator('input').uncheck();
  // close in on the front
  const stage = await page.locator('.fmod-stage').boundingBox();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 3);
  await page.mouse.down(); await page.mouse.move(stage.x + stage.width / 2 + 160, stage.y + stage.height / 3, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -240);
  await shot('7-close');
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 240);
  const taxi = page.locator('.fmod-look label', { hasText: 'Taxi' }).locator('input');
  if (await taxi.isEnabled()) { await taxi.check(); await shot('8-taxi'); await taxi.uncheck(); }
  // the next with → (not while a checkbox has the keys), the built sedan by its card
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowRight');
  console.log(`→: ${await page.locator('.fr-doc.on > span:first-of-type').textContent()}: ${await settled()}`);
  await shot('9-next');
  await page.locator('.veh-lib .veh-card').first().click();
  console.log(`first card: ${await page.locator('.fr-doc.on > span:first-of-type').textContent()}: ${await settled()}`);
  await shot('10-built');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  console.log('closed:', (await page.locator('.veh-win').count()) === 0);
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} errors` : 'no errors');
