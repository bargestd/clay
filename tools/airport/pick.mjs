// The airport's jets in the world editor: a click on each picks it (and not the ground under it); its Properties name its airline; another airline, a move, a turn and a hide show in the city,
// are kept as what differs and go again with Undo; the jumbo takes its stairs truck along. Nothing is written (saves are caught). About a minute.
//   node tools/airport/pick.mjs [--base=http://127.0.0.1:5271/] [--shots=<folder>]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, base = opt('base', 'http://127.0.0.1:5271/'), shots = opt('shots', '');
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; }; if (shots) mkdirSync(shots, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 400)}`));
  await p.route('**/__world', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${base}?q=low&qset=sounds:0,engineVoices:0,sfxVoices:0`); await p.waitForFunction(() => window.__accra?.editor, null, { timeout: 90000, polling: 250 }); const run = (f, a) => p.evaluate(f, a), shot = (n) => (shots ? p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 88 }) : null);
  await run(() => window.__accra.look(5345, -860, 45, 200, -30)); await p.waitForFunction(() => window.__accra.jets?.stats().state === 'here', null, { timeout: 40000, polling: 300 });
  await p.keyboard.press('KeyT'); await p.waitForTimeout(1500);
  // each from its left front, 45 m off and 25 m up; clicked on its nose end of the body
  const click = async (key) => {
    const at = await run(async (k) => {
      const j = window.__accra.jets, big = k === 'jumbo', g = big ? j.jumbo.group : j.stood[Number(k.slice(3)) - 1].plane.group, V = window.__accra.host.camera.position.constructor, s = big ? 2 : 1, e = new V(38 * s, 26 * s, 30 * s).applyMatrix4(g.matrixWorld), t = new V(0, 3 * s, -8 * s).applyMatrix4(g.matrixWorld), d = t.clone().sub(e);
      window.__accra.host.cam.set({ x: e.x, y: e.y, z: e.z, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }); await new Promise((r) => setTimeout(r, 900));
      const { viewRect: v } = await import('/src/ui/viewport.ts'), q = t.project(window.__accra.host.camera); return [v.x + (q.x + 1) / 2 * v.w, v.y + (1 - q.y) / 2 * v.h];
    }, key); await p.mouse.click(Math.round(at[0]), Math.round(at[1])); await p.waitForTimeout(400); return run(() => window.__accra.editor.store.getState().selectedIds.slice());
  };
  for (const k of ['jet1', 'jet2', 'jet3', 'jumbo']) { const s = await click(k); check(s.length === 1 && s[0] === `jet:${k}`, `a click on ${k} picks it (${s})`); await shot(k); }
  const text = await run(() => document.body.innerText); check(/Airline/.test(text) && /stairs truck/.test(text), 'its Properties are there');
  const now = () => run(() => { const j = window.__accra.jets, o = j.stood[1], t = j.truck.matrixWorld.elements, g = j.jumbo.group.position; return { doc: window.__accra.editor.host.worldEdits.data.settings.jets ?? null, at: [o.x, o.y], way: o.way, line: o.plane.airline.id, seen: o.plane.group.visible, truck: Math.hypot(t[12] - g.x, t[14] - g.z), v: j.version }; });
  const change = async (id, part) => { await run(([i, q]) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Jet'); s.updateEntity(i, { ...(q.by ? { position: [e.position[0] + q.by[0], e.position[1], e.position[2] - q.by[1]] } : {}), ...(q.turn ? { rotation: [0, e.rotation[1] + q.turn, 0] } : {}), ...(q.airline ? { data: { ...e.data, airline: q.airline } } : {}), ...(q.hide ? { visible: false } : {}) }); }, [id, part]); await p.waitForTimeout(500); return now(); };
  const undo = async () => { await run(() => window.__accra.editor.store.getState().undo()); await p.waitForTimeout(500); return now(); };
  const a = await now(); check(a.doc === null, 'nothing is kept before a change');
  let c = await change('jet:jet2', { airline: 'jollof' }); check(c.line === 'jollof' && c.doc?.['jet2.airline'] === 'jollof' && Object.keys(c.doc).length === 1, `another airline (${JSON.stringify(c.doc)})`); await click('jet2'); await shot('airline'); c = await undo(); check(c.line === a.line && c.doc === null, 'and back with Undo');
  c = await change('jet:jet2', { by: [6, 4], turn: 0.3 }); check(Math.hypot(c.at[0] - a.at[0] - 6, c.at[1] - a.at[1] - 4) < 0.05 && Math.abs(c.way - a.way + 0.3) % 6.2832 < 0.01, `moved and turned (${JSON.stringify(c.doc)})`); c = await undo(); check(Math.hypot(c.at[0] - a.at[0], c.at[1] - a.at[1]) < 0.05 && c.doc === null, 'and back');
  c = await change('jet:jet2', { hide: true }); check(!c.seen && c.doc?.['jet2.hidden'] === true, 'hidden'); c = await undo(); check(c.seen && c.doc === null, 'and back');
  c = await change('jet:jumbo', { by: [-10, 5], turn: 0.5 }); check(Math.abs(c.truck - a.truck) < 0.05 && c.v > a.v, `the jumbo's truck goes with it (${c.truck.toFixed(2)} m from its nose, was ${a.truck.toFixed(2)})`); await click('jumbo'); await shot('jumbo-moved'); await undo();
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
