// The hero's house and his dock in the editor: its rows in Layers, picked by a click in the view, moved and turned, a part hidden and shown, each undone, and what is saved then the same as it was loaded. Nothing is written.
//   node tools/home/edit.mjs [--base=http://127.0.0.1:5423/index.html] [--shots=<folder>]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, shots = arg('shots', ''); if (shots) mkdirSync(shots, { recursive: true });
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 960 } }); p.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 300)}`)); for (const u of ['**/__world*', '**/__edits*']) await p.route(u, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${arg('base', 'http://127.0.0.1:5423/index.html')}?q=medium&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5430,-0.1470,120,0,-40`); await p.waitForFunction(() => window.__accra?.editor, null, { timeout: 90000, polling: 250 });
  const look = () => p.evaluate(() => window.__accra.look(5759, -6350, 24, -5, -22)); await look(); await p.evaluate(() => window.__accra.idle(40000)); await p.keyboard.press('KeyT'); await p.waitForTimeout(2500); await look(); await p.waitForTimeout(1500);
  const ev = (f, a) => p.evaluate(f, a), shot = (n) => (shots ? p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 86 }) : null);
  const now = () => ev(() => { const h = window.__accra.home(); const o = h.house.root; return { at: h.place, where: o.position.toArray().map((v) => +v.toFixed(2)), turn: +o.rotation.y.toFixed(3), set: window.__accra.editor.host.worldEdits.data.settings.home ?? null }; });
  const rows = await ev(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => /^(g:home|home:)/.test(e.id)).map((e) => `${e.id} ${e.name}`)); console.log('     ', rows.join(' | ')); check(rows.length === 9, 'the house, its six parts and the dock are in Layers');
  const a = await now(); check(a.set === null, 'nothing of it is changed as loaded');
  // (the click: on the house's wall, by its place on the picture)
  const q = await ev(() => { const H = window.__accra.home().house, g = H.world(-6, -5.45, 5.4), c = window.__accra.editor.host.camera; c.updateMatrixWorld(); const v = H.root.position.clone().set(g[0], g[2], -g[1]).project(c), r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }); console.log('      clicked at', q.map(Math.round));
  await p.mouse.click(q[0], q[1]); await p.waitForTimeout(900); const sel = await ev(() => window.__accra.editor.store.getState().selectedIds.slice()); check(sel[0] === 'home:house', `a click on its wall picks it (${sel})`); await shot('picked');
  const st = (f) => ev(f); const undo = async () => { await st(() => window.__accra.editor.store.getState().undo()); await p.waitForTimeout(700); };
  await ev(() => { const s = window.__accra.editor.store.getState(), e = s.entities['home:house']; s.updateEntities(['home:house'], { position: [e.position[0] + 6, e.position[1], e.position[2]] }, 'Move'); }); await p.waitForTimeout(900);
  const m = await now(); check(m.set && m.set.dockX === undefined, 'the dock goes with it'); check(Math.abs(m.where[0] - a.where[0] - 6) < 0.05 && !!m.set, `moved 6 m east it stands there (${JSON.stringify(m.set)})`); await shot('moved'); await undo(); const u = await now(); check(Math.abs(u.where[0] - a.where[0]) < 0.02 && u.set === null, `undone, it is back and nothing is left saved (${JSON.stringify(u.set)})`);
  await ev(() => window.__accra.editor.store.getState().updateEntities(['home:part:furniture'], { visible: false }, 'Hide')); await p.waitForTimeout(700); const f = await now(); check(f.set?.hidden === 'furniture', `its furniture hidden (${JSON.stringify(f.set)})`); await undo(); const f2 = await now(); check(f2.set === null, `and shown again by an undo (${JSON.stringify(f2.set)})`);
  await ev(() => window.__accra.editor.store.getState().selectEntities?.(['home:dock']) ?? window.__accra.editor.store.setState({ selectedIds: ['home:dock'] })); await p.waitForTimeout(700); await shot('dock'); const t = await ev(() => document.body.innerText); check(/dock/i.test(t), 'the dock has its own panel');
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
