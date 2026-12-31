// Going straight to a shop in the mall's playground: every shop landed in (inside it, clear of what stands there, on its floor), the list by typing, G, the
// arrows, Enter, [ and ], ?shop= and a reload. Half a minute.   node tools/mall/jump.mjs [--shots=<folder>: a picture from each landing]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), b = await launchGpuBrowser(); let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); }, base = `${arg('base') ?? 'http://localhost:5411'}/playground/mall.html?q=low&dpr=1`;
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => check(false, `page error ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') check(false, m.text().slice(0, 300)); });
  await p.route('**/__world**', (r) => r.abort());
  const open = async (more) => { await p.goto(base + more); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); };
  await open('&hold=1');
  const land = await p.evaluate(() => __mall.shops.map((s, i) => { __mall.enter(i); const t = __mall.state, c = __mall.mall.core, d = c.door_of(i), r = c.step(t.x, t.y, t.z, 0, 0, 0.3); let free = 0; const a = t.yaw * Math.PI / 180; const w = c.step(t.x, t.y, t.z, Math.sin(a) * 1.2, Math.cos(a) * 1.2, 0.3); free = Math.hypot(w[0] - t.x, w[1] - t.y); return { id: s.id, name: s.name, in: c.shop_at(t.x, t.y, t.z) === i, clear: Math.hypot(r[0] - t.x, r[1] - t.y) < 1e-3, up: Math.abs(r[2] - t.z) < 0.02, free, far: Math.hypot(t.x - d[0], t.y - d[1]) }; }));
  const bad = land.filter((l) => !l.in || !l.clear || !l.up); check(!bad.length, `${land.length - bad.length} of ${land.length} shops landed in${bad.length ? ': ' + JSON.stringify(bad) : ''}`);
  console.log('     a step ahead is short in', land.filter((l) => l.free < 0.6).map((l) => `${l.name} ${l.free.toFixed(2)}`).join(', ') || 'none'); console.log('     furthest from its door:', [...land].sort((a, b) => b.far - a.far).slice(0, 4).map((l) => `${l.name} ${l.far.toFixed(1)} m`).join(', '));
  const where = () => p.evaluate(() => { const t = __mall.state; return __mall.mall.core.shop_at(t.x, t.y, t.z); }), id = (i) => land[i]?.id;
  await p.focus('#pg-view'); await p.keyboard.press('g'); check(await p.evaluate(() => document.activeElement?.id === 'mall-find'), 'G opens the list');
  await p.keyboard.type('bank'); check((await p.locator('.mall-list button').first().innerText()).startsWith('Last National Bank'), 'typing finds the bank'); await p.keyboard.press('Enter'); check(id(await where()) === '66/67', 'Enter goes into it');
  await p.keyboard.press('BracketRight'); check(id(await where()) === '68A', '] goes on to the next'); await p.keyboard.press('BracketLeft'); check(id(await where()) === '66/67', '[ goes back');
  await p.keyboard.press('g'); await p.keyboard.type('cafe'); await p.keyboard.press('Enter'); check(id(await where()) === '32', 'an accent need not be typed');
  await p.locator('.mall-list button', { hasText: 'TrolleyMax' }).count().then((n) => check(n === 0, 'the list stays narrowed')); await p.fill('#mall-find', ''); await p.locator('.mall-list button', { hasText: 'TrolleyMax' }).click(); check(id(await where()) === '46', 'a click goes in');
  if (arg('shots')) await p.screenshot({ path: `${arg('shots')}/panel.jpg`, type: 'jpeg', quality: 88 });
  await p.reload(); await p.waitForFunction(() => window.__mall); check(id(await where()) === '46', 'a reload keeps one there'); await open('&hold=1&shop=wax'); check(id(await where()) === '49', '?shop= opens inside');
  if (arg('shots')) { await open('&hold=1&ui=0'); await p.evaluate(() => { __mall.draw(3); }); await p.setViewportSize({ width: 800, height: 450 }); await p.waitForTimeout(500); for (let i = 0; i < land.length; i++) { await p.evaluate((i) => { __mall.enter(i); __mall.draw(2); }, i); await p.screenshot({ path: `${arg('shots')}/${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 }); } }
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
