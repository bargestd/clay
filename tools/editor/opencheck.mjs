// The city opened as a person opens it (navigator.webdriver off): in the editor, at the house the first time, then where the editor was left;
// no panel over the view; Play starts at home; reloaded in play, the editor again. Nothing is written to the world. About a minute.
//   node tools/editor/opencheck.mjs [http://127.0.0.1:5423/index.html]
const { chromium } = await import('playwright');
const base = process.argv[2] ?? 'http://127.0.0.1:5423/index.html'; let bad = 0;
const ok = (is, what, s) => { if (!is) bad++; console.log(is ? 'ok  ' : 'FAIL', what, is ? '' : JSON.stringify(s)); }; const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-unsafe-webgpu', '--mute-audio', '--disable-blink-features=AutomationControlled'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
let w = 0; await ctx.route('**/__world**', (r) => r.request().method() === 'GET' ? r.continue() : (w++, r.abort()));
const see = (p) => p.evaluate(() => { const A = window.__accra, c = A.editor?.host.camera.position; return { wd: navigator.webdriver, editing: A.editor?.open, hud: !!document.querySelector('#hud, #top'), play: !!document.querySelector('.editor.playing'), running: A.editor?.host.game()?.running ?? null, loading: getComputedStyle(document.getElementById('loading')).display, at: c && [c.x, c.y, c.z].map((v) => +v.toFixed(1)) }; });
const up = async (p) => { const t = []; await p.waitForFunction(() => window.__accra?.openMs, null, { timeout: 150000, polling: 100 }); t.push(await see(p)); return t[0]; };
try { let p = await ctx.newPage(); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200))); const U = base + '?q=medium&qset=sounds:0,engineVoices:0,sfxVoices:0';
  await p.goto(U); let s = await up(p); ok(s.editing && !s.play && !s.hud, 'opens in the editor, no panel over the view', s); ok(Math.hypot(s.at[0] - 5759, s.at[2] - 6306) < 120, 'the first time at the house', s); await p.evaluate(() => window.__accra.idle(25000)).catch(() => {});
  await p.evaluate(() => window.__accra.look(1200, -800, 140, 75, -30)); await p.waitForTimeout(800); const was = await see(p); await p.close({ runBeforeUnload: false }); p = await ctx.newPage();
  await p.goto(U); const now = await up(p); ok(now.editing && Math.hypot(...now.at.map((v, i) => v - was.at[i])) < 1, 'opened again where it was left', now);
  await p.keyboard.press('KeyU'); await p.waitForTimeout(700); s = await see(p); ok(!s.hud, 'nor with U', s);
  await p.locator('.fr-go').first().click(); await p.waitForTimeout(9000); const pl = await see(p); ok(pl.running && !pl.editing && Math.hypot(pl.at[0] - 5759, pl.at[2] - 6306) < 30, 'Play starts at home', pl);
  await p.reload(); s = await up(p); ok(s.editing && !s.running, 'reloaded in play: the editor', s); ok(w === 0, 'nothing written', w);
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
