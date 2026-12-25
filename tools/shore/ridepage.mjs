// The craft that are ridden, on the shore's page (playground/shore.html) in a browser without a window, silent: some script of tools/shore/rideshots.ts run there.
//   tools/look/turn.sh run ride node tools/shore/ridepage.mjs [--q=high] [--waves=0.8] [--limit=280] "<js: S is __shore, R is rideshots.ts, log(...) prints>"
// Pictures: docs/screens/look/shore (git-ignored).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, js = args.find((a) => !a.startsWith('--')) ?? '';
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run ride <command...>'); process.exit(75); }
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
const stop = setTimeout(async () => { console.log('out of time'); await browser.close(); process.exit(1); }, +arg('limit', 280) * 1000);
let bad = 0, page;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); });
  page.on('console', (m) => { if (m.text().startsWith('ride:')) console.log(m.text().slice(5)); else if (m.type() === 'error' && ++bad < 10) console.log('page:', m.text().slice(0, 400)); });
  await page.goto(`http://127.0.0.1:5403/playground/shore.html?q=${arg('q', 'high')}&hold=1&ui=0&wash=2&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__shore, null, { timeout: 60000 });
  await page.evaluate(async ([js, waves]) => {
    const S = window.__shore; await S.ready;
    const R = await import('/tools/shore/rideshots.ts'), log = (...a) => console.log('ride:' + a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '));
    S.real.waves(waves); await S.play(1);
    await new Function('S', 'R', 'log', `return (async () => { ${js} })()`)(S, R, log);
  }, [js, +arg('waves', 0.8)]);
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally { clearTimeout(stop); await page?.evaluate(() => location.replace('about:blank')).catch(() => {}); await browser.close(); }
process.exit(bad ? 1 : 0);
