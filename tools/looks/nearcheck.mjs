// The near plane over roofs and decks (Quality.nearTops, src/render/surfaceTops.ts): the same views shot with the
// near plane from the terrain alone (nearTops:0, as before) and from the highest flat surface under the camera
// (nearTops:1), each page loaded fresh; records camera.near at each view. Views: roof decks found from the roof tanks
// the renderer holds (at the foot, 35 cm over the deck, and at a person's eye, 1.7 m), Kobina's Legon deck from the
// tank check (t7), a flyover deck found by casting down on the road meshes, and the street, bench and air poses of
// tools/profile.mjs. Into docs/screens/looks/near/<tag>/ (git-ignored).
//   node tools/looks/nearcheck.mjs [--base=http://127.0.0.1:5271/] [--q=ultra] [--tag=n1] [--size=1600x900] [--views=<file>]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const outDir = join(ROOT, 'docs/screens/looks/near', opt('tag', 'n1'));
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
const open = async (v) => {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=sounds:0,engineVoices:0,sfxVoices:0,nearTops:${v}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    window.__T = await import(url);
    await Promise.race([new Promise((res) => { const P = window.__T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  return page;
};
const go = async (page, x, y, agl, hd, p) => {
  await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), [x, y, agl, hd, p]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(1500);
};

try {
  let views;
  if (opt('views', '')) views = JSON.parse(await readFile(opt('views', ''), 'utf8'));
  else {
    // views found on a page with the tops on (the meshes are the same either way)
    const page = await open(1);
    views = [];
    const g = (x, y) => page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [x, y]);
    const fromTo = async (id, x, y, z, tx, ty, tz) => {
      const gr = await g(x, y), d = Math.hypot(tx - x, ty - y);
      views.push({ id, x, y, agl: z - gr, hd: (Math.atan2(tx - x, ty - y) * 180) / Math.PI, p: (Math.atan2(tz - z, d) * 180) / Math.PI });
    };
    // Kobina's Legon deck (the tank check t7: t0-foot0, t0-eye2)
    const t7 = JSON.parse(await readFile(join(ROOT, 'docs/screens/looks/tanks/t7/views.json'), 'utf8'));
    for (const k of ['t0-foot0', 't0-eye2']) { const v = t7[k]; await fromTo(`legon-${k.slice(3)}`, v.x, v.y, v.z, v.tx, v.ty, v.tz); }
    // roof decks elsewhere: tanks round three places, on roofs 6 m or more over the terrain, 80 m apart at least
    const places = [[1089, -4327], [2500, -2000], [7957, 2703], [-300, -4800]];
    const tanks = [];
    for (const [px, py] of places) {
      await go(page, px, py, 80, 0, -89);
      const list = await page.evaluate(([ax, ay]) => {
        const rt = window.__accra.roofTanks, out = [];
        if (!rt) return out;
        for (const r of rt.chunks.values()) for (let i = 0; i < r.length; i += 6) {
          const d = Math.hypot(r[i] - ax, r[i + 1] - ay);
          if (d < 300) out.push({ x: r[i], y: r[i + 1], z: r[i + 2], d, rise: r[i + 2] - window.__accra.groundAt(r[i], r[i + 1]) });
        }
        return out.sort((a, b) => a.d - b.d);
      }, [px, py]);
      let n = 0;
      for (const t of list) if (n < 2 && t.rise > 6 && tanks.every((u) => Math.hypot(u.x - t.x, u.y - t.y) > 80)) { tanks.push(t); n++; }
    }
    for (const [i, t] of tanks.entries()) {
      // a clear spot on the deck 2.4 m from the tank, its sight line to the tank open, the deck under it (a ray down)
      const spot = await page.evaluate(([t]) => {
        const T = window.__T, rc = new T.Raycaster(), solid = [];
        window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|hero_|rparts_|props|detail_tanks|walls_)/.test(o.name)) solid.push(o); });
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2, ex = t.x + Math.sin(a) * 2.4, ey = t.y + Math.cos(a) * 2.4;
          rc.set(new T.Vector3(ex, t.z + 3, -ey), new T.Vector3(0, -1, 0)); rc.near = 0; rc.far = 4;
          const h = rc.intersectObjects(solid, false)[0];
          if (!h || Math.abs(h.point.y - t.z) > 0.15) continue;
          const e = new T.Vector3(ex, t.z + 1.7, -ey), c = new T.Vector3(t.x, t.z + 0.6, -t.y), dir = c.clone().sub(e).normalize();
          rc.set(e, dir); rc.near = 0.05; rc.far = e.distanceTo(c) - 0.8;
          if (rc.intersectObjects(solid, false).length) continue;
          return [ex, ey];
        }
        return null;
      }, [t]);
      if (!spot) { console.log(`roof ${i}: no clear spot by its tank at ${t.x.toFixed(0)},${t.y.toFixed(0)}`); continue; }
      console.log(`roof ${i}: deck ${t.z.toFixed(1)} m (${t.rise.toFixed(1)} over the terrain) at ${t.x.toFixed(0)},${t.y.toFixed(0)}`);
      await fromTo(`roof${i}-foot`, spot[0], spot[1], t.z + 0.35, t.x, t.y, t.z + 0.05);
      await fromTo(`roof${i}-eye`, spot[0], spot[1], t.z + 1.7, t.x, t.y, t.z + 0.6);
      // and away from the tank, along the deck
      await fromTo(`roof${i}-away`, spot[0], spot[1], t.z + 1.7, 2 * spot[0] - t.x, 2 * spot[1] - t.y, t.z + 0.4);
    }
    // a flyover deck: the Obetsebi Lamptey decks, cast down on the road meshes over a 160 m square; a point of the
    // carriageway (flat 2.5 m round it, not a barrier's top), the highest of those, and the road's direction there (the
    // bearing along which the deck stays within 0.6 m over 15 m both ways)
    await go(page, -1060, -5460, 120, 0, -89);
    const deck = await page.evaluate(() => {
      const T = window.__T, rc = new T.Raycaster(), roads = [];
      window.__sc.traverse((o) => { if (o.isMesh && o.visible && /^(roads_|struct_)/.test(o.name)) roads.push(o); });
      const at = (x, y) => { rc.set(new T.Vector3(x, 400, -y), new T.Vector3(0, -1, 0)); rc.near = 0; rc.far = 500; const h = rc.intersectObjects(roads, false)[0]; return h ? h.point.y : NaN; };
      let best = null;
      for (let gx = -80; gx <= 80; gx += 4) for (let gy = -80; gy <= 80; gy += 4) {
        const x = -1060 + gx, y = -5460 + gy, z = at(x, y);
        if (!(z - window.__accra.groundAt(x, y) > 5)) continue;
        if (![[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([dx, dy]) => Math.abs(at(x + dx, y + dy) - z) < 0.08)) continue;
        if (!best || z > best.z) best = { x, y, z, rise: z - window.__accra.groundAt(x, y) };
      }
      if (!best) return null;
      let hd = 0, err = Infinity;
      for (let a = 0; a < 180; a += 5) {
        const r = (a * Math.PI) / 180, e = Math.abs(at(best.x + Math.sin(r) * 15, best.y + Math.cos(r) * 15) - best.z) + Math.abs(at(best.x - Math.sin(r) * 15, best.y - Math.cos(r) * 15) - best.z);
        if (e < err) { err = e; hd = a; }
      }
      return { ...best, hd };
    });
    if (deck) {
      console.log(`deck: ${deck.z.toFixed(1)} m (${deck.rise.toFixed(1)} over the terrain) at ${deck.x},${deck.y}, along ${deck.hd}°`);
      for (const [k, hd] of [deck.hd, deck.hd + 180, deck.hd + 90, deck.hd + 270].entries()) {
        const r = (hd * Math.PI) / 180;
        await fromTo(`deck-eye${k}`, deck.x, deck.y, deck.z + 1.3, deck.x + Math.sin(r) * 40, deck.y + Math.cos(r) * 40, deck.z + (k < 2 ? 0.5 : -1));
      }
      const r = (deck.hd * Math.PI) / 180;
      await fromTo('deck-foot', deck.x, deck.y, deck.z + 0.35, deck.x + Math.sin(r) * 6, deck.y + Math.cos(r) * 6, deck.z);
    } else console.log('deck: none found');
    // a footbridge's deck (src/roads/structures.ts): the nearest built one to a place, its highest flat point
    await go(page, 1089, -4327, 40, 0, -60);
    const fb = await page.evaluate(() => {
      const T = window.__T, rc = new T.Raycaster(), parts = [];
      window.__sc.traverse((o) => { if (o.isMesh && o.visible && /^struct_/.test(o.name) && o.parent?.name?.startsWith('structroot_')) parts.push(o); });
      for (const m of parts) {
        const box = new T.Box3().setFromObject(m);
        if (box.max.y - window.__accra.groundAt(box.getCenter(new T.Vector3()).x, -box.getCenter(new T.Vector3()).z) < 4) continue;
        let best = null;
        for (let x = box.min.x; x <= box.max.x; x += 0.5) for (let z = box.min.z; z <= box.max.z; z += 0.5) {
          rc.set(new T.Vector3(x, box.max.y + 5, z), new T.Vector3(0, -1, 0)); rc.near = 0; rc.far = 100;
          const h = rc.intersectObject(m, false)[0];
          if (!h || h.face.normal.y < 0.95) continue;
          const y = -z, rise = h.point.y - window.__accra.groundAt(x, y);
          // a deck, not a stair: 4 m over the ground or more; the middle of the highest band
          if (rise > 4 && (!best || h.point.y > best.z + 0.05)) best = { x, y, z: h.point.y, rise, name: m.name };
        }
        if (best) {
          // its walkway's direction: the bearing along which the floor stays level 4 m both ways
          const at = (x, y) => { rc.set(new T.Vector3(x, best.z + 0.5, -y), new T.Vector3(0, -1, 0)); rc.near = 0; rc.far = 3; const h = rc.intersectObject(m, false)[0]; return h ? h.point.y : NaN; };
          let err = Infinity;
          for (let a = 0; a < 180; a += 5) {
            const r = (a * Math.PI) / 180, e = Math.abs(at(best.x + Math.sin(r) * 4, best.y + Math.cos(r) * 4) - best.z) + Math.abs(at(best.x - Math.sin(r) * 4, best.y - Math.cos(r) * 4) - best.z);
            if (e < err) { err = e; best.hd = a; }
          }
          return best;
        }
      }
      return null;
    });
    if (fb) {
      console.log(`footbridge ${fb.name}: deck ${fb.z.toFixed(1)} m (${fb.rise.toFixed(1)} over the terrain) at ${fb.x.toFixed(1)},${fb.y.toFixed(1)}`);
      console.log(`  walkway along ${fb.hd}°`);
      for (const [k, hd] of [fb.hd, fb.hd + 180].entries()) {
        const r = (hd * Math.PI) / 180;
        await fromTo(`fb-eye${k}`, fb.x, fb.y, fb.z + 1.7, fb.x + Math.sin(r) * 10, fb.y + Math.cos(r) * 10, fb.z + 0.6);
        await fromTo(`fb-foot${k}`, fb.x, fb.y, fb.z + 0.35, fb.x + Math.sin(r) * 6, fb.y + Math.cos(r) * 6, fb.z);
      }
    } else console.log('footbridge: none built near');
    // street level and from the air (tools/profile.mjs poses)
    views.push({ id: 'street', x: 1089.5, y: -4326.9, agl: 1.7, hd: 77, p: -3 });
    views.push({ id: 'bench', x: 1452, y: -7145, agl: 150, hd: 0, p: -18 });
    views.push({ id: 'air', x: 2500, y: -2000, agl: 600, hd: 25, p: -25 });
    views.push({ id: 'low', x: 1089.5, y: -4326.9, agl: 40, hd: 77, p: -20 });
    await writeFile(join(outDir, 'views.json'), JSON.stringify(views, null, 1));
    await page.close();
  }
  const near = {};
  for (const v of [0, 1]) {
    const page = await open(v);
    for (const w of views) {
      await go(page, w.x, w.y, w.agl, w.hd, w.p);
      const s = await page.evaluate(() => { const s = window.__accra.stats(); return { near: s.near, tops: s.nearTops }; });
      (near[w.id] ??= {})[`tops${v}`] = +s.near.toFixed(3);
      if (v) near[w.id].grids = s.tops;
      await page.screenshot({ path: join(outDir, `${w.id}-tops${v}.jpg`), type: 'jpeg', quality: 90 });
    }
    await page.close();
  }
  for (const [k, n] of Object.entries(near)) console.log(`${k.padEnd(12)} near ${n.tops0} -> ${n.tops1}`);
  console.log('tops on the page:', JSON.stringify(Object.values(near).at(-1).grids));
  await writeFile(join(outDir, 'near.json'), JSON.stringify(near, null, 1));
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
