// Kobina, 4 Nov 2026: "when I isolate one or more blocks, the blocks are selected as well but when I `show the whole
// city` only the isolation is removed. the block(s) selections remains" and "I still can't select drains like I'm able
// to select roads, curbs and pavement". Checked on the real GPU against a dev server:
//   blocks  blocks picked and isolated, then Show the whole city (the status bar's button, I, the Blocks window's
//           button, the view's menu): nothing isolated and nothing picked after each
//   drains  over an open road drain of the city (read from the block's road pack as the editor reads it): a click in
//           its opening picks it (a `cdrain:` row, Properties' Road drain pane), Delete takes it out (its edit hidden,
//           the street detail made again), undo brings it back; made a covered drain and back
// Nothing is saved (a fresh browser profile; edits undone). Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/draincheck.mjs [--base=http://localhost:5199/] [--out=editor-drains] [--only=blocks,drains]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5199/';
const only = new Set((args.only ?? 'blocks,drains').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-drains');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // over Osu, looking down at a slant
  await page.goto(`${base}?q=high#@5.5466,-0.1893,600,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const state = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(); return { blocks: s.blocks, isolated: s.isolated, sel: s.selectedIds }; });

  if (only.has('blocks')) {
    const keys = await page.evaluate(async () => {
      const { blockAt } = await import('/src/editor/modules/blocks.tsx');
      const c = window.__accra.editor.host.camera.position;
      const k0 = blockAt(c.x, -c.z), [i, j] = k0.split(',').map(Number);
      return [k0, `${i + 1},${j}`];
    });
    const pickIsolate = async () => { await page.evaluate((k) => { const s = window.__accra.editor.store.getState(); s.setBlocks(k); s.isolate(k); }, keys); await page.waitForTimeout(800); };
    const ways = [
      ['the status bar button', async () => { await page.locator('button[title^="Show the whole city again (I)"]').click(); }],
      ['I', async () => { await page.mouse.move(800, 480); await page.keyboard.press('KeyI'); }],
      ['the store (the Blocks window, the menu and Show all call it)', async () => { await page.evaluate(() => window.__accra.editor.store.getState().showWholeCity()); }],
    ];
    for (const [how, run] of ways) {
      await pickIsolate();
      const before = await state();
      check(before.blocks.length === 2 && before.isolated.length === 2, `two blocks picked and isolated (${before.blocks.join(' ')})`);
      if (how === 'the status bar button') await shot('1-isolated');
      await run();
      await page.waitForTimeout(800);
      const after = await state();
      check(!after.isolated.length && !after.blocks.length, `Show the whole city by ${how}: isolated ${after.isolated.length}, picked ${after.blocks.length}`);
    }
    await shot('2-whole-city');
  }

  if (only.has('drains')) {
    // an open drain of the city near the camera, long enough to aim at, as the editor's worker reads it
    const d = await page.evaluate(async () => {
      const { blockRoadBits } = await import('/src/editor/blockData.ts');
      const { blockAt } = await import('/src/editor/modules/blocks.tsx');
      const c = window.__accra.editor.host.camera.position, [i, j] = blockAt(c.x, -c.z).split(',').map(Number);
      for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]) {
        const key = `${i + di},${j + dj}`, b = await blockRoadBits(key);
        if (!b) continue;
        let best = null;
        for (let k = 0; k < b.dn; k++) {
          if (b.dKind[k] !== 0 || b.dW[k] < 0.6) continue;
          // its longest straight piece
          for (let p = b.dAt[k]; p + 3 < b.dAt[k + 1]; p += 2) {
            const len = Math.hypot(b.dPts[p + 2] - b.dPts[p], b.dPts[p + 3] - b.dPts[p + 1]);
            if (len > 8 && (!best || len > best.len)) best = { key, j: b.dIdx[k], w: b.dW[k], len, x: (b.dPts[p] + b.dPts[p + 2]) / 2, y: (b.dPts[p + 1] + b.dPts[p + 3]) / 2,
              hd: (Math.atan2(b.dPts[p + 2] - b.dPts[p], b.dPts[p + 3] - b.dPts[p + 1]) * 180) / Math.PI };
          }
        }
        if (best) return best;
      }
      return null;
    });
    check(!!d, d ? `an open city drain to aim at: block ${d.key}, line ${d.j}, ${d.w.toFixed(2)} m wide, a ${d.len.toFixed(0)} m straight` : 'an open city drain near the camera');
    if (d) {
      // looking straight down the drain from 6 m up, 4 m back along it
      await page.evaluate(([x, y, hd]) => {
        const r = (hd * Math.PI) / 180;
        window.__accra.look(x - Math.sin(r) * 4, y - Math.cos(r) * 4, 6, hd, -45);
      }, [d.x, d.y, d.hd]);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(2500);
      await shot('3-drain-view');
      // where its middle is on the screen
      const at = await page.evaluate(([x, y]) => {
        const h = window.__accra.editor.host, cam = h.camera, g = h.terrain.heightAt(x, y) - 0.3;
        cam.updateMatrixWorld();
        const v = [x, g, -y, 1], m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
        const mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]);
        const c = mul(p, mul(m, v)), r = h.renderer.domElement.getBoundingClientRect();
        return [r.left + ((c[0] / c[3] + 1) / 2) * r.width, r.top + ((1 - c[1] / c[3]) / 2) * r.height];
      }, [d.x, d.y]);
      await page.mouse.click(at[0], at[1]);
      await page.waitForTimeout(800);
      let st = await state();
      const id = `cdrain:${d.key}:${d.j}`;
      check(st.sel.length === 1 && st.sel[0].startsWith('cdrain:'), `a click in its opening picks a road drain (${st.sel.join() || 'nothing'}${st.sel[0] === id ? ', the one aimed at' : ''})`);
      const pane = await page.evaluate(() => document.body.innerText.includes('Road drain') && document.body.innerText.includes('Width inside'));
      check(pane, "Properties shows the drain's Road drain pane");
      await shot('4-drain-picked');
      const sel = st.sel[0];
      if (sel?.startsWith('cdrain:')) {
        const [, key, j] = sel.split(':');
        const edit = () => page.evaluate(([k, j]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.drains?.edits?.[j] ?? null, [key, j]);
        await page.mouse.move(at[0], at[1]);
        await page.keyboard.press('Delete');
        await page.waitForTimeout(1500);
        check((await edit())?.hidden === true, `Delete takes it out (its edit: ${JSON.stringify(await edit())})`);
        await page.evaluate(() => window.__accra.idle(30000));
        await page.waitForTimeout(1500);
        await shot('5-drain-deleted');
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+KeyZ' : 'Control+KeyZ');
        await page.waitForTimeout(1500);
        check((await edit()) === null, `undo brings it back (its edit: ${JSON.stringify(await edit())})`);
        await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.select?.([id]) ?? window.__accra.editor.store.setState({ selectedIds: [id] }); }, sel);
        await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Drain kind'); s.updateEntity(id, { data: { ...s.entities[id].data, as: 1 } }); }, sel);
        await page.waitForTimeout(1500);
        check((await edit())?.kind === 1, `made a covered drain (its edit: ${JSON.stringify(await edit())})`);
        await page.evaluate(() => window.__accra.idle(30000));
        await page.waitForTimeout(1500);
        await shot('6-drain-covered');
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+KeyZ' : 'Control+KeyZ');
        await page.waitForTimeout(1500);
        check((await edit()) === null, `and back (its edit: ${JSON.stringify(await edit())})`);
      }
    }
  }
} finally {
  if (errors.length) console.log(`page errors (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 8).join('\n  '));
  await browser.close();
  console.log(fail.length ? `${fail.length} FAILED` : 'all passed');
  process.exitCode = fail.length ? 1 : 0;
}
