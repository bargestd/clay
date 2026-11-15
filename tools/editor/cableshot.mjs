// The power lines' cables close up (Quality.powerNear, 7 Nov 2026), for the picture: one timber line and one concrete
// line drawn on Black Star Square's open ground, the camera put 0.6, 2 and 6 m from a point of a wire at mid-span and
// at a pole's insulator; then the lines undone. Nothing saved (a fresh browser profile).
//   node tools/editor/cableshot.mjs [--base=http://localhost:5186/] [--out=editor-power] [--q=high]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5186/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-power');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  await page.goto(`${base}?q=${args.q ?? 'high'}${args.qset ? `&qset=${args.qset}` : ''}#@5.5466,-0.1915,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  const c = await page.evaluate(() => { const p = window.__accra.editor.host.frame.toLocal(5.5466, -0.1915); return [p.x + 60, p.y]; });
  await page.evaluate(async (c) => {
    const m = await import('/src/editor/modules/powerLines.tsx'), s = window.__accra.editor.store;
    for (const [i, L] of [{ pole: 'wood', arrange: 'vertical', wires: 4, height: 9 }, { pole: 'concrete', arrange: 'horizontal', wires: 3, height: 11 }].entries()) {
      const e = m.createPowerLine([c[0] + i * 22, 0, -c[1]]);
      e.data = { ...e.data, ...L, local: [[0, -38], [0, 0], [0, 38]], lamps: [] };
      s.getState().addEntity(e, false, 'Draw power line');
    }
  }, c);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 90, clip: { x: 280, y: 78, width: 980, height: 574 } }); console.log('shot', name); };
  /** the camera `back` m west of a point (local x, y, height over the ground), looking east, `rise` m above it */
  const at = async (x, y, h, back, rise, hd = 90, pitch = 0) => {
    const r = (hd * Math.PI) / 180;
    await page.evaluate(([x, y, h, hd, pitch]) => window.__accra.look(x, y, h, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, h + rise, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    console.log('  camera', await page.evaluate(() => { const c = window.__accra.editor.host.camera; return `${c.position.x.toFixed(2)} ${c.position.y.toFixed(2)} ${(-c.position.z).toFixed(2)} near ${c.near.toFixed(2)}`; }), 'want', (x - Math.sin(r) * back).toFixed(2), (y - Math.cos(r) * back).toFixed(2));
  };
  const ground = (x, y) => page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [x, y]);
  // the timber line's top rack wire at mid-span (0.24 m west of the line): its height read off the ribbons as drawn
  const wx = c[0] - 0.24, my = c[1] + 19, g = await ground(wx, my);
  const top = await page.evaluate(async ([x, y]) => {
    const d = await window.__accra.editor.host.powerLines();
    let best = -Infinity;
    for (const b of d.batches) {
      const p = b.ribbon?.geometry.getAttribute('position');
      if (p) for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - x, -p.getZ(i) - y) < 1.5) best = Math.max(best, p.getY(i));
    }
    return best;
  }, [wx, my]);
  const h = top - g;
  for (const back of [1.1, 2, 6]) { await at(wx, my, h, back, 0); await shot(`7-cable-${back}m`); }
  // through a long lens (6 degrees: as the editor's zoom, or binoculars), the strands from 2 m and at the shackles
  const fov = (f) => page.evaluate((f) => { const c = window.__accra.editor.host.camera; c.fov = f; c.updateProjectionMatrix(); }, f);
  const fov0 = await page.evaluate(() => window.__accra.editor.host.camera.fov);
  await at(wx, my, h, 2, 0, 80, 0); await fov(6); await page.waitForTimeout(800); await shot('7-cable-zoom');
  await at(wx, c[1] + 0.8, 8.1 - 0.2, 2.5, 0.1, 150, -3); await fov(14); await page.waitForTimeout(800); await shot('7-cable-zoom-shackles');
  await fov(fov0);
  await at(wx, c[1] + 0.6, 8.1 - 0.05, 1.2, 0.2, 135, -8);
  await shot('7-cable-at-shackles');
  // the concrete line's middle wire at its post insulator
  await at(c[0] + 22, c[1] + 1.0, 11 * (1 - 0.65 / 10) + 0.33, 1.0, 0.25, 160, -10);
  await shot('7-cable-at-post');
  console.log('ground', g.toFixed(2), 'wire', top.toFixed(2), 'at', wx.toFixed(2), my.toFixed(2));
} finally {
  await browser.close();
}
