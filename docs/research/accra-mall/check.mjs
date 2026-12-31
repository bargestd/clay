// The page at desk and phone width, every control pressed.   node docs/research/accra-mall/check.mjs <out folder>
import { launchGpuBrowser } from '../../../tools/lib.mjs';
const out = process.argv[2], b = await launchGpuBrowser(), page = new URL('page/index.html', import.meta.url).href;
try { await Promise.all([[1280, 900, 'desk'], [390, 800, 'phone']].map(async ([width, height, id]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => console.log(id, 'ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(id, m.text()); });
  await p.goto(page); await p.waitForTimeout(400);
  console.log(id, 'wider than the screen by', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  if (id === 'phone') { await p.screenshot({ path: `${out}/phone.png`, fullPage: true }); return; }
  await p.locator('.yard').screenshot({ path: `${out}/plan.png` }); await p.locator('#names').screenshot({ path: `${out}/names.png` });
  console.log('names cut off:', await p.evaluate(() => [...document.querySelectorAll('.sign')].filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent)));
  for (const n of ['Main door', 'North arm', 'East corridor', 'Hall', 'South arm', 'Court']) { await p.getByRole('button', { name: n, exact: true }).click(); console.log(n, await p.locator('#sees dd').allTextContents()); }
  const was = await p.locator('#sees').textContent(), y = await p.locator('#you').boundingBox(); await p.mouse.move(y.x + 4, y.y + 4); await p.mouse.down(); await p.mouse.move(y.x + 150, y.y - 60, { steps: 5 }); await p.mouse.up(); console.log('drag changes the view:', was !== await p.locator('#sees').textContent());
  for (const f of ['Upstairs', 'Lower row']) { await p.getByRole('button', { name: f }).click(); await p.locator('#plan').screenshot({ path: `${out}/${f.replace(' ', '-')}.png` }); }
  await p.getByRole('button', { name: 'Change Komkom' }).click(); await p.getByText('Take every recommendation').click(); console.log(await p.locator('#out').textContent());
})); } finally { await b.close(); }
