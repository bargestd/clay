// The vehicles' viewer's Edit tab (src/editor/ui/VehiclesLibrary.tsx), checked on the real GPU against a dev server: a
// car's window opened on Edit, then the steps asked for, in order, each followed by a picture and what the Cars row's
// record holds for the car:
//   key:<k>            a key (v m r s b e o h: the tools; Delete; Escape; a with meta: all)
//   pick:triangle|piece|part     what the Select tool's click takes
//   click:x,y          a click on the picture (x, y in its own pixels), with cmd / shift / alt / ctrl as `cclick` / `sclick` / `aclick` / `kclick`
//   rclick:x,y         a right-click (the menu); menu:<label> one of its items by its text (a submenu's: open it first)
//   drag:x,y,x2,y2     a left drag across it (a box with Select, a stroke with the brushes, a turn otherwise)
//   rdrag / mdrag:...  a right (orbit) or middle (pan) drag
//   zoom:<px>          the wheel, towards the middle
//   view:finish|parts|panels  the view; wire:1|0 the mesh's edges
//   gizmo:dx,dy,dz     the gizmo's drag as the stage takes it (the car's frame, metres; a turn with r=deg about y)
//   button:<label>     a panel's button by its text; open:<group> a panel group opened
//   edit / viewtab     the tabs; pack: Save and pack, until it ends; save: Ctrl+S
//   tap:<css>          a click on whatever the selector finds first (the help, a panel's hide button ...)
//   eval:<js>          an expression evaluated in the page, printed (window.__vehicleStage is the stage); evalfile:<path> one from a file
// Screenshots into --out; nothing is saved unless `save` or `pack` is asked.
//   node tools/editor/vehedit.mjs --out=<dir> [--w=1600 --h=960] [--base=http://127.0.0.1:5187/] [--car=mercedes-benz-g-class-w263] [--steps="key:v;click:400,300"]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5187/';
const out = args.out ?? join(ROOT, 'docs/screens/looks/vehedit');
const CAR = args.car ?? 'mercedes-benz-g-class-w263';
const steps = (args.steps ?? '').split(';').filter(Boolean);
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: Number(args.w ?? 1600), height: Number(args.h ?? 960) }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || /WebGL|GL_INVALID|INVALID_OPERATION/.test(m.text())) { errors.push(m.text().slice(0, 300)); console.error(`  console ${m.type()}:`, m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.waitForTimeout(1500);
  let n = 0;
  const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 88 }); };
  const settled = () => page.waitForFunction(() => !document.querySelector('.fmod .fmod-wait') && (!!document.querySelector('.veh-drawn') || !!document.querySelector('.veh-count')), null, { timeout: 120000, polling: 200 });
  const record = () => page.evaluate((id) => {
    const d = window.__accra.editor.store.getState().entities.cars?.data ?? {};
    return Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith(id)).map(([k, v]) => [k, Array.isArray(v) ? `[${v.length}] ${v.slice(0, 8).join(',')}${v.length > 8 ? ' ...' : ''}` : v]));
  }, CAR);
  const slot = await page.evaluate(async (id) => (await (await import('/src/editor/vehiclePreview.ts')).vehicleList(`${window.__accra.editor.host.dataRoot}npc/`)).find((x) => x.name === id)?.slot, CAR);
  if (slot === undefined) throw new Error(`no ${CAR}`);
  await page.evaluate(async (s) => (await import('/src/editor/ui/VehiclesLibrary.tsx')).openVehicles(s), slot);
  await page.waitForSelector('.fmod canvas');
  await settled();
  if (!steps.includes('viewtab') || steps.indexOf('viewtab') > 0) { await page.getByRole('tab', { name: 'Edit' }).click(); await settled(); }
  await shot('edit');
  const stage = await page.locator('.fmod-stage').boundingBox();
  const selected = () => page.evaluate(() => document.querySelector('.veh-ctl .panel-group-name')?.textContent ?? '');
  for (const s of steps) {
    const [k, a = ''] = s.split(':');
    const p = a.split(',').map(Number);
    const blur = () => page.evaluate(() => document.activeElement?.blur());
    if (k === 'key') { await blur(); await page.keyboard.press(a); }
    else if (k === 'pick') await page.locator(`.veh-options button[aria-label="${a}"]`).click();
    else if (k === 'click' || k === 'sclick' || k === 'aclick' || k === 'cclick' || k === 'kclick') {
      const mod = k === 'sclick' ? 'Shift' : k === 'aclick' ? 'Alt' : k === 'cclick' ? 'Meta' : k === 'kclick' ? 'Control' : null;
      if (mod) await page.keyboard.down(mod);
      await page.mouse.click(stage.x + p[0], stage.y + p[1]);
      if (mod) await page.keyboard.up(mod);
    } else if (k === 'rclick') await page.mouse.click(stage.x + p[0], stage.y + p[1], { button: 'right' });
    else if (k === 'tap') await page.locator(s.slice(4)).first().click();
    else if (k === 'eval') console.log('eval:', JSON.stringify(await page.evaluate(s.slice(5))));
    else if (k === 'evalfile') console.log('eval:', JSON.stringify(await page.evaluate((await import('node:fs')).readFileSync(a, 'utf8'))));
    else if (k === 'probe') {
      // (the picking pass against the picture as drawn: the triangle under each of a few points, its corners projected back
      // with the drawing's camera: is the point inside it; with the panels' off-centre framing too)
      console.log('probe:', JSON.stringify(await page.evaluate(() => {
        const st = window.__vehicleStage, V = st.camera.position.constructor, m = st.mesh, { w, h } = st.last, out = [];
        for (const [fx, fy] of [[0.5, 0.5], [0.4, 0.55], [0.6, 0.45], [0.45, 0.62], [0.55, 0.5]]) {
          const px = Math.round(w * fx), py = Math.round(h * fy), t = st.under(px, py, 0).ids[0];
          if (t === undefined || !m) { out.push([px, py, null]); continue; }
          // (the mesh's triangle that has this id: the near level's mesh is not in id order)
          const k = Array.prototype.indexOf.call(m.id, t), ix = [m.idx[k * 3], m.idx[k * 3 + 1], m.idx[k * 3 + 2]];
          // (its corners as drawn; inside: the point is in the triangle they make)
          const q = ix.map((i) => { const c = new V(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).applyMatrix4(st.turned.matrixWorld).project(st.camera); return [(c.x + 1) / 2 * w, (1 - c.y) / 2 * h]; });
          // (at the pixel's middle, where the picking's ray goes)
          const side = (a, b) => (b[0] - a[0]) * (py + 0.5 - a[1]) - (b[1] - a[1]) * (px + 0.5 - a[0]);
          const s0 = side(q[0], q[1]), s1 = side(q[1], q[2]), s2 = side(q[2], q[0]);
          out.push([px, py, t, (s0 >= 0 && s1 >= 0 && s2 >= 0) || (s0 <= 0 && s1 <= 0 && s2 <= 0) ? 'inside' : 'OUTSIDE']);
        }
        return { inset: st.inset, w, h, out };
      })));
    }
    else if (k === 'menu') { await page.locator('.ctx-pane .ctx-item', { hasText: a }).first().click(); }
    else if (k === 'drag' || k === 'rdrag' || k === 'mdrag' || k === 'cdrag') {
      const button = k === 'rdrag' ? 'right' : k === 'mdrag' ? 'middle' : 'left';
      if (k === 'cdrag') await page.keyboard.down('Meta');
      await page.mouse.move(stage.x + p[0], stage.y + p[1]); await page.mouse.down({ button });
      await page.mouse.move(stage.x + p[2], stage.y + p[3], { steps: 14 }); await page.mouse.up({ button });
      if (k === 'cdrag') await page.keyboard.up('Meta');
    } else if (k === 'zoom') { await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2); await page.mouse.wheel(0, -p[0]); }
    else if (k === 'view') await page.locator('.veh-view button').nth(a === 'finish' ? 0 : a === 'panels' ? 2 : 1).click();
    else if (k === 'wire') await page.locator('.veh-view button[title^="The mesh"]').click();
    else if (k === 'gizmo') {
      await page.evaluate(([dx, dy, dz]) => {
        const st = window.__vehicleStage;
        st.dragged(true);
        st.proxy.position.x += dx; st.proxy.position.y += dy; st.proxy.position.z += dz;
        st.moved();
        st.dragged(false);
      }, p);
    } else if (k === 'button') await page.locator('.veh-ctl button', { hasText: a }).first().click();
    else if (k === 'open') await page.locator('.veh-ctl .panel-group-label', { hasText: a }).first().click();
    else if (k === 'data') {
      // (a key of the Cars row's record for this car set, as a slider would: `data:d=[...]`)
      const [suffix, json] = s.slice(5).split(/=(.*)/s);
      await page.evaluate(([key, v]) => { const st = window.__accra.editor.store.getState(), e = st.entities.cars; st.pushHistory('check'); st.updateEntity('cars', { data: { ...e.data, [key]: v } }); }, [`${CAR}:${suffix}`, JSON.parse(json)]);
    } else if (k === 'edit') { await page.getByRole('tab', { name: 'Edit' }).click(); await settled(); }
    else if (k === 'viewtab') { await page.getByRole('tab', { name: 'View' }).click(); await settled(); }
    else if (k === 'save') { await blur(); await page.keyboard.press('Meta+s'); await page.waitForTimeout(2500); }
    else if (k === 'pack') {
      const t0 = Date.now();
      await page.locator('.veh-ctl button', { hasText: 'Save and pack the cars' }).first().click();
      await page.waitForFunction(() => /Packed at|Not packed/.test(document.querySelector('.veh-pack')?.textContent ?? ''), null, { timeout: 180000, polling: 500 });
      console.log(`pack: ${await page.locator('.veh-pack').first().textContent()} (${Date.now() - t0} ms)`);
      await settled();
    }
    await page.waitForTimeout(500);
    await shot(s.replace(/[^a-z0-9]+/gi, '-').slice(0, 40));
    const menu = await page.evaluate(() => [...document.querySelectorAll('.ctx-pane')].map((m) => [...m.querySelectorAll('.ctx-group')].map((g) => `${g.querySelector('.ctx-group-label')?.textContent ?? ''}[${[...g.querySelectorAll('.ctx-item')].map((i) => `${i.classList.contains('ctx-item-off') ? '-' : ''}${i.getAttribute('aria-checked') === 'true' ? '*' : ''}${i.querySelector('.ctx-item-label')?.textContent}`).join('|')}]`).join(' ')).join(' >> '));
    const pick = await page.evaluate(() => document.querySelector('.veh-options [role=radio][aria-checked=true]')?.getAttribute('aria-label') ?? '');
    console.log(`${s}: ${JSON.stringify(await record())} | ${await selected()} | ${await page.locator('.veh-count, .veh-drawn').first().textContent().catch(() => '')} | pick ${pick}${menu ? ` | menu ${menu}` : ''}`);
  }
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} errors` : 'no errors');
