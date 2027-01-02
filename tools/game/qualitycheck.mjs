// The quality picked by itself (src/core/pick.ts; docs/game/kit.md): node tools/game/qualitycheck.mjs [--base=http://localhost:5173]
// The test is short and says the same twice; what it picks goes up with the device and down with the screen; it is made once and kept; the address and
// the player come before it; a device that cannot carry what was picked gets one lower at the next start.
import { launchGpuBrowser } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5173';
let bad = 0;
const ok = (what, yes, note = '') => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${note === '' ? '' : `: ${note}`}`); if (!yes) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok('no error', false, e.message));
  await page.goto(`${base}/playground/quality.html`); await page.waitForFunction(() => window.__quality && document.getElementById('got').textContent);
  const two = await page.evaluate(async () => { const r = []; for (let k = 0; k < 4; k++) { r.push(window.__quality.probe()); await new Promise((f) => setTimeout(f, 300)); } return r; });
  const rates = two.map((r) => r.rate), ms = Math.max(...two.map((r) => r.ms));
  ok('it reads the card', rates[0] > 0 && two[0].card.length > 0, `${rates.map((r) => r.toFixed(1)).join(' ')} million pixels a ms`);
  ok('the same each time, within a third', Math.max(...rates) / Math.min(...rates) < 1.5); ok('in under a quarter of a second', ms < 250, `${ms.toFixed(0)} ms`);
  const sum = await page.evaluate(() => {
    const { choose, ELSEWHERE } = window.__quality, N = ['low', 'medium', 'high', 'ultra'], d = (o) => N.indexOf(choose({ speed: 1, pixels: 1920 * 1080, ratio: 1, fingers: false, cores: 8, ...o }));
    const up = [0.02, 0.1, 0.2, 0.4, 0.8, 1.6, 3, 8].map((speed) => d({ speed }));
    return { up, fingers: d({ speed: 8, fingers: true }), few: d({ speed: 8, cores: 4 }), big: [1, 2, 4, 8].map((k) => d({ speed: 1.5, pixels: 1920 * 1080 * k })), there: ELSEWHERE.map(([n, m]) => `${n}: ${choose(m)}`) };
  });
  ok('faster never gets less', sum.up.every((v, i) => !i || v >= sum.up[i - 1]) && sum.up[0] === 0 && sum.up.at(-1) === 3, sum.up.join(' '));
  ok('a bigger screen never gets more', sum.big.every((v, i) => !i || v <= sum.big[i - 1]), sum.big.join(' ')); ok('a phone and few cores stop at Medium', sum.fingers === 1 && sum.few === 1);
  console.log('     ' + sum.there.join('\n     '));

  // (the module the page has: what is kept, and who comes first)
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('clay.quality') ?? 'null'));
  const pick = (q = '') => page.evaluate(async (q) => { const m = await import('/src/core/pick.ts'), t = performance.now(), v = m.pickQuality(new URLSearchParams(q || 'pick=1')); return { v: v ?? null, ms: performance.now() - t }; }, q);
  await page.evaluate(() => localStorage.clear());
  ok('the address comes first, and nothing is tested', (await pick('q=low')).v === null && await kept() === null);
  ok('a page a program opened is left as it was', (await pick('x=1')).v === null);
  const first = await pick(), k = await kept(); ok('the first start tests and keeps it', k?.by === 'test' && k.q === first.v, `${first.v}, ${first.ms.toFixed(0)} ms`);
  const second = await pick(); ok('the second only reads it', second.v === first.v && second.ms < 3, `${second.ms.toFixed(2)} ms`);
  await page.evaluate(() => localStorage.setItem('clay.quality', JSON.stringify({ ...JSON.parse(localStorage.getItem('clay.quality')), on: '1x1x1', q: 'low' }))); await pick(); ok('another screen is tested anew', (await kept()).on === k.on && (await kept()).q !== 'low');
  const set = await page.evaluate(async () => { const m = await import('/src/core/pick.ts'), s = await import('/src/game/kit/settings.ts'); const went = []; m.qualitySetting('high', (q) => went.push(q)); s.setSetting('picture.quality', 1); return went; });
  ok('the player\'s choice is kept and loads again', set.length === 1 && set[0] === null && (await kept()).by === 'player' && (await kept()).q === 'medium'); ok('and stays, whatever the device', (await pick()).v === 'medium');
  await page.evaluate(async () => (await import('/src/core/pick.ts')).testAgain()); await pick(); ok('until the test is asked for again', (await kept()).by === 'test');

  // (ten seconds at a time, by a clock of its own)
  await page.clock.install(); const late = async (by, s, secs) => { await page.evaluate(async ([by, s]) => { localStorage.setItem('clay.quality', JSON.stringify({ q: 'high', by, on: 'x' })); (await import('/src/core/pick.ts')).watchPick('high', () => s, 1, ((n) => () => window.turn === n)(window.turn = (window.turn ?? 0) + 1)); }, [by, { on: true, budgetMs: 16.7, ratio: 1, gpuMs: 10, cpuMs: 4, ...s }]); await page.clock.runFor(secs * 1000); return (await kept()).q; };
  ok('late at its softest for half a minute: one lower next time', await late('test', { gpuMs: 25 }, 95) === 'medium'); ok('late for a moment: as it was', await late('test', { gpuMs: 25 }, 75) === 'high');
  ok('sharper than its softest, the scale deals with it', await late('test', { gpuMs: 25, ratio: 1.5 }, 120) === 'high'); ok('never what the player chose', await late('player', { gpuMs: 40 }, 120) === 'high');
} catch (e) { ok('the check ran to its end', false, e.message); } finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
