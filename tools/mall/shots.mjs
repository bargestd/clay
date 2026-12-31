// The mall's playground from its views.   node tools/mall/shots.mjs <out folder> [--views="Main door,Court"] [--shops=6/7,15] [--q=high] [--extra=hour=20] [--draws=90: time for doors to open] [--above]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : (console.error('say which folder the pictures go to'), process.exit(1)), b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
  await p.route('**/__world**', (r) => r.abort());
  await p.goto(`${arg('base') ?? 'http://localhost:5411'}/playground/mall.html?ui=0&hold=1&dpr=1&q=${arg('q') ?? 'high'}${arg('extra') ? '&' + arg('extra') : ''}`);
  await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => __mall.ready);
  if (arg('hour')) await p.evaluate((h) => __mall.set({ hour: h }), Number(arg('hour')));
  await p.evaluate(() => { __mall.draw(3); }); await p.waitForTimeout(600);
  const views = arg('views')?.split(',') ?? (arg('shops') || arg('in') || arg('at') ? [] : await p.evaluate(() => __mall.views)), draws = Number(arg('draws') ?? 3), shoot = async (n) => { await p.evaluate((n) => { __mall.draw(n); }, draws); await p.screenshot({ path: `${out}/${n.replace(/[^\w]+/g, '-')}.jpg`, type: 'jpeg', quality: 88 }); };
  for (const v of views) { await p.evaluate((v) => { __mall.view(v); }, v); await shoot(v); }
  for (const s of arg('shops')?.split(',') ?? []) { await p.evaluate((s) => { __mall.shop(__mall.shops.findIndex((x) => x.id === s)); }, s); await shoot(`shop-${s}`); await p.evaluate(() => { const t = __mall.state; const a = t.yaw * Math.PI / 180; __mall.stand(t.x + Math.sin(a) * 4.6, t.y + Math.cos(a) * 4.6, t.yaw); }); await shoot(`in-${s}`); }
  // --in="26:1.4,0,0,-4 ..."  in a shop: metres in from its door, metres across, the way turned, up or down;  --at="name:east,north,heading,pitch ..."
  for (const q of (arg('in') ?? '').split(' ').filter(Boolean)) { const [id, v] = q.split(':'), n = v.split(',').map(Number); await p.evaluate(([id, t, s, turn, pitch]) => { const i = __mall.shops.findIndex((x) => x.id === id), d = __mall.mall.core.door_of(i); __mall.stand(d[0] - d[2] * t - d[3] * s, d[1] - d[3] * t + d[2] * s, (Math.atan2(-d[2], -d[3]) * 180) / Math.PI + turn, pitch ?? -4); }, [id, ...n]); await shoot(`in-${q}`); }
  for (const q of (arg('at') ?? '').split(' ').filter(Boolean)) { const [n, v] = q.split(':'); await p.evaluate((v) => { __mall.stand(...v); }, v.split(',').map(Number)); await shoot(n); }
  if (process.argv.includes('--above')) { await p.evaluate(() => { __mall.above(); }); await shoot('above'); }
  console.log(JSON.stringify(await p.evaluate(() => __mall.info())));
} finally { await b.close(); }
