// Which models the traffic's taxis are: street life's snapshot read at a pose, a few times, counting each model's
// vehicles and taxis (flags bit 2, wasm/accra-sim veh.rs VF_TAXI).
//   node tools/models/lowpoly/taxicheck.mjs [--url=http://127.0.0.1:5206/] [--pose=2123.3,-6134.7,60,22,-20] [--q=high]
import { launchGpuBrowser, waitForApp } from '../../lib.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${opt('url', 'http://127.0.0.1:5206/')}?harness=1&q=${opt('q', 'high')}`);
  await waitForApp(page);
  await page.evaluate((p) => window.__accra.look(...p), opt('pose', '2123.3,-6134.7,60,22,-20').split(',').map(Number));
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 120000, polling: 250 });
  const tally = {};
  for (let s = 0; s < 6; s++) {
    await page.waitForTimeout(5000);
    const snap = await page.evaluate(() => {
      const L = window.__accra.life, f = L.u.uLife.value.image.data, names = L.kit.veh.names;
      const start = f[10], n = f[11], out = [];
      for (let i = 0; i < n; i++) { const k = (start + i * 3) * 4, v = f[k + 9]; out.push([names[Math.floor(v / 8)] ?? `#${Math.floor(v / 8)}`, (Math.floor(v) % 8 & 2) > 0]); }
      return out;
    });
    for (const [m, taxi] of snap) { const t = (tally[m] ??= [0, 0]); t[0]++; if (taxi) t[1]++; }
  }
  for (const [m, [n, t]] of Object.entries(tally).sort((a, b) => b[1][1] - a[1][1])) console.log(`${m.padEnd(30)} seen ${String(n).padStart(4)}  taxis ${t}`);
} finally { await browser.close(); }
