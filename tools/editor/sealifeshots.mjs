// Pictures of what lives under the water (src/render/seaLife) at fixed poses, for before/after sheets: off the
// lighthouse at Jamestown (the shallow shelf, the bank's slope, the deep water beyond it), under Weija Reservoir and
// Korle Lagoon, above the sea, and in the air. `--area` adds a Sea life area of the editor's defaults round the
// lighthouse first (not saved), as the 18 Oct drawn-areas-only version needed to show anything. `--show=<species>`
// adds a close-up of that fish (the game's own `__seaShow` look-dev seam, src/render/seaLife/index.ts), `--chase` one
// beside the nearest chase. Shots go to docs/screens/looks/sealife/<tag>-<pose>.jpg (git-ignored).
//   node tools/editor/sealifeshots.mjs --tag=before [--area] [--poses=shelf,slope,deep,weija,korle,above,air] [--base=http://127.0.0.1:5186/]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const tag = args.tag ?? 'shot';
const out = 'docs/screens/looks/sealife';
mkdirSync(out, { recursive: true });
// the lighthouse at Jamestown (game x east, y north) and the water bodies' points (data water.json)
const LH = [1108, -8515], WEIJA = [-15168.3, -3035.0, 14.04], KORLE = [47.0, -8128.5, 1.6];
// [camera x, y north, height (m: + up)] and what it looks at; heights under the water are set from the bed found there
const POSES = {
  shelf: { at: [LH[0] + 15, LH[1] - 230], depth: 2.2, look: [LH[0] + 40, LH[1] - 262], lookUp: -0.6 },
  slope: { at: [LH[0] - 10, LH[1] - 300], depth: 5, look: [LH[0] + 25, LH[1] - 345], lookUp: -2.5 },
  deep: { at: [LH[0], LH[1] - 470], fromBed: 6, look: [LH[0] + 30, LH[1] - 505], lookUp: -3 },
  weija: { at: [WEIJA[0], WEIJA[1]], level: WEIJA[2], depth: 1.4, shore: [2.2, 3.6], look: [0, 0], lookUp: -1.2 },
  korle: { at: [KORLE[0], KORLE[1]], level: KORLE[2], depth: 0.75, look: [KORLE[0] + 20, KORLE[1] - 6], lookUp: -0.3 },
  above: { at: [LH[0], LH[1] - 280], height: 6, look: [LH[0], LH[1] - 330], lookAt: -14 },
  air: { at: [LH[0] - 900, LH[1] - 600], height: 300, look: [LH[0] - 900, LH[1] - 2200], lookAt: 0 },
};
const want = (args.poses ?? Object.keys(POSES).join(',')).split(',');
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: Number(args.w ?? 1600), height: Number(args.h ?? 900) } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.5330,-0.2100,40,180,-25`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  // (inland water is the camera's floor unless a body's look lets it under: lifted for these pictures)
  await page.evaluate(() => { const c = window.__accra.editor.host.cam; c.groundAt = (x, y) => c.terrain.heightAt(x, y) - 2; });
  if (args.area) {
    await page.evaluate(async ([x, y]) => {
      const sl = await import('/src/editor/modules/seaLife.tsx');
      sl.addArea([[x - 60, y - 180], [x + 60, y - 180], [x + 60, y - 360], [x - 60, y - 360]]);
      await new Promise((r) => setTimeout(r, 4000));
    }, LH);
  }
  const shoot = async (name, cam, look) => {
    await page.evaluate(async ([p, t]) => {
      const h = window.__accra.editor.host, dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2];
      h.camera.position.set(p[0], p[1], p[2]); h.cam.yaw = Math.atan2(-dx, -dz); h.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); h.cam.applyRotation();
      await new Promise((r) => setTimeout(r, 1500));
      await window.__accra.idle(30000);
      await new Promise((r) => setTimeout(r, 2500));
    }, [cam, look]);
    const file = `${out}/${tag}-${name}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    const s = await page.evaluate(async () => {
      const st = window.__accra.stats(), d = await window.__accra.editor.host.seaLife(), c = d.counts();
      return { calls: st.calls, tris: st.tris, sl: st.memory?.sealife ?? 0, sd: c.draws, stris: c.tris, plants: d.drawnPlants, fish: d.drawnFish, last: d.last };
    });
    console.log(`${file}: ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris; sea life ${s.sd} draws, ${(s.stris / 1e3).toFixed(0)} k tris, ${s.plants} plants, ${s.fish} fish, ${(s.sl / 1048576).toFixed(2)} MB; worker ${JSON.stringify(s.last)}`);
  };
  for (const name of want) {
    const p = POSES[name];
    if (!p) continue;
    const at = await page.evaluate(([p]) => {
      const t = window.__accra.editor.host.terrain;
      // (a body's shallows: out from its point till the water is this deep, looking along the shore)
      if (p.shore) {
        found: for (let r = 20; r < 1500; r += 10) for (let a = 0; a < 16; a++) {
          const x = p.at[0] + Math.cos(a * 0.3927) * r, y = p.at[1] + Math.sin(a * 0.3927) * r, d = p.level - t.heightAt(x, y);
          if (d >= p.shore[0] && d <= p.shore[1]) { p = { ...p, at: [x, y], look: [x - Math.sin(a * 0.3927) * 30, y + Math.cos(a * 0.3927) * 30] }; break found; }
        }
      }
      const bed = t.heightAt(p.at[0], p.at[1]), lb = t.heightAt(p.look[0], p.look[1]);
      const y = p.height !== undefined ? p.height : p.fromBed !== undefined ? bed + p.fromBed : (p.level ?? 0) - p.depth;
      const ly = p.lookAt !== undefined ? p.lookAt : p.height !== undefined ? 0 : Math.max(lb + 0.5, y + p.lookUp);
      return { cam: [p.at[0], Math.max(y, bed + 0.4), -p.at[1]], look: [p.look[0], ly, -p.look[1]], bed };
    }, [p]);
    await shoot(name, at.cam, at.look);
  }
  // close-ups of species and chases (after: the look-dev seam, src/render/seaLife/index.ts __seaShow): each from a
  // pose in its water (the slope's for the sea, Weija's shallows for the fresh water), the fish pinned in front of the
  // camera and held still
  const FRESH = ['catfish', 'mudfish', 'tilapia'];
  const shows = (args.show ?? '').split(',').filter(Boolean);
  if (args.chase) shows.push(...String(args.chase === '1' ? 'white' : args.chase).split(',').map((p) => `chase:${p}`));
  // a habitat: the nearest spot off the lighthouse where the meadow (or the reef) runs high at a depth that suits it,
  // looking along its edge
  for (const hab of (args.habitat ?? '').split(',').filter(Boolean)) {
    const v = await page.evaluate(async ([hab, LH]) => {
      const { seaHabitat } = await import('/src/gen/place/seaAmbient.ts'), t = window.__accra.editor.host.terrain;
      for (let r = 0; r < 1500; r += 12) for (let a = 0; a < 24; a++) {
        const x = LH[0] + Math.cos(a * 0.2618) * r, y = LH[1] - 150 + Math.sin(a * 0.2618) * r, d = -t.heightAt(x, y), h = seaHabitat(x, y);
        const ok = hab === 'meadow' ? h.meadow > 0.9 && d > 2.5 && d < 6 : h.reef > 0.72 && d > 6 && d < 16;
        if (!ok) continue;
        // (back off along a line till out of it, then look in)
        let bx = x, by = y;
        for (let k = 0; k < 40; k++) { bx -= 1.5; const hh = seaHabitat(bx, by); if ((hab === 'meadow' ? hh.meadow : hh.reef) < 0.3) break; }
        const bed = t.heightAt(bx, by);
        return { cam: [bx, Math.min(-1, bed + (hab === 'meadow' ? 1.6 : 3)), -by], look: [x + 6, t.heightAt(x + 6, y) + 0.5, -y] };
      }
      return null;
    }, [hab, LH]);
    if (!v) { console.log(`no ${hab} found`); continue; }
    await shoot(`habitat-${hab}`, v.cam, v.look);
  }
  // a plant close up: from the reef's habitat pose (or the slope's), the nearest of a kind drawn
  for (const kind of (args.plant ?? '').split(',').filter(Boolean)) {
    const v = await page.evaluate(async (kind) => {
      const h = window.__accra.editor.host, c = h.camera.position, d = await h.seaLife(), { PLANT_INDEX } = await import('/src/render/seaLife/species.ts');
      let best = null;
      for (let lod = 0; lod < 3; lod++) {
        const pd = d.plants[PLANT_INDEX[kind] * 3 + lod], a = pd.buf.array;
        for (let k = 0; k < pd.geo.instanceCount; k++) {
          const s = Math.floor(a[k * 8 + 4]) / 1000, dd = Math.hypot(a[k * 8] - c.x, a[k * 8 + 2] - c.z);
          if (!best || dd < best.d) best = { x: a[k * 8], y: a[k * 8 + 1], z: a[k * 8 + 2], s, d: dd };
        }
      }
      if (!best) return null;
      const dx = c.x - best.x, dz = c.z - best.z, l = Math.hypot(dx, dz) || 1, r = Math.max(0.9, best.s * 1.7);
      return { cam: [best.x + (dx / l) * r, best.y + best.s * 0.9, best.z + (dz / l) * r], look: [best.x, best.y + best.s * 0.35, best.z], s: best.s };
    }, kind);
    if (!v) { console.log(`no ${kind} near`); continue; }
    await shoot(`plant-${kind}`, v.cam, v.look);
  }
  // a rock formation close up: from the slope's or the deep pose's, the nearest outcrop (or ledge) of 4 m or more drawn
  for (const from of (args.rock ?? '').split(',').filter(Boolean)) {
    const p = POSES[from];
    const at = await page.evaluate(([p]) => {
      const t = window.__accra.editor.host.terrain, bed = t.heightAt(p.at[0], p.at[1]);
      const y = p.fromBed !== undefined ? bed + p.fromBed : (p.level ?? 0) - p.depth;
      return [p.at[0], Math.max(y, bed + 0.4), -p.at[1]];
    }, [p]);
    await page.evaluate(async (c) => { const h = window.__accra.editor.host; h.camera.position.set(...c); h.cam.applyRotation(); await new Promise((r) => setTimeout(r, 3000)); }, at);
    const v = await page.evaluate(async (c) => {
      const d = await window.__accra.editor.host.seaLife(), { PLANT_INDEX } = await import('/src/render/seaLife/species.ts');
      let best = null;
      for (const id of ['outcrop', 'ledge']) for (let lod = 0; lod < 3; lod++) {
        const pd = d.plants[PLANT_INDEX[id] * 3 + lod], a = pd.buf.array;
        for (let k = 0; k < pd.geo.instanceCount; k++) {
          const s = Math.floor(a[k * 8 + 4]) / 1000, dd = Math.hypot(a[k * 8] - c[0], a[k * 8 + 2] - c[2]);
          if (s >= 4 && (!best || dd < best.d)) best = { x: a[k * 8], y: a[k * 8 + 1], z: a[k * 8 + 2], s, d: dd };
        }
      }
      if (!best) return null;
      const dx = c[0] - best.x, dz = c[2] - best.z, l = Math.hypot(dx, dz) || 1, r = best.s * 0.95;
      return { cam: [best.x + (dx / l) * r, best.y + best.s * 0.32, best.z + (dz / l) * r], look: [best.x, best.y + best.s * 0.12, best.z], s: best.s };
    }, at);
    if (!v) { console.log(`no rock near ${from}`); continue; }
    console.log(`rock of ${v.s.toFixed(1)} m`);
    await shoot(`rock-${from}`, v.cam, v.look);
  }
  for (const sp of shows) {
    const from = POSES[FRESH.includes(sp) ? 'weija' : sp.startsWith('chase') ? 'deep' : 'slope'];
    const at = await page.evaluate(([p]) => {
      const t = window.__accra.editor.host.terrain;
      if (p.shore) {
        found: for (let r = 20; r < 1500; r += 10) for (let a = 0; a < 16; a++) {
          const x = p.at[0] + Math.cos(a * 0.3927) * r, y = p.at[1] + Math.sin(a * 0.3927) * r, d = p.level - t.heightAt(x, y);
          if (d >= p.shore[0] + 1 && d <= p.shore[1] + 2) { p = { ...p, at: [x, y], look: [x - Math.sin(a * 0.3927) * 30, y + Math.cos(a * 0.3927) * 30] }; break found; }
        }
      }
      const bed = t.heightAt(p.at[0], p.at[1]), y = p.fromBed !== undefined ? bed + p.fromBed + 8 : (p.level ?? 0) - p.depth;
      return { cam: [p.at[0], y, -p.at[1]], look: [p.look[0], y - 1, -p.look[1]] };
    }, [from]);
    await page.evaluate(async ([p, t]) => {
      const h = window.__accra.editor.host, dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2];
      h.camera.position.set(p[0], p[1], p[2]); h.cam.yaw = Math.atan2(-dx, -dz); h.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); h.cam.applyRotation();
      await new Promise((r) => setTimeout(r, 1500));
    }, [at.cam, at.look]);
    const v = await page.evaluate(async (sp) => window.__seaShow?.(sp), sp);
    if (!v) { console.log(`no ${sp} to show`); continue; }
    await shoot(`show-${sp.replace(':', '-')}`, v.cam, v.look);
    await page.evaluate(async () => window.__seaShow?.('clear'));
  }
} finally {
  await browser.close();
}
