// The engine's packs in a project of somebody's (src/data/packs.ts), the whole way as they would do it: a new project, a pack switched on in
// Settings, its things set and saved, the project closed and opened again, exported for the web, and the game opened from a plain web server
// with none of Clay running. And with the pack off again: nothing of it fetched, nothing of it in the game.
//   node tools/host/packscheck.mjs [--build] [--only=sky] [--q=low,high] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) {
  execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
  for (const f of ['host', 'player']) execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', `tools/vite.${f}.config.ts`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
const KEY = 'e'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms)), PRESETS = (args.q ?? 'low,high').split(',');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await wait(50); } return false; };
const near = (a, b, by = 0.02) => Math.abs(a - b) <= by;

/** what each pack is tried with: its code's files in the player, those of them the editor's page has under the same names, what is set in the editor, what a world must say after, what the editor and the game must have */
const PACKS = {
  sky: {
    name: 'Sky and weather', code: /^(sky|lighting|volumetricSky)-/, big: /^(lighting|volumetricSky)-/, rows: ['skyBackdrop', 'clouds', 'weather', 'moon', 'stars'],
    async set(page) { await page.evaluate(() => { const s = window.__accra.editor.store.getState(); for (const [id, d] of [['weather', { preset: 'rain' }], ['sky', { time: 0.7 }]]) s.updateEntity(id, { data: { ...s.entities[id].data, ...d } }); }); },
    saved: (w) => w.settings.weather?.preset === 'rain' && near(w.settings.weather.rain, 0.55) && near(w.settings.clouds?.coverage ?? -1, 0.93) && w.settings.sky?.look === 'stormyEvening',
    inEditor: (page) => page.evaluate(() => { const h = window.__accra.editor.host; return { rain: h.weather().state.rain, light: !!h.lighting, cover: h.lighting?.vsky?.system.state?.cloud.shape.coverage ?? null }; }),
    inGame: (g) => g.evaluate(() => { const o = window.__clay.sky(); return o && { rain: o.weather().state.rain, light: !!o.lighting, cover: o.lighting?.vsky?.system.state?.cloud.shape.coverage ?? null }; }),
    right: (s, q) => s && near(s.rain, 0.55) && s.light === (q === 'high' || q === 'ultra') && (s.cover === null) === !s.light && (s.cover === null || near(s.cover, 0.93)),
  },
  water: {
    name: 'Water', code: /^(water|openSea|fountain|gpuocean)-/, big: /^(fountain|gpuocean)-/, rows: ['openSea', 'group:lakes', 'g:rivers', 'g:waterfeatures'],
    // (as somebody would: each drawn or put down with its own tool on the floor, then changed)
    async set(page) {
      const tool = (t) => page.evaluate((t) => window.__accra.editor.store.getState().setTool(t), t), draw = async (t, at) => { await tool(t); for (const [x, y] of at) { await page.mouse.move(x, y); await page.mouse.click(x, y); await wait(120); } if (at.length > 1) await page.keyboard.press('Enter'); await wait(250); };
      await page.evaluate(() => window.__accra.editor.host.cam.set({ x: 0, y: 60, z: 40, yaw: 0, pitch: -1 })); await wait(400);
      await draw('place.water', [[420, 560], [560, 540], [600, 660], [440, 680]]); await draw('spline.river', [[420, 260], [600, 300], [800, 250]]); await draw('place.waterfeature', [[800, 520]]); await tool('select');
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(), l = Object.values(s.entities).find((e) => e.data.lake); if (!l) throw new Error('no lake was drawn'); s.updateEntity(l.id, { data: { ...l.data, level: -0.4, depth: 3.5 } }); s.updateEntity('openSea', { data: { ...s.entities.openSea.data, on: true, level: -1.5 } }); });
    },
    saved: (w) => w.water?.length === 1 && w.water[0].pts.length === 4 && w.water[0].level === -0.4 && w.water[0].own.depth === 3.5 && w.rivers?.length === 1 && w.rivers[0].nodes.length === 3 && w.waterFeatures?.length === 1 && w.settings.openSea?.on === true && w.settings.openSea.level === -1.5,
    inEditor: (page) => page.evaluate(() => WATER(window.__accra.editor.host.scene)), inGame: (g) => g.evaluate(() => WATER(window.__clay.scene)),
    right: (s, q) => s && s.lakes === 1 && s.sea && (q === 'high' || q === 'ultra' ? s.rivers === 0 && s.real : s.rivers === 1 && s.basins && !s.real),
  },
  plants: {
    name: 'Trees and plants', code: /^(plants|vegetation|veg|vegTex|accra_trees|accra_veg|eden|ownKinds)[.-]/, big: /^(vegetation|accra_trees|ownKinds)[.-]/, rows: ['g:placed-plants', 'g:own-trees'],
    // (a palm put down, a patch of trees painted, and a tree made from the ready oak, its seed and height changed)
    async set(page) {
      const S = (f, a) => page.evaluate(f, a);
      await S(() => window.__accra.editor.host.cam.set({ x: 0, y: 40, z: 60, yaw: 0, pitch: -0.7 })); await wait(400);
      await S(() => window.__accra.editor.store.getState().setTool('place.plant')); await page.locator('.to-field select').first().selectOption({ label: 'Coconut palm' }); await page.mouse.click(520, 420); await wait(300);
      await S(() => window.__accra.editor.store.getState().setTool('paint.plant')); await page.locator('.to-field select').first().selectOption({ label: 'Mixed trees' });
      await page.mouse.move(800, 420); await page.mouse.down(); await page.mouse.move(900, 440, { steps: 6 }); await page.mouse.up(); await S(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select(['g:own-trees']); });
      await page.getByRole('button', { name: 'From oak' }).click(); await until(() => S(() => Object.values(window.__accra.editor.store.getState().entities).some((e) => e.id.startsWith('tree:'))));
      await S(() => { const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((e) => e.id.startsWith('tree:')); s.updateEntity(e.id, { data: { ...e.data, metres: 9, opts: { ...e.data.opts, seed: 4321 } } }); });
    },
    saved: (w) => { const a = Object.values(w.blocks).flatMap((b) => b.plants?.added ?? []); return w.trees?.length === 1 && w.trees[0].opts.seed === 4321 && w.trees[0].metres === 9 && a.some((p) => p.sp === 6) && a.some((p) => p.tree === `own:${w.trees[0].id}`) && a.filter((p) => p.tree && !p.tree.startsWith('own:')).length > 2; },
    inEditor: (page) => page.evaluate(() => PLANTS(window.__accra.editor.host.veg(), window.__accra.editor.host.scene)), inGame: (g) => g.evaluate(() => PLANTS(window.__clay.plants()?.veg, window.__clay.scene)),
    right: (s, q) => !!s && s.ready && s.chunks >= 1 && s.own > 0 && (q === 'low' || s.drawn > 0),
  },
  cars: {
    name: 'Cars', code: /^(cars|life|sim[.-]worker|accra_sim)[.-]/, big: /^(life|accra_sim)[.-]/, rows: ['g:own-cars', 'g:own-roads', 'traffic'],
    // (a road drawn, one across it, a footway, other lines and a wider corner set on the first, a red pickup put down away from both, and the roads filled fuller)
    async set(page) {
      const S = (f, a) => page.evaluate(f, a), arm = (t) => S((t) => window.__accra.editor.store.getState().setTool(t), t);
      await S(() => window.__accra.editor.host.cam.set({ x: 0, y: 90, z: 100, yaw: 0, pitch: -0.75 })); await wait(400);
      for (const l of [[[300, 400], [1000, 400]], [[640, 250], [640, 640]]]) { await arm('carroad.draw'); for (const [x, y] of l) { await page.mouse.click(x, y); await wait(350); } await page.keyboard.press('Enter'); await wait(300); }
      await arm('place.car'); await page.mouse.click(820, 520); await wait(300); await arm('select');
      await S(() => { const s = window.__accra.editor.store.getState(), of = (k) => Object.values(s.entities).find((e) => e.id.startsWith(k)), c = of('car:'), t = of('traffic'); s.updateEntity(c.id, { data: { ...c.data, car: 'pickup', colour: '#8a1c1c' } }); s.updateEntity(t.id, { data: { ...t.data, perKm: 30 } });
        const r = of('road:'); s.updateEntity(r.id, { data: { ...r.data, look: { material: 'concrete' }, sides: { l: { on: { curb: true, footway: true }, footway: { w: 2 } }, r: { on: { curb: true, footway: true }, footway: { w: 2 } } }, lines: { centre: 'solid', edges: true }, corner: 9 } }); });
      // (and what a road is, in Properties: each of its tabs, and its middle line taken off the second one there)
      const pick = (k) => S((k) => { const s = window.__accra.editor.store.getState(); s.select([Object.keys(s.entities).filter((e) => e.startsWith('road:'))[k]]); }, k);
      await pick(0); for (const t of ['Surface', 'Sides', 'Markings', 'Road']) { await page.getByRole('tab', { name: t, exact: true }).click(); await wait(200); await shot(page, `cars-pane-${t.toLowerCase()}`); }
      await pick(1); await page.getByRole('tab', { name: 'Markings', exact: true }).click(); await page.locator('select', { has: page.locator('option', { hasText: 'Two solid lines' }) }).first().selectOption({ label: 'None' }); await S(() => window.__accra.editor.store.getState().select([]));
    },
    saved: (w) => w.cars?.length === 1 && w.cars[0].kind === 'pickup' && w.cars[0].colour === '#8a1c1c' && w.paths?.added?.length === 2 && w.paths.added.some((r) => r.lines?.centre === 'none') && w.settings.traffic?.perKm === 30 && ((r) => r.look.material === 'concrete' && r.sides.l.footway.w === 2 && r.lines.centre === 'solid' && r.corner === 9)(w.paths.added.find((r) => r.look) ?? { look: {}, sides: { l: { footway: {} } }, lines: {} }),
    inEditor: (page) => page.evaluate(() => CARS(window.__accra.editor.host.life(), window.__accra.editor.host.scene)), inGame: (g) => g.evaluate(() => CARS(window.__clay.cars()?.life, window.__clay.scene)),
    // (the roads are seen: their surface, their kerbs and footways, their paint)
    right: (s) => !!s && s.ready && s.vehicles >= 4 && s.flat > 100 && s.kerbs > 200 && s.paint > 50,
  },
  people: {
    name: 'People', code: /^(people|accra_crowd|accra_human|rigWorker)[.-]/, big: /^(accra_human|accra_ladder)[.-]/, rows: ['g:own-people', 'g:own-walks', 'humans'], without: () => !existsSync(join(ROOT, 'public/people/own/human/human.json')) && 'the people\'s files are not in this copy (tools/human/ownpack.mjs makes them)',
    // (a path drawn with six on it, an older man put down and sat, Adam's window opened, a character made there, and placed)
    async set(page) {
      const S = (f, a) => page.evaluate(f, a), arm = (t) => S((t) => window.__accra.editor.store.getState().setTool(t), t);
      await S(() => window.__accra.editor.host.cam.set({ x: 0, y: 14, z: 20, yaw: 0, pitch: -0.7 })); await wait(400);
      await arm('peoplepath.draw'); for (const [x, y] of [[420, 420], [900, 420]]) { await page.mouse.click(x, y); await wait(350); } await page.keyboard.press('Enter'); await wait(300);
      await arm('place.person'); await page.mouse.click(600, 560); await wait(300); await page.mouse.click(760, 560); await wait(300); await arm('select');
      await S(() => { const s = window.__accra.editor.store.getState(), of = (k) => Object.values(s.entities).filter((e) => e.id.startsWith(k)), w = of('walk:')[0], [a] = of('person:'); s.updateEntity(w.id, { data: { ...w.data, people: 6 } }); s.updateEntity(a.id, { data: { ...a.data, who: 'older-man', pose: 'sit' } }); });
      await S(() => window.__adamEditor.open()); await page.locator('.chm-win').waitFor(); await wait(6000); await shot(page, 'people-adam');
      const made = await S(() => Object.keys(window.__accra.editor.store.getState().entities.humans.data).filter((k) => !['undeletable', 'icon'].includes(k)));
      if (!made.length) { const w = page.locator('.chm-win'); await w.getByRole('button', { name: /new/i }).first().click().catch(() => {}); await wait(500); await shot(page, 'people-adam-new'); await page.getByRole('button', { name: /^(create|make|add)/i }).first().click().catch(() => {}); await wait(2500); }
      await S(() => window.__adamEditor.close());
      await S(() => { const s = window.__accra.editor.store.getState(), id = Object.keys(s.entities.humans.data).find((k) => !['undeletable', 'icon'].includes(k)), b = Object.values(s.entities).filter((e) => e.id.startsWith('person:'))[1]; if (!id) throw new Error('Adam made nobody'); s.updateEntity(b.id, { data: { ...b.data, character: id } }); });
    },
    saved: (w) => w.people?.length === 2 && w.people.some((p) => p.kind === 'older-man' && p.pose === 'sit') && w.people.some((p) => p.character && typeof w.settings.humans?.[p.character] === 'string') && w.walks?.length === 1 && w.walks[0].people === 6,
    inEditor: (page) => page.evaluate(() => PEOPLE(window.__accra.editor.host.scene)), inGame: (g) => g.evaluate(() => PEOPLE(window.__clay.scene)),
    right: (s) => !!s && s.there === 8 && s.made === 8 && !s.failed && s.gone > 3,
  },
};
/** what of the Water pack a scene has (put into every page) */
const WATER = `window.WATER = (scene) => { const l = scene.getObjectByName('lakes'); if (!l) return null; const n = l.children.map((o) => o.name); return { lakes: n.filter((k) => k.startsWith('lake:')).length, rivers: n.filter((k) => k.startsWith('river:')).length, basins: n.includes('basins'), sea: !!scene.getObjectByName('quay')?.visible, real: performance.getEntriesByType('resource').some((r) => /\\/(fountain|gpuocean)-/.test(r.name)) }; }`;
/** what the Cars pack has: its simulation runs, and how many vehicles it has out, driven and placed */
const CARS = `window.CARS = (l, scene) => { const n = (o) => (scene.getObjectByName(o)?.geometry.index?.count ?? 0) / 3; return l && { ready: l.ready, vehicles: l.stats().vehicles, note: l.note, flat: n('drawn_flat'), kerbs: n('drawn_kerbs'), paint: n('drawn_paint') }; };`;
/** what the People pack has: who there is, who is made, and how far the walkers have gone since it was first asked (m) */
const PEOPLE = `window.PEOPLE = (scene) => { const s = scene.getObjectByName('people')?.userData.stats(); if (!s) return null; const at = (window.PEOPLE0 ??= {}); let gone = 0; for (const p of s.people) { const o = (at[p.key] ??= { x: p.x, y: p.y, d: 0 }); o.d += Math.hypot(p.x - o.x, p.y - o.y); o.x = p.x; o.y = p.y; gone += o.d; } return { there: s.there, made: s.made, failed: s.failed, gone: Math.round(gone * 10) / 10 }; };`;
/** what the Plants pack has drawn: the blocks held, the own trees' models, the draws of near trees */
const PLANTS = `window.PLANTS = (v, scene) => v && ((s) => ({ ready: v.ready, chunks: s.chunks, own: v.ownCount, drawn: (s.cards ?? 0) + (s.mid ?? 0) + (s.far ?? 0) }))(v.stats());`;
const tmp = await mkdtemp(join(tmpdir(), 'clay-packs-')), said = [];
let host, browser, web;
const shot = async (p, n) => { if (args.shots) { await mkdir(args.shots, { recursive: true }); await p.screenshot({ path: join(args.shots, `${n}.png`) }); } };
setTimeout(() => { console.log('FAIL it did not end in three minutes'); host?.kill(); process.exit(1); }, 180000).unref();
try {
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay', 'basis', 'water/own', 'cars/own', 'people/own']) if (existsSync(join(ROOT, 'public', d))) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(tmp, 'public/veg')); await cp(join(ROOT, 'public/veg/own'), join(tmp, 'public/veg/own'), { recursive: true }); for (const f of ['eden.bin', 'shrubs.bin']) await cp(join(ROOT, 'public/veg', f), join(tmp, 'public/veg', f));
  await mkdir(join(tmp, 'public/textures')); for (const f of ['roads_albedo.ktx2', 'roads_albedo_etc1s.ktx2', 'roads_normal.ktx2', 'roads_orm.ktx2', 'props.json', 'props_albedo.ktx2', 'props_normal.ktx2', 'props_orm.ktx2']) await cp(join(ROOT, 'public/textures', f), join(tmp, 'public/textures', f));
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' };
  let served = ''; const gone = [];
  web = createServer(async (q, r) => {
    const f = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    try { const b = await readFile(join(served, f === '/' ? 'index.html' : f)); r.writeHead(200, { 'Content-Type': f === '/' ? 'text/html' : TYPE[extname(f)] ?? 'application/octet-stream' }); r.end(b); }
    catch { if (!f.endsWith('favicon.ico')) gone.push(f); r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));

  for (const [id, k] of Object.entries(PACKS).filter(([id]) => !args.only || args.only.split(',').includes(id))) {
    if (k.without?.()) { console.log(`skip ${id}: ${k.without()}`); continue; }
    const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = [], asked = []; page.setDefaultTimeout(15000); await page.addInitScript(`${WATER};${PLANTS};${CARS};${PEOPLE}`);
    page.on('pageerror', (e) => { errors.push(e.message); said.push(e.stack); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { said.push(m.text().slice(0, 400)); if (m.type() === 'error') errors.push(m.text().slice(0, 200)); } });
    page.on('request', (r) => asked.push(new URL(r.url()).pathname));
    const p = `pack-${id}`, P = join(tmp, 'projects', p), json = async (f) => JSON.parse(await readFile(join(P, f), 'utf8'));
    const ready = () => page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 }), open = async (q) => { asked.length = 0; await page.goto(`${base}/project.html?p=${p}&q=${q}`); await ready(); };
    const rows = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).map((e) => e.id));
    await page.goto(`${base}/project.html?key=${KEY}`); await page.getByLabel('Name of the new project').fill(`Pack ${id}`); await page.getByRole('button', { name: 'New project' }).click(); await page.waitForURL(/\?p=/); await ready();

    // off: none of it; then on, from Settings
    await open(PRESETS.at(-1));
    check(!asked.some((f) => k.big.test(f.split('/').pop())) && !(await rows()).some((r) => k.rows.includes(r)), `${id}: off, nothing of it is fetched and it has no rows`);
    const flip = async () => { await page.getByRole('button', { name: 'Clay menu' }).click(); await page.getByRole('menuitem', { name: 'Settings' }).first().click().catch(() => {}); await page.getByRole('button', { name: 'Packs' }).click(); await shot(page, `${id}-settings`); await Promise.all([page.waitForEvent('framenavigated', { timeout: 20000 }), page.getByRole('switch', { name: k.name }).click()]); await ready(); };
    await flip(); check(id in ((await json('clay.project.json')).packs ?? {}), `${id}: switched on in Settings, it is in the project's file`);
    check(k.rows.every((r, _, l) => l.includes(r)) && await until(async () => { const l = await rows(); return k.rows.every((r) => l.includes(r)); }), `${id}: its rows are there`);
    await k.set(page); await wait(300); await page.keyboard.press('ControlOrMeta+s');
    if (!check(await until(async () => k.saved(await json('world.json')), 6000), `${id}: what is set is saved`)) said.push(JSON.stringify(await json('world.json')).slice(0, 1500));
    // (the editor hears a moment after the file is written that it is: left before that, it rightly offers the work again as not saved)
    await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 8000 }); await wait(300);
    for (const q of PRESETS) {
      await open(q); let s; check(await until(async () => k.right(s = await k.inEditor(page), q), 12000), `${id}: opened again on ${q} (${JSON.stringify(s)})`);
      await wait(1500); await shot(page, `${id}-editor-${q}`);
    }

    // exported, and the game by itself
    const send = async () => { const r = await page.evaluate(async (p) => { const r = await fetch(`/__projects/${p}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: 'web' }) }); return [r.status, await r.text()]; }, p); if (r[0] !== 200) console.log(r.join(' ')); return readdir(join(P, 'builds/web/assets')); };
    const has = await send(); check(has.some((f) => k.code.test(f)) && id in ((await json('builds/web/project/clay.project.json')).packs ?? {}), `${id}: an exported game has its code (${has.length} files)`);
    served = join(P, 'builds/web');
    for (const q of PRESETS) {
      const g = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), wrong = []; await g.addInitScript(`${WATER};${PLANTS};${CARS};${PEOPLE}`); g.on('pageerror', (e) => { wrong.push(e.message); said.push(e.stack); }); g.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) wrong.push(m.text().slice(0, 200)); });
      await g.goto(`http://127.0.0.1:${web.address().port}/?q=${q}`); let s;
      check(await until(async () => k.right(s = await k.inGame(g), q), 20000), `${id}: the game has it on ${q} (${JSON.stringify(s)})`); await wait(2500); await shot(g, `${id}-game-${q}`);
      check(!wrong.length, `${id}: the game on ${q} says no error ${wrong.slice(0, 2)}`); await g.context().close();
    }
    check(!gone.length, `${id}: everything the game asks for is there ${gone.slice(0, 4)}`); gone.length = 0;

    // off again: out of the game, and what was set is kept
    await flip(); const without = await send(), world = await json('world.json');
    check(!without.some((f) => k.code.test(f)) && !('packs' in await json('builds/web/project/clay.project.json')), `${id}: off, an exported game has none of it (${without.length} files)`);
    check(k.saved(world), `${id}: and what was set with it is kept`); check(!errors.length, `${id}: the editor says no error ${errors.slice(0, 2)}`);
    await page.context().close(); await rm(join(P, 'builds'), { recursive: true });
  }
} catch (e) { check(false, e.stack ?? String(e)); } finally { if (bad) console.log([...new Set(said)].slice(0, 8).join('\n')); await browser?.close(); host?.kill(); web?.close(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'ok: every pack goes the whole way'); process.exit(bad ? 1 : 0);
