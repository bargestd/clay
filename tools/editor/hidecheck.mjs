// How fast a water body's Layers eye takes its water away and brings it back (Kobina, 18 Oct 2026: "when I click hide
// in the layers panel to hide a water body, it takes a long time to go"), on High: the largest city body in view and
// City water as a whole. Pictures before, hidden and shown again into docs/screens/<out> (git-ignored). Runs against a
// dev server (default :5186).
//   node tools/editor/hidecheck.mjs [--base=http://127.0.0.1:5186/] [--out=editor-hide] [--at=lat,lon]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-hide');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high#@${args.at ?? '5.5530,-0.2240'},400,0,-35`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForFunction(() => window.__accra.editor.host.gpuSea()?.inland && Object.keys(window.__accra.editor.store.getState().entities).some((id) => id.startsWith('cw:')), null, { timeout: 120000, polling: 250 });
  // the largest city body within 3 km of the camera
  const body = await page.evaluate(() => {
    const h = window.__accra.editor.host, c = h.camera.position, es = Object.values(window.__accra.editor.store.getState().entities);
    let best = null, area = 0;
    for (const e of es) {
      if (!e.id.startsWith('cw:') || !e.data.pts) continue;
      const q = e.data.pts; let a = 0, cx = 0, cy = 0;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) { a += (q[j][0] + q[i][0]) * (q[j][1] - q[i][1]); cx += q[i][0]; cy += q[i][1]; }
      cx /= q.length; cy /= q.length;
      if (Math.hypot(cx - c.x, cy + c.z) < 3000 && Math.abs(a / 2) > area) { area = Math.abs(a / 2); best = { id: e.id, name: e.name, x: cx, y: cy, ha: area / 1e4 }; }
    }
    return best;
  });
  console.log('body', body);
  await page.evaluate((b) => window.__accra.editor.host.flyTo(b.x, b.y, 350, 700), body);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__accra.idle(60000));
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', name); };
  await shot('before');
  /** ms from the eye's change until the inland water has the body masked (or unmasked), and two frames drawn */
  const timeEye = (ids, visible) => page.evaluate(async ([ids, visible]) => {
    const st = window.__accra.editor.store.getState(), g = window.__accra.editor.host.gpuSea(), t0 = performance.now();
    st.updateEntities(ids, { visible }, visible ? 'Show' : 'Hide');
    const done = () => (ids[0] === 'g:citywater'
      ? Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.id.startsWith('cw:')).every((e) => g.inlandHidden(e.id) === !visible)
      : ids.every((id) => g.inlandHidden(id) === !visible));
    while (!done() && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 5));
    const t1 = performance.now();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { masked: Math.round(t1 - t0), drawn: Math.round(performance.now() - t0), busy: document.querySelector('.status-busy')?.textContent ?? '' };
  }, [ids, visible]);
  console.log('hide one', await timeEye([body.id], false));
  await shot('hidden');
  console.log('show one', await timeEye([body.id], true));
  await shot('shown');
  console.log('hide City water', await timeEye(['g:citywater'], false));
  await shot('city-hidden');
  console.log('show City water', await timeEye(['g:citywater'], true));
  console.log('inland made in', await page.evaluate(() => window.__accra.editor.host.gpuSea().inland.ms));
} finally {
  await browser.close();
}
console.log(errors.length ? `console errors:\n  ${errors.join('\n  ')}` : 'no console errors');
