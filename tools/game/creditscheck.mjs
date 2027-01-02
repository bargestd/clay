// The game's credits as a player reaches them: Esc, Credits, every line of public/credits.html in the panel, its links beside the game, the keys scroll it, Esc goes back; and none on the full-screen map, which would be noise.
//   node tools/game/creditscheck.mjs [--q=low] [--out=dir] [--base=http://127.0.0.1:5271/]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = opt('out', ''); if (out) mkdirSync(out, { recursive: true });
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const browser = await launchGpuBrowser(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.setDefaultTimeout(20000);
page.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 200)}`)); await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
try {
  await page.goto(`${opt('base', 'http://127.0.0.1:5271/')}?harness=1&game=1&hud=1&bm=makola&q=${opt('q', 'low')}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(page);
  await page.waitForFunction(() => window.__accra?.game?.running && window.__accra.minimap?.big, null, { timeout: 90000 }); await page.evaluate(() => window.__accra.game.setView('game'));
  await page.evaluate(() => { const k = window.__accra.game.kit; if (!k.holding) k.escape(); }); await page.locator('.gs-root[data-screen="pause"]').getByText('Credits').click();
  const pane = page.locator('.gs-root[data-screen="credits"]'); await pane.locator('.gs-page li').first().waitFor(); await page.waitForTimeout(500); if (out) await page.screenshot({ path: `${out}/credits.jpg`, type: 'jpeg', quality: 88 });
  const r = await page.evaluate(async () => { const d = new DOMParser().parseFromString(await (await fetch('/credits.html')).text(), 'text/html'), t = (e) => e.textContent.replace(/\s+/g, ' ').trim(), want = [...d.querySelectorAll('main li, main p, main h2')].map(t), b = document.querySelector('.gs-root[data-screen="credits"] .gs-page'), got = new Set([...b.querySelectorAll('li, p, h2')].map(t));
    return { want: want.length, missing: want.filter((w) => !got.has(w)), links: [...b.querySelectorAll('a')].every((a) => a.target === '_blank' && a.rel === 'noreferrer'), osm: t(b).includes('© OpenStreetMap contributors'), fits: b.scrollHeight > b.clientHeight && b.getBoundingClientRect().bottom < innerHeight && b.scrollWidth <= b.clientWidth + 1 }; });
  check(!r.missing.length && r.want > 150 && r.osm, `all ${r.want} lines of the credits are in the panel${r.missing.length ? `; not: ${r.missing.slice(0, 3)}` : ''}`); check(r.links, 'its links open beside the game'); check(r.fits, 'it is on the screen, and scrolls');
  const top = () => page.evaluate(() => document.querySelector('.gs-root[data-screen="credits"] .gs-page').scrollTop); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); check(await top() > 100, 'the arrow keys scroll it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); check(await page.locator('.gs-root[data-screen="pause"]').isVisible() && !(await pane.isVisible().catch(() => false)), 'Esc goes back to the pause menu'); if (out) await page.screenshot({ path: `${out}/pause.jpg`, type: 'jpeg', quality: 88 });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.evaluate(() => window.__accra.minimap.big.show()); await page.waitForTimeout(1500); if (out) await page.screenshot({ path: `${out}/map.jpg`, type: 'jpeg', quality: 88 });
  check(await page.evaluate(() => { const m = document.getElementById('bigmap'); return !m.hidden && !m.querySelector('a') && !/©|OpenStreetMap/.test(m.textContent); }), 'the full-screen map opens with no credit over it');
} finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
