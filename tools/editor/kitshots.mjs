// Look-dev of the props kit (src/render/kit): every model of the editor's Accra asset library (and, with --clay, Clay's
// props made over in the kit's textures) placed apart on Black Star Square, each photographed from its front-left at a
// distance its size asks for, by day (and by night with --night), into docs/screens/<out>/ and one contact sheet. Runs
// against a dev server (the editor's modules are imported by their source paths); nothing is saved.
//   node tools/editor/kitshots.mjs [--base=http://127.0.0.1:5186/] [--out=kit] [--only=accra/canoe] [--clay] [--night] [--q=high]
import { mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const out = join(ROOT, 'docs/screens', args.out ?? 'kit');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  if (args.night) await page.evaluate(() => window.__accra.setNight(true));
  // every model, 45 m apart in rows across the square
  const list = await page.evaluate(async ({ only, clay }) => {
    const ed = window.__accra.editor, h = ed.host;
    await ed.setOpen(true);
    const pa = await import('/src/editor/modules/placedAssets.tsx');
    const reg = await import('/src/editor/vendor/sculptor/modules/assets/assetRegistry.ts');
    const ids = reg.assetStore.list().filter((a) => a.kind === 'procedural' && (a.id.startsWith('accra/') ? a.id !== 'accra/placeholder' : !!clay)).map((a) => a.id)
      .filter((id) => !only || id.startsWith(only));
    const p = h.frame.toLocal(5.5466, -0.1931), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
    const cols = 8, rows = Math.ceil(ids.length / cols), step = 30;
    const at = ids.map((id, i) => ({ id, x: o.x + ((i % cols) - (cols - 1) / 2) * step, y: o.y + (Math.floor(i / cols) - (rows - 1) / 2) * step }));
    for (const a of at) pa.placeLibraryAsset(a.id, [a.x, h.terrain.heightAt(a.x, a.y), -a.y]);
    // (Clay turns a placed asset at random: these face north, as they are made)
    const s = ed.store.getState();
    for (const e of Object.values(s.entities)) if (e.kind === 'asset') s.updateEntity(e.id, { rotation: [0, 0, 0] });
    return at;
  }, { only: args.only ?? '', clay: !!args.clay });
  console.log(`${list.length} models`);
  // built: one model a frame
  await page.waitForFunction((n) => {
    const g = window.__accra.editor.host.scene.getObjectByName('placed_assets');
    return (window.__accra.editor.host.worldEdits.data.assets?.length ?? 0) >= n && g && g.children.length >= n;
  }, list.length, { timeout: 120000, polling: 500 });
  const sizes = await page.evaluate(async () => {
    const d = await window.__accra.editor.host.placedAssets();
    return Object.fromEntries([...d.made.entries()].map(([id, t]) => [id, [t.box.max.x - t.box.min.x, t.box.max.y - t.box.min.y, t.box.max.z - t.box.min.z]]));
  });
  await page.evaluate(() => window.__accra.editor.setOpen(false));
  const files = [];
  for (const a of list) {
    const [sx, sy, sz] = sizes[a.id] ?? [3, 3, 3];
    const r = Math.max(1.2, Math.hypot(sx, sy, sz) / 2), dist = r * 2.3 + 2, az = -35 * Math.PI / 180;
    const cx = a.x + dist * Math.sin(az), cy = a.y + dist * Math.cos(az), agl = Math.max(1.6, sy * 0.55 + r * 0.45);
    const pitch = -Math.atan2(agl - sy * 0.45, dist) * 180 / Math.PI;
    await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [cx, cy, agl, 145, pitch]);
    await page.evaluate(() => window.__accra.idle(20000));
    await page.waitForTimeout(700);
    const f = join(out, `${a.id.replace(/[^a-z0-9]+/gi, '-')}${args.night ? '-night' : ''}.jpg`);
    await page.screenshot({ path: f, type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: 1200, height: 765 } });
    files.push([f, a.id]);
    console.log('shot', a.id);
  }
  // the sheet
  const sheet = join(out, `sheet${args.night ? '-night' : ''}.jpg`);
  execFileSync('uv', ['run', '--with', 'pillow', 'python', '-c', `
import sys, json
from PIL import Image, ImageDraw
fs = json.loads(sys.argv[1]); W = 4; cw, ch = 480, 320
im = Image.new('RGB', (W * cw, ((len(fs) + W - 1) // W) * (ch + 22)), 'white'); d = ImageDraw.Draw(im)
for i, (f, n) in enumerate(fs):
    x, y = (i % W) * cw, (i // W) * (ch + 22)
    im.paste(Image.open(f).convert('RGB').resize((cw, ch)), (x, y + 22)); d.text((x + 6, y + 5), n, fill='black')
im.save(sys.argv[2], quality=86)`, JSON.stringify(files), sheet], { cwd: join(ROOT, 'pipeline'), stdio: 'inherit' });
  console.log('sheet', sheet);
} finally {
  await browser.close();
}
