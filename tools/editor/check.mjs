// Scripted check of the editor on the real GPU (the Browser pane pauses rendering when hidden), derived from
// tools/roads/tooltest.mjs: the status bar in play mode, Fly-to search, the Debug and Credits drop-ups, the editor (T),
// the Sky and a footbridge in Properties, a block picked and isolated with its buildings and plants opened, a building
// edited, a plant placed, the Blocks window (a block named and locked, another isolated: the city round it veiled), a
// road painted with Clay's Paint Road and reshaped by its anchors, and white box. Screenshots each step into
// docs/screens/<out>/. Runs against a dev server (default the editor session's :5186).
//   node tools/editor/check.mjs [--base=http://127.0.0.1:5186/] [--out=editor] [--steps=play,search,debug,editor,sky,bridge,block,blocks,road,whitebox]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor');
const steps = new Set((args.steps ?? 'play,search,debug,editor,sky,bridge,block,plant,paint,camera,landmark,blocks,road,whitebox,layers,sculpt,build,assets,ground,lines,bridges,tunnel,export,text,statusbar,layermenu,walls,streets,roadedit,water,vegarea,settlement,aquatic,weather,fx,sound').split(','));
const pose = args.pose ?? '5.55950,-0.20460,140,40,-28';       // Makola and the Kantamanto footbridges, from the south-west
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  // --mobile: a phone (the Low preset's viewport in the bench)
  const page = await browser.newPage(args.mobile ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); if (errors.length <= 2) console.error('  page error:', e.stack?.slice(0, 900) ?? e.message); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@${pose}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', name); };
  const store = (fn, arg) => page.evaluate(fn, arg);

  if (steps.has('play')) await shot('1-play');
  if (steps.has('search')) {
    await page.keyboard.press('Slash');
    await page.keyboard.type('mkola mkt', { delay: 40 });
    await page.waitForTimeout(600);
    await shot('2-search-typo');
    const first = await page.evaluate(() => [...document.querySelectorAll('.fr-fly li')].slice(0, 5).map((li) => li.textContent));
    console.log('search "mkola mkt":', first);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Slash');
    await page.keyboard.type('kia', { delay: 40 });
    await page.waitForTimeout(600);
    console.log('search "kia":', await page.evaluate(() => [...document.querySelectorAll('.fr-fly li')].slice(0, 5).map((li) => li.textContent)));
    await shot('3-search-initials');
    await page.keyboard.press('Escape');
  }
  if (steps.has('debug')) {
    await page.click('.status-tool-btn[title="Debug"]');
    await shot('4-debug-dropup');
    // the credits: a link in the Debug drop-up, a modal
    await page.getByText('© Copyright and map data').click();
    await shot('5-credits');
    await page.keyboard.press('Escape');
  }
  if (steps.has('editor')) {
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__accra.idle(30000));
    await shot('6-editor');
  }
  if (steps.has('sky')) {
    // the Sky group (flight-sim's): its parts under it, the time of day moving the sun and bringing the night
    await store(() => window.__accra.editor.store.getState().select(['sky']));
    console.log('sky: its rows', await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.parentId === 'sky').map((e) => e.name).join(', ')));
    await shot('7-sky-properties');
    const at = async (t) => {
      await page.evaluate((v) => { const s = window.__accra.editor.store.getState(), e = s.entities.sky; s.pushHistory('Time of day'); s.updateEntity('sky', { data: { ...e.data, time: v } }); }, t);
      await page.waitForTimeout(1500);
      return page.evaluate(() => { const h = window.__accra.editor.host, d = (h.lighting?.sun ?? h.sky.sun).position.clone().normalize(); return { night: h.night(), el: +(Math.asin(d.y) * 57.3).toFixed(1), az: +(((Math.atan2(d.x, -d.z) * 57.3) + 360) % 360).toFixed(0) }; });
    };
    for (const t of [0.3, 0.5, 0.74, 0.95]) console.log(`  time ${t}:`, JSON.stringify(await at(t)));
    await shot('7b-sky-night');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 4; k++) s.undo(); });
    await page.waitForTimeout(1500);
    console.log('  undone: night', await page.evaluate(() => window.__accra.editor.host.night()));
  }
  if (steps.has('bridge')) {
    // the nearest built footbridge, clicked where it shows on the canvas
    const at = await page.evaluate(() => {
      const st = window.__accra.roads.structures;
      const c = document.getElementById('c').getBoundingClientRect();
      const camera = window.__accra.editor.host.camera;
      let best = null;
      for (const p of st.placed.values()) {
        if (!p.root || p.kind !== 'footbridge') continue;
        // the middle of its biggest mesh (the root is the site's reference point, not the deck)
        const m = p.root.children.filter((o) => o.geometry).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
        if (!m) continue;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const v = m.localToWorld(m.geometry.boundingSphere.center.clone()).project(camera);
        if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue;
        const d = camera.position.distanceTo(m.localToWorld(m.geometry.boundingSphere.center.clone()));
        if (!best || d < best.d) best = { id: p.id, d, x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height };
      }
      return best;
    });
    console.log('footbridge on screen:', at);
    if (at) {
      await page.mouse.click(at.x, at.y + 3);
      await page.waitForTimeout(400);
      console.log('selected:', await store(() => window.__accra.editor.store.getState().selectedIds));
      await page.keyboard.press('KeyM');
      await shot('8-footbridge-move');
      await page.mouse.click(at.x, at.y + 3, { button: 'right' });
      await page.waitForTimeout(400);
      console.log('menu rows:', await page.evaluate(() => [...document.querySelectorAll('.ctx-row')].map((r) => r.textContent.trim()).slice(0, 14)));
      await shot('8b-footbridge-menu');
      await page.keyboard.press('Escape');
    }
  }
  if (steps.has('block')) {
    // the block under the middle of the view: picked and isolated, its buildings opened
    const key = await page.evaluate(async () => {
      const s = window.__accra.editor.store.getState();
      s.setTool('blocks');
      const c = document.getElementById('c').getBoundingClientRect();
      const p = window.__accra.pick(c.left + c.width / 2, c.top + c.height * 0.6);
      if (!p) return null;
      const f = await fetch('/data/v1/manifest.json').then((r) => r.json());
      const [x0, y0] = f.frame.detail;
      const k = `${Math.floor((p.x - x0) / f.frame.chunk)},${Math.floor((p.y - y0) / f.frame.chunk)}`;
      s.setBlocks([k]);
      return k;
    });
    console.log('block:', key);
    await shot('9-block-picked');
    await page.keyboard.press('KeyI');
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('10-block-isolated');
    const n = await page.evaluate(async (k) => {
      const s = window.__accra.editor.store.getState();
      s.expandWorldPart(`block:${k}:buildings`);
      s.expandWorldPart(`block:${k}:plants`);
      await new Promise((r) => setTimeout(r, 2500));
      const e = window.__accra.editor.store.getState().entities;
      return { buildings: Object.values(e).filter((x) => x.kind === 'building').length, plants: Object.values(e).filter((x) => x.kind === 'plant').length };
    }, key);
    console.log('materialised:', n);
    // a building: selected, raised by five floors
    const b = await page.evaluate(() => {
      const s = window.__accra.editor.store.getState();
      const bs = Object.values(s.entities).filter((x) => x.kind === 'building');
      const e = bs[Math.floor(bs.length / 2)];
      if (!e) return null;
      s.select([e.id]);
      s.setTool('select');
      return e.id;
    });
    console.log('building:', b);
    await shot('11-building-selected');
    if (b) {
      await page.evaluate((id) => {
        const s = window.__accra.editor.store.getState();
        s.pushHistory('Floors');
        s.updateEntity(id, { data: { ...s.entities[id].data, floors: 9, roofColour: '#2f6fb0' } });
      }, b);
      await page.waitForTimeout(2500);
      await page.evaluate(() => window.__accra.idle(30000));
      await shot('12-building-raised');
      // frame the selection (F is the fly camera now)
      await page.evaluate(() => window.__gwmZoom.fitSelection());
      await page.waitForTimeout(4000);
      await page.evaluate(() => window.__accra.idle(30000));
      await shot('13-building-close');
      console.log('world edits:', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.blocks)));
    }
  }
  if (steps.has('plant')) {
    // a palm placed with the Place Plant tool where the view's lower middle meets the ground
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('place.plant'); });
    await page.evaluate(() => window.__accra.editor.host && 0);
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.78 }; });
    await page.evaluate(() => { /* the species the Assets panel would set */ });
    // (the Assets window: picked, then "Place in the city" puts the tool in hand with it and shuts the window)
    await page.evaluate(async () => (await import('/src/editor/frame/commands.ts')).run('assets'));
    await page.click('.fr-br [data-cat="Plants"]');
    await page.click('.asset-card[title^="Coconut palm"]');
    await page.click('.fr-br .fr-pri');
    // (the trees load after the city is flyable: wait for them, then plant)
    await page.waitForFunction(() => window.__accra.veg?.ready, null, { timeout: 60000, polling: 500 }).catch(() => console.log('  no vegetation'));
    await page.waitForTimeout(3000);
    console.log('veg before:', await page.evaluate(() => JSON.stringify(window.__accra.veg?.stats?.() ?? null).slice(0, 200)));
    await shot('14a-before-plant');
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(4000);
    console.log('veg after:', await page.evaluate(() => JSON.stringify(window.__accra.veg?.stats?.() ?? null).slice(0, 200)));
    await page.evaluate(() => window.__accra.idle(30000));
    const placed = await page.evaluate(() => {
      const s = window.__accra.editor.store.getState();
      const p = Object.values(s.entities).filter((e) => e.kind === 'plant' && e.data.placed);
      return { n: p.length, last: p[p.length - 1]?.data, edits: JSON.stringify(window.__accra.editor.host.worldEdits.data.blocks).slice(0, 300) };
    });
    console.log('placed plants:', placed);
    await shot('14-plant-placed');
  }
  if (steps.has('paint')) {
    // Paint Plants: a stroke across the lower middle of the view, then a Shift stroke back over half of it
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('paint.plant'); s.setBrush({ radius: 14, strength: 0.6 }); });
    const r = await page.evaluate(() => { const b = document.getElementById('c').getBoundingClientRect(); return { x0: b.left + b.width * 0.3, x1: b.left + b.width * 0.7, y: b.top + b.height * 0.75 }; });
    const count = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'plant' && e.data.placed).length);
    const before = await count();
    await page.mouse.move(r.x0, r.y);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(r.x0 + ((r.x1 - r.x0) * i) / 20, r.y); await page.waitForTimeout(30); }
    await page.mouse.up();
    await page.waitForTimeout(2500);
    const painted = await count();
    await shot('15a-painted');
    await page.keyboard.down('Shift');
    await page.mouse.move(r.x1, r.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(r.x1 - ((r.x1 - r.x0) * i) / 20, r.y); await page.waitForTimeout(30); }
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(2500);
    const erased = await count();
    console.log('paint: placed plants', before, '->', painted, 'after the stroke ->', erased, 'after Shift');
    await shot('15b-erased');
    await page.evaluate(() => window.__accra.editor.store.getState().undo());
    await page.waitForTimeout(1000);
    console.log('  undo the erase ->', await count());
  }
  if (steps.has('camera')) {
    // the pan camera tool: a plain left drag moves the camera and selects nothing
    const c0 = await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setCameraMode('pan'); const p = window.__accra.editor.host.camera.position; return [p.x, p.z]; });
    const b = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(b.x, b.y); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(b.x + i * 12, b.y + i * 6); await page.waitForTimeout(20); }
    await page.mouse.up();
    const c1 = await page.evaluate(() => { const p = window.__accra.editor.host.camera.position; return [p.x, p.z]; });
    console.log('pan camera tool: moved', Math.hypot(c1[0] - c0[0], c1[1] - c0[1]).toFixed(1), 'm, leftDrag', await page.evaluate(() => window.__accra.editor.host.nav.leftDrag),
      ', selected', await page.evaluate(() => window.__accra.editor.store.getState().selectedIds.length));
    await shot('15c-camera-tools');
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
  }
  if (steps.has('landmark')) {
    // Kotoka's Terminal 3: flown to, selected, turned a little, then put back with undo
    const id = await page.evaluate(async () => {
      const s = window.__accra.editor.store.getState();
      const e = Object.values(s.entities).find((x) => x.kind === 'landmark' && /Kotoka/.test(x.name));
      if (!e) return null;
      s.select([e.id]);
      s.setTool('rotate');
      return e.id;
    });
    console.log('landmark:', id);
    if (id) {
      // (the selection framed: Ctrl/⌘+Shift+0; F is Flatten since 16 Oct 2026)
      await page.keyboard.press('Control+Shift+Digit0');
      await page.waitForTimeout(5000);
      await page.evaluate(() => window.__accra.idle(60000));
      await shot('15-landmark-selected');
      await page.evaluate((lid) => {
        const s = window.__accra.editor.store.getState(), e = s.entities[lid];
        s.pushHistory('Turn');
        s.updateEntity(lid, { rotation: [0, e.rotation[1] + 0.35, 0], position: [e.position[0] + 60, e.position[1], e.position[2]] });
      }, id);
      await page.waitForTimeout(800);
      await shot('16-landmark-turned');
      console.log('placement:', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.landmarks)));
      await page.evaluate(() => window.__accra.editor.store.getState().undo());
      await page.waitForTimeout(800);
      await shot('17-landmark-undone');
      console.log('after undo:', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.landmarks)));
    }
  }
  if (steps.has('blocks')) {
    // the Blocks window: a block named and locked, its neighbour isolated (locked blocks are refused), the city veiled
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('select'); });
    // (G: B is Clay's paint brush, K the Dropped Kerb tool since 6 Nov 2026)
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(1500);
    const ok = await page.evaluate(() => !!document.querySelector('.blk-win'));
    const key = await page.evaluate(() => {
      const h = window.__accra.editor.host, c = h.camera.position, f = h.frame;
      return `${Math.floor((c.x - f.detail[0]) / f.chunk)},${Math.floor((-c.z - f.detail[1]) / f.chunk)}`;
    });
    const [ci, cj] = key.split(',').map(Number), other = `${ci + 1},${cj}`;
    await page.evaluate((k) => window.__accra.editor.store.getState().setBlocks([k]), other);
    await page.waitForTimeout(300);
    await page.fill('.blk-win .bm-name', 'Checked block');
    await page.press('.blk-win .bm-name', 'Enter');
    await page.click('.blk-win [aria-label^="Lock"]');
    await page.waitForTimeout(300);
    await shot('18-blocks-window');
    console.log('blocks window:', ok, 'named and locked', other, JSON.stringify(await page.evaluate((k) => window.__accra.editor.host.worldEdits.data.blocks[k], other)));
    await page.evaluate((k) => { const s = window.__accra.editor.store.getState(); s.isolate([k]); }, other);
    await page.waitForTimeout(300);
    console.log('  isolating the locked block ->', JSON.stringify(await page.evaluate(() => window.__accra.editor.store.getState().isolated)));
    await page.evaluate((k) => window.__accra.editor.store.getState().setBlocks([k]), key);
    await page.click('.blk-win [aria-label^="Isolate and edit"]');
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('19-isolated-veiled');
    console.log('  isolated', JSON.stringify(await page.evaluate(() => window.__accra.editor.store.getState().isolated)), 'veil',
      await page.evaluate(() => !!window.__accra.editor.host.scene.getObjectByName('editor_veil')));
    // put it back as it was: unlocked, unnamed, nothing isolated
    await page.evaluate((k) => { const h = window.__accra.editor.host; h.worldEdits.editBlock(k, (b) => { for (const p in b) delete b[p]; }); window.__accra.editor.store.getState().isolate([]); }, other);
    await page.waitForTimeout(1500);
  }
  if (steps.has('road')) {
    // Paint Road: a stroke across the view's lower middle; then its middle anchor dragged with the Road tool
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('spline.road'); });
    const r = await page.evaluate(() => { const c = document.getElementById('c').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
    await page.mouse.move(r.x + r.w * 0.3, r.y + r.h * 0.7);
    await page.mouse.down();
    for (let i = 1; i <= 24; i++) { await page.mouse.move(r.x + r.w * (0.3 + i * 0.016), r.y + r.h * (0.7 - i * 0.008 - Math.sin(i / 4) * 0.01)); await page.waitForTimeout(16); }
    await page.mouse.up();
    await page.waitForTimeout(2500);
    const road = await page.evaluate(() => {
      const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).filter((x) => x.kind === 'road').pop();
      const g = window.__accra.editor.host.drawnRoads;
      return e ? { id: e.id, points: e.data.points.length, meshes: g.group.children.length, owners: g.owners?.ids.length ?? 0 } : null;
    });
    console.log('painted road:', JSON.stringify(road));
    await shot('20-road-painted');
    if (road) {
      // its anchors: drag the middle one 40 px up the screen with the Road tool
      await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.select([id]); s.setTool('road.edit'); }, road.id);
      const a = await page.evaluate((id) => {
        const s = window.__accra.editor.store.getState(), e = s.entities[id], h = window.__accra.editor.host;
        const pts = e.data.points, k = Math.floor(pts.length / 2), p = pts[k];
        const x = p[0] + e.position[0], z = p[2] + e.position[2];
        const v = { x, y: h.terrain.heightAt(x, -z) + 2, z };
        const c = h.camera, r = document.getElementById('c').getBoundingClientRect();
        const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse), w = [v.x, v.y, v.z, 1];
        const e2 = m.elements, cx = e2[0] * w[0] + e2[4] * w[1] + e2[8] * w[2] + e2[12], cy = e2[1] * w[0] + e2[5] * w[1] + e2[9] * w[2] + e2[13], cw = e2[3] * w[0] + e2[7] * w[1] + e2[11] * w[2] + e2[15];
        return { k, before: p, sx: r.left + ((cx / cw + 1) / 2) * r.width, sy: r.top + ((1 - cy / cw) / 2) * r.height };
      }, road.id);
      await page.mouse.move(a.sx, a.sy);
      await page.mouse.down();
      for (let i = 1; i <= 8; i++) { await page.mouse.move(a.sx, a.sy - i * 5); await page.waitForTimeout(16); }
      await page.mouse.up();
      await page.waitForTimeout(2000);
      const after = await page.evaluate(([id, k]) => window.__accra.editor.store.getState().entities[id].data.points[k], [road.id, a.k]);
      console.log('  anchor', a.k, 'moved', JSON.stringify(a.before.map((v) => Math.round(v))), '->', JSON.stringify(after.map((v) => Math.round(v))));
      await shot('21-road-reshaped');
      console.log('  network:', JSON.stringify(await page.evaluate(() => { const g = window.__accra.editor.host.drawnRoads; return { meshes: g.group.children.length, tris: g.group.children.reduce((n, m) => n + (m.geometry?.index?.count ?? 0) / 3, 0) }; })));
      await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.removeEntities([id]); s.setTool('select'); }, road.id);
      await page.waitForTimeout(1500);
      console.log('  removed ->', await page.evaluate(() => window.__accra.editor.host.drawnRoads.group.children.length), 'meshes');
    }
  }
  if (steps.has('whitebox')) {
    await page.click('.statusbar button:has-text("White box")');
    await page.waitForTimeout(1500);
    await shot('22-white-box');
    console.log('white box:', await page.evaluate(() => window.__accra.editor.host.scene.children.filter((o) => o.material?.name === 'whitebox').length), 'objects plain');
    await page.click('.statusbar button:has-text("White box")');
    await page.waitForTimeout(500);
    console.log('  off:', await page.evaluate(() => window.__accra.editor.host.scene.children.filter((o) => o.material?.name === 'whitebox').length), 'objects plain');
  }
  if (steps.has('layers')) {
    // Layers' own buttons, clicked: the Sky row's eye, a structure's padlock, Duplicate and Delete in the action bar,
    // Group and Ungroup; and the armed tool's cursor
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('select'); });
    const row = (name) => page.locator('.hier-row', { has: page.locator('.hier-name', { hasText: new RegExp(`^${name}$`) }) }).first();
    // (a row's eye and padlock come with the pointer)
    await row('Sky').hover();
    await row('Sky').locator('button[title="Hide"]').click();
    const skyOff = await page.evaluate(() => !window.__accra.editor.host.sky.mesh.visible);
    await row('Sky').locator('button[title="Show"]').click();
    console.log('layers: sky eye hides the sky', skyOff, '-> shown again', await page.evaluate(() => window.__accra.editor.host.sky.mesh.visible));
    const sids = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'structure').slice(0, 2).map((e) => [e.id, e.name]));
    const n = async () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'structure').length);
    const n0 = await n();
    await page.evaluate((id) => document.querySelector(`.hier-row`) && window.__accra.editor.store.getState().select([id]), sids[0][0]);
    await page.click('.hier-action[aria-label="Duplicate"]');
    const n1 = await n();
    await page.click('.hier-action[aria-label="Delete"]');
    console.log('  Duplicate a structure:', n0, '->', n1, '; Delete the copy ->', await n());
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), sids[0][0]);
    // (the list draws only the rows in sight: brought there by its own button)
    await page.click('.hier-action[aria-label="Scroll to selected"]');
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    const r0 = row(sids[0][1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    await r0.hover();
    await r0.locator('button[title="Lock"]').click();
    console.log('  padlock: locked', await page.evaluate((id) => window.__accra.editor.store.getState().entities[id].locked, sids[0][0]));
    await r0.locator('button[title="Unlock"]').click();
    await page.evaluate((ids) => window.__accra.editor.store.getState().select(ids.map((x) => x[0])), sids);
    await page.click('.hier-action[aria-label="Group"]');
    await page.fill('.hier-name-input', 'Checked group');
    await page.press('.hier-name-input', 'Enter');
    const g = await page.evaluate(() => { const e = Object.values(window.__accra.editor.store.getState().entities).find((x) => x.name === 'Checked group'); return e ? { id: e.id, kids: Object.values(window.__accra.editor.store.getState().entities).filter((x) => x.parentId === e.id).length } : null; });
    await shot('23-layers-group');
    await page.click('.hier-action[aria-label="Ungroup"]');
    console.log('  Group:', JSON.stringify(g), '; Ungroup ->', await page.evaluate((id) => !!window.__accra.editor.store.getState().entities[id], g?.id));
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('road.edit'));
    await page.waitForTimeout(200);
    console.log('  cursor (Road tool):', (await page.evaluate(() => getComputedStyle(document.getElementById('c')).cursor)).slice(0, 30));
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
  }
  if (steps.has('sculpt')) {
    // Raise, dragged across the view's lower middle: one layer in Layers, the ground higher under it, undone
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('sculpt.raise'); s.setBrush({ radius: 70, strength: 2, falloff: 0.5 }); });
    const r = await page.evaluate(() => { const c = document.getElementById('c').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
    const at = await page.evaluate(([x, y]) => { const p = window.__accra.editor.host.pick(x, y); return p ? [p.x, -p.z, window.__accra.editor.host.terrain.heightAt(p.x, -p.z)] : null; }, [r.x + r.w * 0.5, r.y + r.h * 0.7]);
    await page.mouse.move(r.x + r.w * 0.45, r.y + r.h * 0.7);
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) { await page.mouse.move(r.x + r.w * (0.45 + i * 0.008), r.y + r.h * 0.7); await page.waitForTimeout(30); }
    await page.mouse.up();
    await page.waitForTimeout(2500);
    const after = await page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), at);
    const layers = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'terrain' && e.data.sculpt).map((e) => e.name));
    await shot('24-sculpted');
    console.log('sculpt: ground', at?.[2].toFixed(1), '->', after.toFixed(1), 'm; layers', JSON.stringify(layers),
      '; shader', await page.evaluate(() => window.__accra.editor.host.terrainR().material.defines.SCULPT));
    await page.evaluate(() => window.__accra.editor.store.getState().undo());
    await page.waitForTimeout(800);
    console.log('  undone ->', (await page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), at)).toFixed(1), 'm');
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
  }
  if (steps.has('build')) {
    // Place Building: a tower clicked into the view, stretched; then linked to a hand-built model, which follows it
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('place.building'); window.__accra.editor.tools.getState().set({ buildingCategory: 'tower' }); });
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.62 }; });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__accra.idle(30000));
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
    await shot('25-placed-tower');
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Stretch'); s.updateEntity(i, { scale: [2, 0.5, 1] }); }, id);
    await page.waitForTimeout(2500);
    console.log('build: placed', id, JSON.stringify(await page.evaluate(() => Object.values(window.__accra.editor.host.worldEdits.data.blocks).flatMap((b) => b.placed ?? []).map((p) => ({ cat: p.category, w: p.w, d: p.d, floors: p.floors })))));
    // a copy is a building of its own (its own record), not the same one twice
    await page.evaluate((i) => window.__accra.editor.store.getState().duplicateEntities([i]), id);
    await page.waitForTimeout(1500);
    console.log('  duplicated: records', JSON.stringify(await page.evaluate(() => Object.values(window.__accra.editor.host.worldEdits.data.blocks).flatMap((b) => b.placed ?? []).map((p) => p.id.slice(-6)))));
    await page.evaluate(() => window.__accra.editor.store.getState().undo());
    await page.waitForTimeout(1000);
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Link'); s.updateEntity(i, { data: { ...s.entities[i].data, model: 'landmark:su-tower' } }); }, id);
    await page.waitForTimeout(2500);
    console.log('  stands in for the SU Tower: model moved', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.landmarks['su-tower'])));
    await shot('26-placed-linked');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(1500);
    console.log('  undone: placed', await page.evaluate(() => Object.values(window.__accra.editor.host.worldEdits.data.blocks).flatMap((b) => b.placed ?? []).length));
  }
  if (steps.has('assets')) {
    // Place Asset: a water tower and Clay's roadside arrangement clicked into the view; the tower picked by a click,
    // moved, lifted, duplicated; then a placeholder standing in for a hand-built model, which follows it
    const ed = () => window.__accra.editor;
    const placed = () => page.evaluate(() => (window.__accra.editor.host.worldEdits.data.assets ?? []).map((a) => `${a.id.slice(-4)}:${a.asset}@${a.x.toFixed(0)},${a.y.toFixed(0)}+${a.dz}`));
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.62 }; });
    const before = await page.evaluate(() => window.__accra.stats());
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); window.__accra.editor.tools.getState().set({ assetId: 'proc/watertower' }); s.setTool('place.asset'); });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(1500);
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
    await page.evaluate(() => { window.__accra.editor.tools.getState().set({ assetId: 'group/roadside' }); });
    await page.mouse.click(c.x + 160, c.y + 40);
    await page.waitForTimeout(2000);
    await shot('27-assets-placed');
    const after = await page.evaluate(() => window.__accra.stats());
    console.log('assets: placed', JSON.stringify(await placed()), '| draws', before.calls, '->', after.calls, '| GPU MB', before.gpuMemMB.toFixed(1), '->', after.gpuMemMB.toFixed(1));
    // a click on the tower picks it (the middle of its box, on screen)
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); });
    const at = await page.evaluate(async (i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i];
      const r = host.canvas.getBoundingClientRect(), v = host.camera.position.clone().set(e.position[0], e.position[1] + 5, e.position[2]).project(host.camera);
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }, id);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(400);
    console.log('  click picks', await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]), '(placed', id + ')');
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Move'); s.updateEntity(i, { position: [e.position[0] + 30, e.position[1], e.position[2]], scale: [1.5, 2, 1.5], data: { ...e.data, dz: 4 } }); }, id);
    await page.waitForTimeout(1200);
    await page.evaluate((i) => window.__accra.editor.store.getState().duplicateEntities([i]), id);
    await page.waitForTimeout(1200);
    console.log('  moved, lifted, stretched, duplicated', JSON.stringify(await placed()));
    await shot('28-assets-moved');
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Stands in for'); s.updateEntity(i, { data: { ...s.entities[i].data, model: 'landmark:su-tower' } }); }, id);
    await page.waitForTimeout(2500);
    console.log('  stands in for the SU Tower: model', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.landmarks['su-tower'])));
    await shot('29-asset-placeholder');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 5; k++) s.undo(); s.setTool('select'); });
    await page.waitForTimeout(1500);
    console.log('  undone:', JSON.stringify(await placed()), '| SU Tower', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.landmarks['su-tower'] ?? null)));
    void ed;
  }
  if (steps.has('lines')) {
    // Power Line: a run clicked into the view, picked by a click on a pole, given more poles, taller timber ones, turned
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width * 0.42, y: r.top + r.height * 0.7 }; });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('place.powerline'); });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(1500);
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0] ?? Object.keys(window.__accra.editor.store.getState().entities).find((k) => k.startsWith('pwr:')));
    const rec = () => page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.powerLines ?? []));
    console.log('lines: placed', id, await rec(), '| draws', await page.evaluate(() => window.__accra.stats().calls));
    await shot('32-powerline');
    // a click on a pole picks the line
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); });
    const at = await page.evaluate((i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i], r = host.canvas.getBoundingClientRect();
      const v = host.camera.position.clone().set(e.position[0], e.position[1] + 6, e.position[2]).project(host.camera);
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }, id);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(400);
    console.log('  click on its middle pole picks', await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]));
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Line'); s.updateEntity(i, { rotation: [0, 0.6, 0], data: { ...e.data, poles: 9, interval: 32, height: 12, timber: true } }); }, id);
    await page.waitForTimeout(1200);
    console.log('  9 timber poles, 12 m, turned:', await rec());
    await shot('33-powerline-edited');
    // close up, from the street beside it
    const back = await page.evaluate(() => { const p = window.__accra.editor.host.camera.position; return [p.x, -p.z]; });
    await page.evaluate(async (i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i];
      host.cam.flyTo?.call(host.cam, host.cam.viewOf(e.position[0], -e.position[2], 0, 22, 70));
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    }, id);
    await shot('34-powerline-close');
    void back;
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(800);
    console.log('  undone:', await rec());
  }
  if (steps.has('bridges')) {
    // Clay's Bridge: one clicked into the view (its deck 14 m up), made a cable-stayed bridge 200 m long, picked by a click
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.6 }; });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('place.bridge'); });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(2500);
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
    const built = () => page.evaluate(() => { const d = window.__accra.editor.host.drawnRoads; return { mesh: !!d.bridges, tris: d.bridges ? d.bridges.geometry.index.count / 3 : 0, owners: d.bridgeOwners?.ids ?? [] }; });
    console.log('bridge: placed', id, JSON.stringify(await built()));
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Bridge'); s.updateEntity(i, { rotation: [0, 0.5, 0], data: { ...e.data, structure: 'cable-stayed', type: 'cable-stayed', length: 200 } }); }, id);
    await page.waitForTimeout(2500);
    console.log('  cable-stayed, 200 m:', JSON.stringify(await built()));
    await shot('35-bridge');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); });
    const at = await page.evaluate((i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i], r = host.canvas.getBoundingClientRect();
      const v = host.camera.position.clone().set(e.position[0], e.position[1], e.position[2]).project(host.camera);
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    }, id);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(400);
    console.log('  click on its deck picks', await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]));
    console.log('  saved with the roads:', await page.evaluate(() => JSON.parse(window.__accra.editor.snapshot()).roads.filter((r) => r.kind === 'bridge').map((r) => `${r.id}:${r.data.structure}`).join(',')));
    await page.evaluate(async (i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i];
      host.cam.flyTo(host.cam.viewOf(e.position[0], -e.position[2], 300, 40, 260));
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    }, id);
    await shot('36-bridge-close');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(1500);
    console.log('  undone:', JSON.stringify(await built()));
  }
  if (steps.has('tunnel')) {
    // Clay's Tunnel: one clicked into the view (its bore's middle 6 m up), then Carve: its cut, a sculpt layer
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.66 }; });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('place.tunnel'); });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(1500);
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
    const rec = () => page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.tunnels ?? []));
    console.log('tunnel: placed', id, await rec());
    const groundAt = () => page.evaluate((i) => { const { host, store } = window.__accra.editor, e = store.getState().entities[i]; return e ? +host.terrain.heightAt(e.position[0], -e.position[2]).toFixed(2) : null; }, id);
    // (sunk: its floor 7 m under the ground, as through a hill)
    await page.evaluate((i) => { const { host, store } = window.__accra.editor, s = store.getState(), e = s.entities[i]; s.pushHistory('Move'); s.updateEntity(i, { position: [e.position[0], host.terrain.heightAt(e.position[0], -e.position[2]) - 2, e.position[2]] }); }, id);
    await page.waitForTimeout(500);
    const before = await groundAt();
    // (the tool's bar, as an author would: the tunnel is selected and the Tunnel tool is out)
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(); s.select([i]); s.setTool('place.tunnel'); }, id);
    await page.waitForTimeout(400);
    await page.getByText('Carve Approach').click();
    await page.waitForTimeout(2500);
    console.log('  carved: ground under its middle', before, '->', await groundAt(), '| rows', JSON.stringify(await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'terrain' && e.data.sculpt).map((e) => e.name))));
    await page.evaluate(async (i) => {
      const { host, store } = window.__accra.editor, e = store.getState().entities[i];
      host.cam.flyTo(host.cam.viewOf(e.position[0], -e.position[2], 60, 35, 120));
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    }, id);
    await shot('37-tunnel');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(1500);
    console.log('  undone:', await rec(), '| ground', await groundAt());
  }
  if (steps.has('export')) {
    // Export GLB: an isolated block out as a file, then imported back (its saving to the project is refused here, so
    // the check writes nothing: Clay's session-only import), standing where it came from
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); s.setBlocks(['43,9']); s.isolate(['43,9']); });
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__accra.idle(30000));
    await page.locator('button.tool', { hasText: 'Files' }).click();
    // (the longest frame while it exports: its main-thread time)
    await page.evaluate(() => { window.__worst = 0; let last = performance.now(); const f = () => { const now = performance.now(); window.__worst = Math.max(window.__worst, now - last); last = now; if (!window.__stopWorst) requestAnimationFrame(f); }; window.__stopWorst = false; requestAnimationFrame(f); });
    const t0 = Date.now();
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByText('Export GLB', { exact: true }).click()]);
    const tookMs = Date.now() - t0;
    const worst = await page.evaluate(() => { window.__stopWorst = true; return window.__worst; });
    console.log('export: took', tookMs, 'ms, longest frame', worst.toFixed(0), 'ms');
    const file = join(out, dl.suggestedFilename());
    await dl.saveAs(file);
    const { readFile } = await import('node:fs/promises');
    const buf = await readFile(file), len = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
    console.log('export:', dl.suggestedFilename(), (buf.length / 1e6).toFixed(2), 'MB |', json.meshes?.length, 'meshes,', json.nodes?.length, 'nodes, extensions', JSON.stringify(json.extensionsUsed ?? []));
    // (refused with a 405, which the page reads as no dev server; counted out of the errors below)
    await page.route('**/__asset**', (r) => r.fulfill({ status: 405, body: 'not here' }));
    const nErr = errors.length;
    await page.evaluate(() => window.__accra.editor.store.getState().isolate([]));
    await page.waitForTimeout(1500);
    await page.setInputFiles('input[type=file][accept=".glb,.gltf"]', file);
    await page.waitForTimeout(4000);
    console.log('  imported back:', await page.evaluate(() => JSON.stringify((window.__accra.editor.host.worldEdits.data.assets ?? []).map((a) => ({ asset: a.asset, x: a.x, y: a.y, abs: a.abs, fit: a.fit })))));
    errors.splice(nErr, errors.filter((e, i) => i >= nErr && /status of 405/.test(e)).length);
    await shot('38-export-back');
    await page.unroute('**/__asset**');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(800);
  }
  if (steps.has('text')) {
    // Clay's Text: a sign clicked into the view, its words and look set, shown as a label; a click on it picks it
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.6 }; });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.isolate([]); s.select([]); s.setTool('place.text'); });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(800);
    const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
    await page.evaluate((i) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Text'); s.updateEntity(i, { data: { ...e.data, text: 'Kantamanto Gate', size: 2, colour: '#ffd34d', h: 12 } }); }, id);
    await page.waitForTimeout(1200);
    const shownLbl = await page.evaluate(() => [...document.querySelectorAll('#labels .lbl.tx')].filter((el) => el.style.display === 'block').map((el) => `${el.textContent} ${el.className} ${el.style.color}`));
    console.log('text: placed', id, '| shown as', JSON.stringify(shownLbl), '| saved', await page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.texts ?? [])));
    await shot('39-text');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); });
    const at = await page.evaluate(() => { const el = [...document.querySelectorAll('#labels .lbl.tx')].find((x) => x.style.display === 'block'); const b = el?.getBoundingClientRect(); return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; });
    if (at) { await page.mouse.click(at.x, at.y); await page.waitForTimeout(400); }
    console.log('  click on the label picks', await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]));
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.setTool('select'); });
    await page.waitForTimeout(800);
    console.log('  undone:', await page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.texts ?? [])));
  }
  if (steps.has('statusbar')) {
    // the status bar: its readouts as icons, the location pin's drop-up on hover, the Debug drop-up with the trees and
    // the copyright link, its modal
    const bar = async (name) => { await page.waitForTimeout(400); const b = await page.locator('.statusbar').boundingBox(); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 90, clip: { x: 0, y: b.y - 360, width: 1600, height: b.height + 360 } }); console.log('shot', name); };
    await page.evaluate(() => window.__accra.editor.setOpen(true));
    console.log('statusbar (editing):', await page.evaluate(() => [...document.querySelector('.statusbar').children].map((c) => (c.getAttribute('title') || c.className || c.tagName) + (c.textContent ? `[${c.textContent.trim().slice(0, 30)}]` : '')).join(' | ')));
    await page.click('.loc-pin button');
    await page.waitForTimeout(900);
    await bar('40-status-location');
    await page.mouse.move(800, 300);
    await page.click('.status-tool-btn[title="Debug"]');
    await bar('41-status-debug');
    await page.getByText('© Copyright and map data').click();
    await page.waitForTimeout(400);
    console.log('  copyright modal:', await page.evaluate(() => !!document.querySelector('.fr-credits')));
    await shot('42-copyright');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__accra.editor.setOpen(false));
    console.log('statusbar (playing):', await page.evaluate(() => [...document.querySelector('.statusbar').children].map((c) => (c.getAttribute('title') || c.className || c.tagName)).join(' | ')));
    await bar('43-status-play');
    await page.evaluate(() => window.__accra.editor.setOpen(true));
  }
  if (steps.has('layermenu')) {
    // a Layers row's right-click: View, Hide, Lock, Duplicate, Delete
    const row = page.locator('.hier-row', { hasText: 'Road structures' }).first();
    // (the list draws only the rows in sight: scrolled down until this one is)
    await page.locator('.hierarchy .hier-row').first().hover();
    for (let i = 0; i < 80 && !(await row.count()); i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(60); }
    await row.click({ button: 'right' });
    await page.waitForTimeout(400);
    console.log('layer menu:', await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], .ctx-item')].map((el) => `${el.textContent.trim()}${el.getAttribute('aria-disabled') === 'true' ? ' (off)' : ''}`).join(' · ')));
    await shot('44-layer-menu');
    const before = await page.evaluate(() => window.__accra.editor.host.camera.position.toArray().map((v) => Math.round(v)));
    await page.getByRole('menuitem', { name: /View/ }).click();
    await page.waitForTimeout(3000);
    console.log('  View flew the camera', JSON.stringify(before), '->', JSON.stringify(await page.evaluate(() => window.__accra.editor.host.camera.position.toArray().map((v) => Math.round(v)))));
  }
  if (steps.has('walls')) {
    // compound walls: a block isolated, a wall of the city picked by a click and made taller and blue; then a wall drawn
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); s.setBlocks(['43,9']); s.isolate(['43,9']); });
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__accra.idle(30000));
    // (the block's walls read, then the camera low over one of them)
    const w = await page.evaluate(async () => {
      const ext = await import('/src/editor/blockData.ts');
      const d = await ext.blockWalls('43,9');
      if (!d) return null;
      // the longest
      let bi = 0, bl = 0;
      for (let i = 0; i < d.n; i++) { let l = 0; for (let k = d.at[i]; k + 3 < d.at[i + 1]; k += 2) l += Math.hypot(d.pts[k + 2] - d.pts[k], d.pts[k + 3] - d.pts[k + 1]); if (l > bl) { bl = l; bi = i; } }
      const k = d.at[bi];
      return { n: d.n, i: bi, x: (d.pts[k] + d.pts[k + 2]) / 2, y: (d.pts[k + 1] + d.pts[k + 3]) / 2, h: d.h[bi], len: bl };
    });
    console.log('walls: block 43,9 has', w?.n, 'walls; the longest', w && `#${w.i} ${w.len.toFixed(0)} m, ${w.h} m high`);
    if (w) {
      await page.evaluate(async (q) => { const h = window.__accra.editor.host; h.cam.flyTo(h.cam.viewOf(q.x, q.y, 30, 60, 60)); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(30000); }, w);
      // a point of a wall the camera sees: a segment's middle whose picked surface is that wall
      const at = await page.evaluate(async () => {
        const h = window.__accra.editor.host, r = h.canvas.getBoundingClientRect(), d = await (await import('/src/editor/blockData.ts')).blockWalls('43,9');
        for (let i = 0; i < d.n; i++) for (let k = d.at[i]; k + 3 < d.at[i + 1]; k += 2) {
          const x = (d.pts[k] + d.pts[k + 2]) / 2, y = (d.pts[k + 1] + d.pts[k + 3]) / 2, g = h.terrain.heightAt(x, y);
          const v = h.camera.position.clone().set(x, g + d.h[i] * 0.5, -y).project(h.camera);
          if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue;
          const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height, p = h.pick(sx, sy);
          if (p && Math.hypot(p.x - x, -p.z - y) < 0.4 && p.y > g && p.y < g + d.h[i]) return { x: sx, y: sy, i };
        }
        return null;
      });
      if (!at) console.log('  no wall in sight');
      if (at) await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(600);
      const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
      console.log('  click picks', id, at ? `(wall ${at.i})` : '');
      if (id?.startsWith('wall:')) {
        await page.evaluate((i) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory('Wall'); s.updateEntity(i, { data: { ...e.data, h: 3.6, colour: '#2f6fb0' } }); }, id);
        await page.waitForTimeout(2500);
        console.log('  taller and blue:', await page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.blocks['43,9']?.walls)));
        await shot('45-wall-edited');
      }
      // a wall drawn: three points near it
      await page.evaluate(() => window.__accra.editor.store.getState().setTool('wall.draw'));
      const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      for (const [fx, fy] of [[0.3, 0.75], [0.5, 0.8], [0.7, 0.72]]) { await page.mouse.click(c.x + c.w * fx, c.y + c.h * fy); await page.waitForTimeout(250); }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2500);
      console.log('  drawn:', await page.evaluate(() => JSON.stringify(Object.values(window.__accra.editor.host.worldEdits.data.blocks).flatMap((b) => b.walls?.added ?? []).map((a) => ({ id: a.id.slice(-4), pts: a.pts.length, h: a.h, mat: a.mat })))));
      await shot('46-wall-drawn');
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.setTool('select'); });
      await page.waitForTimeout(1500);
      console.log('  undone:', await page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.blocks['43,9']?.walls ?? null)));
    }
    await page.evaluate(() => window.__accra.editor.store.getState().isolate([]));
  }
  if (steps.has('streets') || steps.has('roadedit')) {
    // a road picked with the select tool (any class, by its OSM way: the editor's road index), then a stretch of it
    // changed: wider, more lanes, reshaped; the ghost shows it; undone after, so nothing is saved
    // (from the check's own view over Makola, whatever the steps before it looked at)
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState(); s.isolate([]); s.select([]); s.setTool('select');
      const p = ed.host.frame.toLocal(5.5595, -0.2046), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x, o.y, 140, 40, -28);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
      await ed.roads.load();
    });
    const at = await page.evaluate(() => {
      const h = window.__accra.editor.host, idx = window.__accra.editor.roads, r = h.canvas.getBoundingClientRect();
      for (let gy = 0.35; gy < 0.95; gy += 0.03) for (let gx = 0.1; gx < 0.9; gx += 0.03) {
        const sx = r.left + r.width * gx, sy = r.top + r.height * gy, p = h.pick(sx, sy);
        if (!p) continue;
        if (p.y > h.terrain.heightAt(p.x, -p.z) + 1) continue;     // on the ground, not a roof
        const n = idx.nearest(p.x, -p.z, 0.5);
        if (n && n.w.cls <= 4 && idx.wayLength(n.w.id) > 80) return { x: sx, y: sy, what: `${n.w.name ?? 'road'} (way ${n.w.id})` };
      }
      return null;
    });
    if (!at) console.log('streets: no main road in sight');
    else {
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(500);
      const sel = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? `${e.kind} ${e.id} "${e.name}"` : null; });
      console.log(`streets: click on ${at.what} picks`, sel);
      await shot('47-street-picked');
      if (steps.has('roadedit')) {
        // (16 Oct 2026: the road's own Properties change it, the whole road or the stretch between nodes picked on it;
        // its nodes are dragged in the view: tools/editor/nodecheck.mjs --steps=roads checks those with the pointer)
        const r = await page.evaluate(async () => {
          const re = await import('/src/editor/roadEdit.ts'), s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]];
          re.patchScope(re.scopeFor(e), (b) => ({ ...b, width: 18, lanes: 4 }), 'Road width');
          await new Promise((res) => setTimeout(res, 300));
          return { edit: window.__accra.editor.host.cityEdits.data.roads.find((x) => x.way === e.data.way), nodes: re.roadIndex.hasNodes };
        });
        console.log('roadedit: the road', JSON.stringify(r.edit));
        // a node of it dragged 15 m to the side (an index with node ids only)
        const drag = r.nodes ? await page.evaluate(async () => {
          const re = await import('/src/editor/roadEdit.ts'), h = window.__accra.editor.host, s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]];
          const ns = re.nowNodes(e.data.way), k = Math.floor(ns.length / 2), a = ns[Math.max(0, k - 1)], b = ns[Math.min(ns.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const to = [ns[k].x - ((b.y - a.y) / l) * 15, ns[k].y + ((b.x - a.x) / l) * 15];
          const r = h.canvas.getBoundingClientRect(), V = h.camera.position.constructor;
          const scr = (px, py, up) => { const v = new V(px, h.terrain.heightAt(px, py) + up, -py).project(h.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
          return { from: scr(ns[k].x, ns[k].y, 0.6), to: scr(to[0], to[1], 0), k, id: ns[k].id };
        }) : null;
        if (drag) {
          await page.mouse.move(drag.from[0], drag.from[1]);
          await page.mouse.down();
          await page.mouse.move(drag.to[0], drag.to[1], { steps: 8 });
          await page.mouse.up();
          await page.waitForTimeout(400);
        }
        const after = await page.evaluate(() => {
          const h = window.__accra.editor.host, g = h.scene.getObjectByName('editor_road_ghosts');
          return { nodes: h.cityEdits.data.nodes ?? [], ghost: !!g?.visible, tris: (g?.geometry.index?.count ?? 0) / 3 };
        });
        console.log(`roadedit: ${drag ? `node ${drag.id} dragged: ${JSON.stringify(after.nodes)}` : 'no node ids in the index: no node dragged'}; ghost ${after.ghost ? 'shown' : 'NOT SHOWN'} (${after.tris} triangles)`);
        await shot('49-road-edited');
        // undone: the rows and the edits go, nothing is saved
        await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); for (let i = 0; i < 4; i++) s.undo(); await new Promise((r) => setTimeout(r, 300)); });
        console.log('roadedit: after undo, edits', await page.evaluate(() => { const c = window.__accra.editor.host.cityEdits.data; return c.roads.length + (c.nodes?.length ?? 0); }));
      }
    }
  }
  if (steps.has('water')) {
    // a pond drawn on Black Star Square with the Lake tool (clicks round it, Enter), then a river across it (River tool):
    // the ground inside at the water's level, its cells the water class; undone after (nothing saved)
    const ring = await page.evaluate(async () => {
      const ed = window.__accra.editor, h = ed.host, s = ed.store.getState();
      s.isolate([]); s.select([]);
      const p = h.frame.toLocal(5.5466, -0.1931), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x - 40, o.y - 260, 120, 10, -32);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      return { o, pts: Array.from({ length: 7 }, (_, i) => [o.x + Math.cos((i / 7) * 6.283) * 55, o.y + Math.sin((i / 7) * 6.283) * 38]) };
    });
    const scr = (q) => page.evaluate((pts) => {
      const h = window.__accra.editor.host, r = h.canvas.getBoundingClientRect(), V = h.camera.position.constructor;
      return pts.map(([x, y]) => { const v = new V(x, h.terrain.heightAt(x, y), -y).project(h.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
    }, q);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.water'));
    for (const [x, y] of await scr(ring.pts)) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    const lake = await page.evaluate(async (o) => {
      const ed = window.__accra.editor, h = ed.host, s = ed.store.getState();
      const e = Object.values(s.entities).find((x) => x.kind === 'water' && x.data.body);
      const paint = await h.groundPaint();
      return e && { id: e.id, level: e.data.level, ground: +h.terrain.heightAt(o.x, o.y).toFixed(2), cell: paint?.at(o.x, o.y), rows: Object.keys(s.entities).filter((k) => k.startsWith(e.id)).length };
    }, ring.o);
    console.log('water: lake', JSON.stringify(lake));
    await shot('50-lake');
    const line = [[ring.o.x - 150, ring.o.y + 60], [ring.o.x - 40, ring.o.y + 20], [ring.o.x + 60, ring.o.y - 10], [ring.o.x + 160, ring.o.y - 70]];
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('spline.river'));
    for (const [x, y] of await scr(line)) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    const river = await page.evaluate(() => {
      const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((x) => x.kind === 'water' && x.data.shape === 'river');
      return e && { level: e.data.level, level1: e.data.level1, width: e.data.width, bed: Object.keys(s.entities[`${e.id}:bed`]?.data.tiles ?? {}) };
    });
    console.log('water: river', JSON.stringify(river));
    await shot('51-river');
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.undo(); s.undo(); await new Promise((r) => setTimeout(r, 1500)); });
    console.log('water: after undo', await page.evaluate(async (o) => {
      const h = window.__accra.editor.host, paint = await h.groundPaint();
      return JSON.stringify({ rows: Object.values(window.__accra.editor.store.getState().entities).filter((x) => x.kind === 'water').length, cell: paint?.at(o.x, o.y), ground: +h.terrain.heightAt(o.x, o.y).toFixed(2) });
    }, ring.o));
  }
  if (steps.has('vegarea')) {
    // a palm grove drawn by clicks on the open ground east of Black Star Square: its blocks get its planting, the
    // vegetation scatters it; undone after
    const area = await page.evaluate(async () => {
      const ed = window.__accra.editor, h = ed.host, s = ed.store.getState();
      s.isolate([]); s.select([]);
      const p = h.frame.toLocal(5.5475, -0.1885), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x - 30, o.y - 230, 90, 10, -28);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      return { o, pts: [[o.x - 60, o.y - 40], [o.x + 70, o.y - 50], [o.x + 80, o.y + 40], [o.x - 50, o.y + 55]] };
    });
    const scr = await page.evaluate((pts) => {
      const h = window.__accra.editor.host, r = h.canvas.getBoundingClientRect(), V = h.camera.position.constructor;
      return pts.map(([x, y]) => { const v = new V(x, h.terrain.heightAt(x, y), -y).project(h.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
    }, area.pts);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.vegetation'));
    for (const [x, y] of scr) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    // the palm grove preset
    await page.getByRole('button', { name: 'Palm grove' }).click();
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.__accra.idle(30000));
    const got = await page.evaluate(() => {
      const h = window.__accra.editor.host, b = h.worldEdits.data.blocks;
      return Object.entries(b).filter(([, x]) => x.plants?.areas?.length).map(([k, x]) => `${k}: ${x.plants.areas.map((a) => `${a.density}/ha, mask ${a.mask.length} chars`).join('; ')}`);
    });
    console.log('vegarea: blocks', JSON.stringify(got));
    await shot('52-planted-area');
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.undo(); s.undo(); await new Promise((r) => setTimeout(r, 1000)); });
    console.log('vegarea: after undo', await page.evaluate(() => Object.values(window.__accra.editor.host.worldEdits.data.blocks).filter((x) => x.plants?.areas?.length).length));
  }
  if (steps.has('settlement')) {
    // a settlement of compound houses drawn by clicks on open ground south of Kotoka's runway end, then bungalows behind
    // walls; its buildings in the blocks; undone after
    const area = await page.evaluate(async () => {
      const ed = window.__accra.editor, h = ed.host, s = ed.store.getState();
      s.isolate([]); s.select([]);
      const p = h.frame.toLocal(5.5475, -0.1885), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x - 30, o.y - 240, 110, 10, -30);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      return { o, pts: [[o.x - 70, o.y - 45], [o.x + 80, o.y - 55], [o.x + 90, o.y + 45], [o.x - 60, o.y + 60]] };
    });
    const scr = await page.evaluate((pts) => {
      const h = window.__accra.editor.host, r = h.canvas.getBoundingClientRect(), V = h.camera.position.constructor;
      return pts.map(([x, y]) => { const v = new V(x, h.terrain.heightAt(x, y), -y).project(h.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
    }, area.pts);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.settlement'));
    for (const [x, y] of scr) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(5000);
    await page.evaluate(() => window.__accra.idle(30000));
    const count = () => page.evaluate(() => {
      const b = Object.values(window.__accra.editor.host.worldEdits.data.blocks);
      return { buildings: b.reduce((a, x) => a + (x.placed?.filter((p) => p.settlement).length ?? 0), 0), walls: b.reduce((a, x) => a + (x.walls?.added?.filter((w) => w.settlement).length ?? 0), 0) };
    });
    console.log('settlement: compound houses', JSON.stringify(await count()));
    await shot('53-settlement-compound');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((x) => x.kind === 'settlement' && x.data.settlement); s.pushHistory('Settlement style'); s.updateEntity(e.id, { data: { ...e.data, style: 'bungalow', plot: [28, 30], lane: 8, built: 0.9, floors: [1, 1], walls: true } }); });
    await page.waitForTimeout(5000);
    await page.evaluate(() => window.__accra.idle(30000));
    console.log('settlement: bungalows', JSON.stringify(await count()));
    await shot('54-settlement-bungalows');
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.undo(); s.undo(); await new Promise((r) => setTimeout(r, 1500)); });
    console.log('settlement: after undo', JSON.stringify(await count()));
  }
  if (steps.has('aquatic')) {
    // a fishing beach drawn by clicks over the sand and the sea at Jamestown: canoes drawn up and afloat, smokers,
    // umbrellas (placed assets the zone owns); undone after
    const area = await page.evaluate(async () => {
      const ed = window.__accra.editor, h = ed.host, s = ed.store.getState();
      s.isolate([]); s.select([]);
      // the shore below Jamestown: find the waterline going south from the old town
      const p = h.frame.toLocal(5.5345, -0.2115), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      let y = o.y;
      while (y > o.y - 600 && h.terrain.heightAt(o.x, y) > 0.2) y -= 4;
      const c = { x: o.x, y };
      window.__accra.look(c.x - 20, c.y + 170, 75, 190, -28);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      return { c, pts: [[c.x - 90, c.y + 45], [c.x + 90, c.y + 45], [c.x + 90, c.y - 70], [c.x - 90, c.y - 70]] };
    });
    const scr = await page.evaluate((pts) => {
      const h = window.__accra.editor.host, r = h.canvas.getBoundingClientRect(), V = h.camera.position.constructor;
      return pts.map(([x, y]) => { const v = new V(x, Math.max(0, h.terrain.heightAt(x, y)), -y).project(h.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
    }, area.pts);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.aquatic'));
    for (const [x, y] of scr) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.__accra.idle(30000));
    const got = await page.evaluate(() => {
      const a = window.__accra.editor.host.worldEdits.data.assets ?? [];
      const z = a.filter((p) => p.zone);
      return { canoesUp: z.filter((p) => p.asset.startsWith('accra/canoe') && !p.float).length, afloat: z.filter((p) => p.float).length, smokers: z.filter((p) => p.asset === 'accra/fish-smoker').length, umbrellas: z.filter((p) => p.asset.startsWith('accra/umbrella')).length };
    });
    console.log('aquatic: placed', JSON.stringify(got), '| smoke', await page.evaluate(() => (window.__accra.editor.host.worldEdits.data.fx ?? []).filter((f) => f.zone).length));
    await shot('55-fishing-beach');
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.undo(); await new Promise((r) => setTimeout(r, 1500)); });
    console.log('aquatic: after undo', await page.evaluate(() => (window.__accra.editor.host.worldEdits.data.assets ?? []).filter((p) => p.zone).length));
  }
  if (steps.has('weather')) {
    // a thunderstorm over Makola at street height (rain round the camera, the street wet, a flash now and then), then
    // the harmattan; back to clear after
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState();
      s.isolate([]); s.select(['weather']);
      const p = ed.host.frame.toLocal(5.5498, -0.2105), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x, o.y, 6, 60, -4);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    });
    const setW = (preset) => page.evaluate(async (pr) => {
      const st = window.__accra.editor.store, e = st.getState().entities.weather;
      st.getState().pushHistory('Weather');
      st.getState().updateEntity('weather', { data: { ...e.data, preset: pr } });
      await new Promise((r) => setTimeout(r, 400));
      const w = window.__accra.editor.host.weather();
      return { state: w.state, drawing: w.drawing };
    }, preset);
    console.log('weather: storm', JSON.stringify(await setW('storm')));
    // (the wet comes on over a minute: hurried here)
    await page.evaluate(() => { window.__accra.editor.host.shared.uWet.value = 0.9; });
    await page.waitForTimeout(3500);
    await shot('56-weather-storm');
    console.log('weather: harmattan', JSON.stringify(await setW('harmattan')));
    await page.evaluate(() => { window.__accra.editor.host.shared.uWet.value = 0; });
    // (the sky is baked again after its last change: a second or so)
    await page.waitForTimeout(3500);
    await shot('57-weather-harmattan');
    console.log('weather: clear', JSON.stringify(await setW('clear')));
  }
  if (steps.has('fx')) {
    // effects put down with the Effect tool across Black Star Square, one of each kind, then removed
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState();
      s.isolate([]); s.select([]);
      const p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x, o.y, 9, 50, -6);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      s.setTool('place.fx');
    });
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const kinds = ['smoke', 'burning', 'fire', 'dust', 'spray', 'steam'];
    for (let i = 0; i < kinds.length; i++) { await page.mouse.click(c.x + c.w * (0.22 + i * 0.11), c.y + c.h * (0.7 + (i % 2) * 0.05)); await page.waitForTimeout(250); }
    const made = await page.evaluate(async (ks) => {
      const st = window.__accra.editor.store, s = st.getState(), rows = Object.values(s.entities).filter((e) => e.kind === 'fx' && e.id !== 'g:fx');
      rows.forEach((e, i) => { st.getState().pushHistory('Effect kind'); st.getState().updateEntity(e.id, { data: { ...e.data, kind: ks[i % ks.length], ...(ks[i % ks.length] === 'burning' ? { size: 1.4 } : {}) } }); });
      st.getState().setTool('select');
      st.getState().select([]);
      await new Promise((r) => setTimeout(r, 2500));
      const f = await window.__accra.editor.host.fx();
      return { rows: rows.length, saved: (window.__accra.editor.host.worldEdits.data.fx ?? []).map((x) => x.kind).join(','), particles: f.particles };
    }, kinds);
    console.log('fx: made', JSON.stringify(made));
    await page.waitForTimeout(3000);
    await shot('58-fx');
    // at dusk: the fire glows, the smoke darkens
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(), e = s.entities.sky; s.pushHistory('Time of day'); s.updateEntity('sky', { data: { ...e.data, time: 0.79 } }); await new Promise((r) => setTimeout(r, 2500)); });
    await shot('59-fx-dusk');
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 13; k++) s.undo(); await new Promise((r) => setTimeout(r, 1500)); });
    console.log('fx: after undo', await page.evaluate(async () => ({ rows: Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'fx' && e.id !== 'g:fx').length, particles: (await window.__accra.editor.host.fx()).particles })));
  }
  if (steps.has('sound')) {
    // the surf and a crowd put down with the Sound tool on Black Star Square, heard (the audio context woken by a
    // click), then a storm's rain over them; undone after
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState();
      s.isolate([]); s.select([]);
      const p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x, o.y, 9, 50, -6);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    });
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    for (const [id, fx] of [['ocean', 0.4], ['crowd', 0.6]]) {
      await page.evaluate((v) => { window.__accra.editor.tools.getState().set({ soundId: v }); window.__accra.editor.store.getState().setTool('place.sound'); }, id);
      await page.mouse.click(c.x + c.w * fx, c.y + c.h * 0.72);
      await page.waitForTimeout(400);
    }
    const heard = async () => page.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 1500));
      const a = window.__accra.editor.host.ambience;
      return { playing: a?.playing ?? null, context: a?.ctx?.state ?? null, saved: (window.__accra.editor.host.worldEdits.data.sounds ?? []).map((x) => x.sourceId).join(',') };
    });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((x) => x.kind === 'sound' && x.id !== 'g:sounds'); s.setTool('select'); s.select([e.id]); });
    console.log('sound: placed and heard', JSON.stringify(await heard()));
    await shot('60-sound');
    await page.evaluate(() => { const st = window.__accra.editor.store, e = st.getState().entities.weather; st.getState().pushHistory('Weather'); st.getState().updateEntity('weather', { data: { ...e.data, preset: 'rain' } }); });
    console.log('sound: in the rain', JSON.stringify(await heard()));
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 3; k++) s.undo(); s.select([]); await new Promise((r) => setTimeout(r, 1500)); });
    console.log('sound: after undo', JSON.stringify(await heard()));
  }
  if (steps.has('ground') || steps.has('reload')) {
    // Paint Ground: concrete across the middle of the view (and, for the reload step, an asset), Shift erases part of it
    const c = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await page.evaluate(async () => {
      const s = window.__accra.editor.store.getState();
      s.isolate([]); s.select([]);
      window.__accra.editor.tools.getState().set({ paintClass: 8 });
      s.setBrush({ radius: 60, strength: 1, falloff: 0.5 });
      s.setTool('paint.texture');
      await window.__accra.editor.host.groundPaint();
    });
    await page.waitForTimeout(1500);
    const mid = await page.evaluate(([x, y]) => { const p = window.__accra.editor.host.pick(x, y); return p ? [p.x, -p.z] : null; }, [c.x + c.w * 0.5, c.y + c.h * 0.62]);
    const cell = () => page.evaluate(async ([x, y]) => (await window.__accra.editor.host.groundPaint())?.at(x, y) ?? null, mid);
    const before = await cell();
    await page.mouse.move(c.x + c.w * 0.4, c.y + c.h * 0.62);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(c.x + c.w * (0.4 + i * 0.01), c.y + c.h * 0.62); await page.waitForTimeout(30); }
    await page.mouse.up();
    await page.waitForTimeout(800);
    await shot('30-ground-painted');
    const painted = await cell();
    const rows = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'paint').map((e) => `${e.name}:${Object.keys(e.data.tiles).join('+')}`));
    console.log('ground: cell under the middle', JSON.stringify(before), '->', JSON.stringify(painted), '(class in the low nibble, painted class << 4 | strength)', '| rows', JSON.stringify(await rows()),
      '| shader PAINT', await page.evaluate(() => window.__accra.editor.host.terrainR().material.defines.PAINT));
    await page.keyboard.down('Shift');
    await page.mouse.move(c.x + c.w * 0.48, c.y + c.h * 0.62);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(c.x + c.w * (0.48 + i * 0.01), c.y + c.h * 0.62); await page.waitForTimeout(30); }
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(800);
    console.log('  Shift erases ->', JSON.stringify(await cell()), '| rows', JSON.stringify(await rows()));
    if (steps.has('reload')) {
      // the world as Save would write it, into this browser's copy (a static build reads it: the dev server reads the file)
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); window.__accra.editor.tools.getState().set({ assetId: 'proc/watertower' }); s.setTool('place.asset'); });
      await page.mouse.click(c.x + c.w * 0.5, c.y + c.h * 0.62);
      await page.waitForTimeout(1500);
      const snap = await page.evaluate(() => window.__accra.editor.snapshot());
      const j = JSON.parse(snap);
      console.log('  saved:', 'paint layers', j.paint?.layers.length ?? 0, '| assets', j.assets?.length ?? 0);
      const p2 = await browser.newPage({ viewport: { width: 1600, height: 960 } });
      p2.on('pageerror', (e) => { errors.push(e.message); console.error('  page error (reload):', e.message); });
      p2.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error (reload):', m.text().slice(0, 300)); } });
      await p2.addInitScript((v) => { try { localStorage.setItem('accra.worldEdits', v); } catch { /* */ } }, snap.replace(/"savedAt": \d+/, `"savedAt": ${Date.now() + 3600e3}`));
      await p2.goto(`${base}?q=${args.q ?? 'high'}#@${pose}`);
      await p2.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
      await p2.evaluate(() => window.__accra.idle(90000));
      await p2.waitForTimeout(3000);
      const back = await p2.evaluate(async ([x, y]) => {
        const h = window.__accra.editor.host, gp = await h.groundPaint(), a = await h.placedAssets();
        return { cell: gp?.at(x, y) ?? null, assets: a.count, paint: h.terrainR().material.defines.PAINT };
      }, mid);
      console.log('  reloaded from the saved copy:', JSON.stringify(back));
      await p2.screenshot({ path: join(out, '31-ground-reloaded.jpg'), type: 'jpeg', quality: 85 });
      await p2.close();
    }
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 3; k++) s.undo(); s.setTool('select'); });
    await page.waitForTimeout(800);
    console.log('  undone ->', JSON.stringify(await cell()), '| rows', JSON.stringify(await rows()));
  }
} finally {
  await browser.close();
  console.log(errors.length ? `${errors.length} console errors` : 'no console errors');
}
