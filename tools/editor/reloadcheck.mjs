// Kobina's list of 16 Oct 2026 (the evening), checked on the real GPU against a dev server:
//   flyout   the Selection group's flyout lists the tools by name (not their hints)
//   seg      Replace / Add / Subtract as a segmented control of three glyphs, the thumb sliding to the one picked
//   resume   a page reloaded while editing comes back editing, at the view it had, with its tool
//   reload   the toolbar's Reload makes the city's chunks again without reloading the page, a veil over Clay meanwhile
//            (keys go nowhere: T does not close the editor); the editor and the view stay
//   landmark a Reload with a hand-built landmark in view: its model and the plants made again, as they were
// Nothing is saved. Screenshots into docs/screens/<out>/ (kept out of git).
//   node tools/editor/reloadcheck.mjs [--base=http://localhost:5191/] [--steps=flyout,seg,resume,reload] [--out=editor-reload]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const steps = new Set((args.steps ?? 'flyout,seg,resume,reload').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-reload');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  const ready = async () => {
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(() => window.__accra.idle(90000));
  };
  await page.goto(`${base}?q=high#@5.5466,-0.1893,90,20,-55`);
  await ready();
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };

  if (steps.has('flyout')) {
    const grp = page.locator('.fr-fam').first();
    await grp.locator('.fr-tl').click();
    await page.waitForTimeout(300);
    const items = (await grp.locator('.fr-tray button span').allTextContents()).filter((t) => /Select$/.test(t));
    check(items.join('|') === 'Rectangular Select|Elliptical Select|Polygonal Select', `the flyout lists the names (${items.join(', ')})`);
    await shot('1-flyout');
    await page.keyboard.press('Escape');
  }

  if (steps.has('seg')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('mask.rect'));
    await page.waitForTimeout(300);
    const btns = page.locator('.tool-options .seg .seg-btn');
    check(await btns.count() === 3, `three glyph buttons (${await btns.count()})`);
    await btns.nth(1).click();
    await page.waitForTimeout(350);
    const st = await page.evaluate(async () => ({ mode: (await import('/src/editor/selection.tsx')).useGroundSelection.length >= 0 && document.querySelector('.seg-btn-on')?.getAttribute('aria-label'),
      thumb: getComputedStyle(document.querySelector('.seg-thumb')).transform }));
    check(st.mode === 'Add' && /matrix\(1, 0, 0, 1, 28/.test(st.thumb), `Add picked, the thumb slid over it (${st.mode}, ${st.thumb})`);
    await shot('2-segmented');
    await btns.nth(0).click();
  }

  if (steps.has('resume')) {
    // somewhere else, a tool in hand, then the page reloaded
    await page.evaluate(() => { window.__accra.look(1200, -800, 140, 75, -30); window.__accra.editor.store.getState().setTool('sculpt.flatten'); });
    await page.waitForTimeout(800);
    const before = await page.evaluate(() => { const c = window.__accra.editor.host.camera.position; return [c.x, c.y, c.z]; });
    await page.reload();
    await ready();
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), c = window.__accra.editor.host.camera.position; return { editing: s.editing, tool: s.activeTool, pos: [c.x, c.y, c.z] }; });
    const d = Math.hypot(after.pos[0] - before[0], after.pos[1] - before[1], after.pos[2] - before[2]);
    check(after.editing && after.tool === 'sculpt.flatten' && d < 1, `reloaded while editing: editing ${after.editing}, tool ${after.tool}, the view ${d.toFixed(2)} m from where it was`);
    await shot('3-resumed');
    // closed, then reloaded: play as before
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(600);
    await page.reload();
    await ready();
    await page.waitForTimeout(1200);
    check(!(await page.evaluate(() => window.__accra.editor.store.getState().editing)), 'reloaded in play: play');
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(1200);
  }

  if (steps.has('reload')) {
    const pos0 = await page.evaluate(() => window.__accra.editor.host.camera.position.toArray());
    const jobs0 = await page.evaluate(() => window.__accra.stats().layers);
    const fresh = new Set();
    page.context().on('request', (r) => { if (/[?&]reload=\d/.test(r.url())) fresh.add(r.url().replace(/^.*\/data\/v1\//, '').replace(/\?.*$/, '')); });
    const t0 = Date.now();
    await page.locator('.fr-mark').click(); await page.locator('.ctx-item', { hasText: 'Reload the city' }).click();
    await page.waitForTimeout(300);
    const veil = await page.locator('.reload-veil').count();
    await page.keyboard.press('KeyT');           // must go nowhere
    await shot('4-reloading');
    await page.waitForFunction(() => !document.querySelector('.reload-veil'), null, { timeout: 150000, polling: 200 });
    const secs = (Date.now() - t0) / 1000;
    const st = await page.evaluate(() => ({ editing: window.__accra.editor.store.getState().editing, pos: window.__accra.editor.host.camera.position.toArray(), status: document.querySelector('.status-bar, .statusbar')?.textContent ?? '' }));
    const layers = await page.evaluate(() => window.__accra.stats().layers);
    check(veil === 1, 'the veil is up while it reloads');
    check(st.editing && Math.hypot(st.pos[0] - pos0[0], st.pos[2] - pos0[2]) < 0.5, `the editor stays open (T went nowhere) and the view stays (${secs.toFixed(1)} s)`);
    const sum = (l) => Object.values(l).reduce((a, x) => a + (x.chunks ?? x.ready ?? 0), 0);
    console.log('  layers before / after (ready chunks):', sum(jobs0), sum(layers));
    const packs = [...fresh];
    check(packs.some((f) => /^packs\/|\.bin$/.test(f)) && packs.includes('ways-edit.json'), `the packs and the road index fetched again (${packs.length} files, e.g. ${packs.slice(0, 4).join(', ')})`);
    await shot('5-reloaded');
  }

  if (steps.has('landmark')) {
    // a Reload with a hand-built landmark in view: its model and the plants made again, none lost
    const lm = await page.evaluate(async () => {
      const { LANDMARKS } = await import('/src/hero/landmarks.gen.ts'), c = window.__accra.editor.host.camera.position;
      const l = [...LANDMARKS].sort((a, b) => Math.hypot(a.anchor[0] - c.x, a.anchor[1] + c.z) - Math.hypot(b.anchor[0] - c.x, b.anchor[1] + c.z))[0];
      return { id: l.id, name: l.name, x: l.anchor[0], y: l.anchor[1] };
    });
    await page.evaluate(async (l) => { const h = window.__accra.editor.host; h.cam.set(h.cam.viewOf(l.x, l.y, 30, 120, 220)); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(90000); }, lm);
    const layer = (k) => page.evaluate((k) => { const l = window.__accra.stats().layers[k]; return l ? { ready: l.ready, items: l.items, tris: l.tris } : null; }, k);
    const before = { lm: await layer('landmark'), veg: await layer('veg') };
    await shot('6-landmark-before');
    await page.locator('.fr-mark').click(); await page.locator('.ctx-item', { hasText: 'Reload the city' }).click();
    await page.waitForFunction(() => !document.querySelector('.reload-veil'), null, { timeout: 150000, polling: 200 });
    await page.evaluate(() => window.__accra.idle(60000));
    const after = { lm: await layer('landmark'), veg: await layer('veg') };
    console.log(`  ${lm.name}: landmark layer ${JSON.stringify(before.lm)} -> ${JSON.stringify(after.lm)}; plants ${JSON.stringify(before.veg)} -> ${JSON.stringify(after.veg)}`);
    check(!!before.lm && before.lm.ready > 0 && after.lm.ready === before.lm.ready && after.lm.tris === before.lm.tris, `a Reload with ${lm.name} in view: its model made again, as it was`);
    check(!before.veg || (after.veg.ready === before.veg.ready && after.veg.items === before.veg.items), 'the plants made again, as they were');
    await shot('7-landmark-after');
  }
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
