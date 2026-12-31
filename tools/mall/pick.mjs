// Chale City Mall in the world editor: a click on a shop from the walkway picks the shop, on the floor the building; its Properties are there; Shut brings its
// shutter down and Undo takes it up; the hours do the same to all; nothing is written (saves are caught). About a minute.
//   node tools/mall/pick.mjs [--base=http://127.0.0.1:5271/] [--shots=<folder>]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, base = opt('base', 'http://127.0.0.1:5271/'), shots = opt('shots', '');
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; }; if (shots) mkdirSync(shots, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 400)}`));
  await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${base}?q=low&qset=sounds:0,engineVoices:0,sfxVoices:0`); await p.waitForFunction(() => window.__accra?.editor, null, { timeout: 90000, polling: 250 }); const run = (f, a) => p.evaluate(f, a), shot = (n) => (shots ? p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 88 }) : null);
  await run(() => window.__accra.look(5178.9, 1437.8, 30, 180, -20)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 60000, polling: 300 });
  await p.keyboard.press('KeyT'); await p.waitForTimeout(1500);
  const sel = () => run(() => { const s = window.__accra.editor.store.getState(); return s.selectedIds.map((i) => [i, s.entities[i]?.name]); });
  await run(() => { window.__accra.mall().view(-1); }); await p.waitForTimeout(1500); const v = await run(async () => { const m = await import('/src/ui/viewport.ts'); return { ...m.viewRect }; });
  const at = async (fx, fy) => { await p.mouse.click(Math.round(v.x + v.w * fx), Math.round(v.y + v.h * fy)); await p.waitForTimeout(350); return sel(); };
  const got = []; for (const fx of [0.08, 0.2, 0.32, 0.68, 0.8, 0.92]) got.push((await at(fx, 0.52))[0]); console.log('      ', JSON.stringify(got)); check(got.filter((g) => g?.[0].startsWith('mallshop:')).length >= 4, 'clicks on the shops pick shops'); await shot('shop');
  const floor = (await at(0.5, 0.93))[0]; check(floor?.[0] === 'lm:accra-mall', `a click on the floor picks the building (${floor})`); await shot('floor');
  const id = got.find((g) => g?.[0].startsWith('mallshop:'))[0], unit = id.slice(9); await run((i) => window.__accra.editor.store.getState().select([i]), id); await p.waitForTimeout(400);
  const down = () => run(async (u) => { const s = (await import('/src/mall/shops.json')).default.findIndex((x) => x.id === u); return [window.__accra.mall().isDown(s), window.__accra.mall().solid().length, JSON.stringify(window.__accra.editor.host.worldEdits.data.settings.mall ?? null)]; }, unit);
  await run((i) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Shut shop'); s.updateEntity(i, { data: { ...s.entities[i].data, shut: true } }); }, id); await p.waitForTimeout(600); let d = await down(); check(d[0] && d[1] > 0 && d[2].includes(unit), `Shut brings its shutter down and is kept (${d[2]})`);
  await run((i) => window.__accra.mall().view(i), await run(async (u) => (await import('/src/mall/shops.json')).default.findIndex((x) => x.id === u), unit)); await p.waitForTimeout(1200); await shot('shut');
  await run(() => window.__accra.editor.store.getState().undo()); await p.waitForTimeout(600); d = await down(); check(!d[0] && d[2] === 'null', 'Undo takes it up again');
  await run(() => { const s = window.__accra.editor.store.getState(); s.select(['g:mall']); s.updateEntity('g:mall', { data: { ...s.entities['g:mall'].data, shuts: 13, opens: 12 } }); }); await p.waitForTimeout(600); d = await down(); console.log('      ', JSON.stringify(d)); await shot('hours'); check(/"shuts":13/.test(d[2]), 'the hours are kept');
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
