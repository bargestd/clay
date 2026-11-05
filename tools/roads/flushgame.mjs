// In the game (`?game=1`): do the player's feet and a car's wheels stand on the road as drawn? (Kobina, 5 Nov 2026:
// "car, motor bike, bicycle wheels and peoples foots sinking below the road onto the ground which is considered the
// floor".) The game stands everything on its collision: the ground as a heightfield of the terrain mesh's own corners
// (src/gen/collide.ts) and what rises over it. At a start pose the player is put on foot (the dev key 3), then in a car
// (key 1) and driven a few metres; each time the drawn surface under them (the road base and street detail meshes)
// is read against the ground as drawn (MeshGround, the heightfield) and the feet's ankle joints against both, and a
// picture is taken from low beside them (--shots).
//   node tools/roads/flushgame.mjs [--url=http://127.0.0.1:5233/] [--bm=kwame-nkrumah-interchange] [--q=high] [--shots=DIR]
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5233/');
const bm = opt('bm', 'kwame-nkrumah-interchange');
const shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const pj = JSON.parse(readFileSync(new URL('../../public/data/v1/npc/people.json', import.meta.url)));
const heads = pj.bones.map((b) => b.head);

const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.text().startsWith('dbg')) console.log('  ', m.text()); });
  await page.goto(`${url}?harness=1&q=${opt('q', 'high')}&bm=${bm}&view=low&game=1`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  // what is under a point: the drawn road surfaces (highest within 1 m below `h`) and the ground as drawn
  const probe = (pts) => page.evaluate(async ([pts, heads]) => {
    const { TerrainSampler, MeshGround } = await import('/src/gen/terrainSampler.ts');
    const A = window.__accra, drawn = new MeshGround(new TerrainSampler(A.life.o.terrain), A.life.o.bed);
    let root = A.life.group;
    while (root.parent) root = root.parent;
    const meshes = [];
    root.traverse((o) => { if (o.isMesh && o.visible && /^(roads_|detail_)\d/.test(o.name)) meshes.push(o); });
    const under = (x, y, h) => {
      let best = -Infinity;
      for (const o of meshes) {
        const P = o.geometry.attributes.position.array, I = o.geometry.index.array, m = o.matrixWorld.elements, bb = o.geometry.boundingBox;
        if (bb && (x < bb.min.x + m[12] - 1 || x > bb.max.x + m[12] + 1 || -y < bb.min.z + m[14] - 1 || -y > bb.max.z + m[14] + 1)) continue;
        for (let k = 0; k + 2 < I.length; k += 3) {
          const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
          const ax = P[a] + m[12], ay = -(P[a + 2] + m[14]), bx = P[b] + m[12], by = -(P[b + 2] + m[14]), cx = P[c] + m[12], cy = -(P[c + 2] + m[14]);
          if (Math.max(ax, bx, cx) < x || Math.min(ax, bx, cx) > x || Math.max(ay, by, cy) < y || Math.min(ay, by, cy) > y) continue;
          const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          if (Math.abs(d) < 1e-9) continue;
          const wa = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, wb = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, wc = 1 - wa - wb;
          if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
          const z = wa * (P[a + 1] + m[13]) + wb * (P[b + 1] + m[13]) + wc * (P[c + 1] + m[13]);
          if (z <= h + 1 && z > best) best = z;
        }
      }
      return best;
    };
    return pts.map(([x, y, h]) => ({ road: under(x, y, h), ground: drawn.at(x, y) }));
  }, [pts, heads]);
  const player = () => page.evaluate((heads) => {
    const s = window.__accra.game.snapshot;
    for (let i = 0; i < s[16]; i++) {
      const o = 576 + i * 308, r = o + 20;
      if (s[o + 9] > 0.5) continue;                        // (a street person)
      const bone = (b) => { const h = heads[b], m = r + b * 12; return [0, 1, 2].map((k) => s[m + k * 4] * h[0] + s[m + k * 4 + 1] * h[1] + s[m + k * 4 + 2] * h[2] + s[m + k * 4 + 3]); };
      if (window.__flushDebug) console.log('dbg root', s[o], s[o + 1], s[o + 2], 'origin', s[1], s[2], 'hips', bone(0).join(','), 'footL', bone(13).join(','));
      // (the joints in the person's own frame, about their root: its height added, its turn left out across, a few cm)
      return [13, 16].map((b) => { const p = bone(b); return [s[o] + p[0] + s[1], -(s[o + 2] + p[2] - s[2]), s[o + 1] + p[1]]; });
    }
    return null;
  }, heads);
  const look = (x, y, h, hd, pitch) => page.evaluate(([x, y, h, hd, pitch]) => { const A = window.__accra; A.game.setView('editor'); A.look(x, y, h, hd, pitch); }, [x, y, h, hd, pitch]);
  const back = () => page.evaluate(() => window.__accra.game.setView('follow'));

  // what the collision cost to build (src/game/game.ts stats: a chunk's three parts, ms, smoothed; the longest)
  const cs = await page.evaluate(() => { const st = window.__accra.game.stats; return { ms: st.buildMs.map((v) => +(+v).toFixed(1)), max: +st.buildMax.toFixed(1), built: st.built, colliders: st.colliders }; });
  console.log(`collision: ${cs.built} parts built, ms a part (ground, road base, street detail) ${JSON.stringify(cs.ms)}, longest ${cs.max} ms, ${cs.colliders} colliders`);
  // on foot
  if (opt('debug', '')) await page.evaluate(() => { window.__flushDebug = true; });
  await page.evaluate(() => window.__accra.game.press(4096));
  await page.waitForTimeout(4000);
  const feet = await player();
  if (feet) {
    const u = await probe(feet);
    feet.forEach((f, i) => console.log(`foot ${i ? 'R' : 'L'} at (${f[0].toFixed(1)}, ${f[1].toFixed(1)}): ankle ${(f[2] - u[i].road).toFixed(3)} m over the drawn road surface, `
      + `${(f[2] - u[i].ground).toFixed(3)} m over the ground as drawn (the heightfield); the road over that ground ${((u[i].road - u[i].ground) * 100).toFixed(1)} cm`));
    if (shots) {
      const [x, y] = feet[0];
      await look(x - 2.0, y, 0.9, 90, -22);
      await page.evaluate(() => window.__accra.idle(30000));
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${shots}/feet.png` });
      await back();
    }
  } else console.log('no player on foot');

  // a car
  await page.evaluate(() => window.__accra.game.press(1024));
  await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(2500);
  const car = await page.evaluate(() => { const s = window.__accra.game.snapshot; return [s[64] + s[1], -(s[66] - s[2]), s[65]]; });
  const cu = (await probe([[car[0], car[1], car[2]]]))[0];
  console.log(`car at (${car[0].toFixed(1)}, ${car[1].toFixed(1)}): the road under it ${((cu.road - cu.ground) * 100).toFixed(1)} cm over the ground as drawn (the heightfield its wheels stand on)`);
  if (shots) {
    await look(car[0] - 3.2, car[1], 0.7, 90, -10);
    await page.evaluate(() => window.__accra.idle(30000));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/car.png` });
    await look(car[0], car[1] - 2.6, 0.45, 0, -9);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/wheel.png` });
  }
} finally {
  await browser.close();
}
