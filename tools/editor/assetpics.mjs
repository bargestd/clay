// The Assets window's pictures of what the city draws itself (the market's stands, the masts, the adverts, the bins, the air
// conditioners), of the arrangements, and of what its builders make (the buildings, the plants, the footbridges): each set
// down in the game, photographed as the game draws it and kept in src/editor/frame/pics (and pics/large, for the preview), which comes with the editor
// only. The library's other models are photographed in the window itself (src/editor/assetPics.ts). Run it again when one
// of them is added or changes its look.
//
//   node tools/editor/assetpics.mjs --base=http://127.0.0.1:5173 [--part=1/2] [--only=word,word] [--large: only the preview's]   (and once with --only=plant)
// (nothing is saved: the page's writes are stopped. Two parts at once take about a minute)
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = arg('base', 'http://127.0.0.1:5173'), [part, parts] = arg('part', '1/1').split('/').map(Number), only = arg('only', '');
const out = arg('out', new URL('../../src/editor/frame/pics/', import.meta.url).pathname);
mkdirSync(`${out}large`, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
/** written at the end: a file put in the source makes the dev server load the page again */
const made = [];
try {
  const page = await browser.newPage({ viewport: { width: 700, height: 460 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('page:', e.message.slice(0, 200)));
  await page.route('**/__*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  // out over the sea: nothing of the city's near (the plants on the airport's grass: none grow in the sea)
  const green = only.startsWith('plant');
  await page.goto(`${base}/?q=high&qset=engineVoices:0,sfxVoices:0,sounds:0#@${green ? '5.6075,-0.1755,12,0,-6' : '5.5385,-0.1893,30,0,-10'}`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 80000, polling: 250 });
  await page.keyboard.press('KeyT');
  await page.waitForSelector('.fr-rail .fr-tl', { timeout: 20000 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForTimeout(2500);
  if (green) await page.waitForFunction(() => window.__accra.editor.host.scene.children.some((o) => o.name === 'veg' && o.children.length), null, { timeout: 40000, polling: 500 });
  const ids = await page.evaluate(async () => {
    const [R, G, K, B, P, T, M] = await Promise.all(['/src/editor/vendor/sculptor/modules/assets/assetRegistry.ts', '/src/render/gameProps.ts', '/src/gen/place/kinds.ts', '/src/roads/footbridge.ts',
      '/src/editor/ext/plants/module.tsx', '/src/editor/assetPics.ts', '/src/editor/modules/assets.tsx'].map((u) => import(u)));
    const src = await (await fetch('/src/editor/assetPics.ts')).text(), three = await import(src.match(/from "([^"]*three[^"]*)"/)[1]);
    const h = window.__accra.editor.host, st = window.__accra.editor.store, c = h.camera.position.clone(), drawer = await h.placedAssets();
    const { resolveGroup, groupById } = await import('/src/editor/vendor/sculptor/modules/assets/assetGroups.ts');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), box = new three.Box3();
    /** the scene with only these of its things in it, for one picture */
    const take = (keep, size) => {
      const off = h.scene.children.filter((o) => o.visible && !o.isLight && !keep(o));
      for (const o of off) o.visible = false;
      try { return T.photograph(h.scene, box, undefined, size).toDataURL('image/webp', size ? 0.86 : 0.8); } finally { for (const o of off) o.visible = true; }
    };
    const water = /^(skyquad|sea|water|river|fountain|editor|boats|chunk|roads|hero|landmark|structures)/i;
    window.__pic = async (id) => {
      box.makeEmpty();
      if (id.startsWith('asset:')) {
        const a = id.slice(6), def = R.assetStore.get(a), grp = def.group && groupById(def.group);
        const bits = grp ? resolveGroup(grp, 7).map((m) => ({ asset: m.assetId, at: m.position, turn: m.rotationY, k: m.scale })) : [{ asset: a, at: [0, 0, 0], turn: Math.PI, k: 1 }];
        const list = bits.map((b, i) => ({ id: `pic${i}`, asset: b.asset, x: c.x + b.at[0], y: -(c.z - 26 + b.at[2]), dz: 0, abs: c.y - 6, turn: b.turn, scale: [b.k, b.k, b.k], buoyant: false }));
        for (const p of list) {
          const one = new three.Box3();
          if (G.gamePropBox(p, h.terrain, one)) { box.union(one); continue; }
          // (a model's own origin stands at `abs`: its lowest point there instead)
          const t = await drawer.template(p.asset), k = p.scale[0] * t.fit;
          p.abs -= t.box.min.y * k;
          box.union(t.box.clone().applyMatrix4(new three.Matrix4().compose(new three.Vector3(p.x, p.abs, -p.y), new three.Quaternion().setFromAxisAngle(new three.Vector3(0, 1, 0), p.turn), new three.Vector3(k, k, k))));
        }
        await drawer.set(list);
        await wait(grp ? 900 : 420);
        const mine = (o) => o.name && !water.test(o.name), u = [take(mine), take(mine, T.BIG)];
        await drawer.set([]);
        return u;
      }
      const kind = id.split(':')[0], veg = (o) => /^veg/.test(o.name);
      let x = c.x, z = c.z - 90, y = h.terrain.heightAt(x, -z);
      if (kind === 'plant') {
        // (close, so that it is drawn at its best, the tall ones and the shrub from farther; on a spot with nothing growing: one whose picture is empty)
        look: for (let dz = /[1567]$/.test(id) ? 62 : 26; dz < 110; dz += 5) for (const dx of [0, 5, -5, 9, -9]) {
          x = c.x + dx; z = c.z - dz; y = h.terrain.heightAt(x, -z);
          box.set(new three.Vector3(x - 7, y - 1, z - 7), new three.Vector3(x + 7, y + 16, z + 7));
          if (take(veg).length < 1300) break look;
        }
      }
      M.placeAsset(id, [x, y, z]);
      await wait(kind === 'plant' ? 2400 : 2600);
      const r = kind === 'footbridge' ? 11 : kind === 'plant' ? 5.5 : 26;
      box.set(new three.Vector3(x - r, y + (kind === 'plant' ? -1 : 0.02), z - r), new three.Vector3(x + r, y + (kind === 'plant' ? 16 : kind === 'footbridge' ? 12 : K.CATEGORIES[id.slice(9)].floors * 3.6 + 9), z + r));
      // (what of the scene draws that kind)
      const shoot = (size) => take((o) => (kind === 'building' ? /^(chunk|props|detail|rooftanks|aerials|balconies|acunits|hero)/.test(o.name) : kind === 'footbridge' ? o.name === 'structures' : veg(o)), size);
      let u = shoot();
      // (its model may still be on its way)
      for (let t = 0; t < 8 && u.length < 1300; t++) { await wait(600); u = shoot(); }
      u = [u, shoot(T.BIG)];
      st.getState().undo();
      // (its plants made again before the next looks for an empty spot)
      await wait(kind === 'building' ? 900 : kind === 'plant' ? 2200 : 300);
      return u;
    };
    window.__kids = () => h.scene.children.filter((o) => !o.name).map((o) => [o.type, o.visible, o.children.slice(0, 6).map((k) => k.name)]);
    return [...R.assetStore.list().filter((a) => a.kind === 'group' || G.isGameProp(a.id)).map((a) => `asset:${a.id}`), ...Object.keys(K.CATEGORIES).map((k) => `building:${k}`),
      ...P.SPECIES_NAMES.map((_, i) => `plant:${i}`), ...Object.keys(B.DESIGNS).map((k) => `footbridge:${k}`)];
  });
  if (arg('kids', '')) console.log(JSON.stringify(await page.evaluate(() => window.__kids())));
  const mine = ids.filter((id) => only.split(',').some((o) => id.includes(o)) && (green || !id.startsWith('plant'))).filter((_, i) => i % parts === part - 1);
  for (const id of mine) {
    const u = await page.evaluate((i) => window.__pic(i), id).catch((e) => String(e));
    const [bytes, large] = Array.isArray(u) ? u.map((x) => Buffer.from(x.split(',')[1], 'base64')) : [null];
    // (an empty picture is under a kilobyte)
    if (!bytes || bytes.length < 1000) { bad++; console.log(`no picture: ${id} ${bytes ? `${bytes.length} bytes` : String(u).slice(0, 200)}`); continue; }
    if (!process.argv.includes('--large')) made.push([`${out}${id.replace(/[^a-z0-9-]+/gi, '_')}.webp`, bytes]);
    made.push([`${out}large/${id.replace(/[^a-z0-9-]+/gi, '_')}.webp`, large]);
  }
  console.log(`${mine.length - bad} pictures, ${bad} missing`);
} finally { await browser.close(); }
for (const [f, b] of made) writeFileSync(f, b);
process.exit(bad ? 1 : 0);
