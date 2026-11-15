// Do the cars stand on the road as drawn? At each pose, every vehicle in the street-life snapshot within --r metres of
// the pose is compared with the road surface under it as the page drew it (a ray down onto the road and structure
// meshes, from 3 m over the car), or with the terrain where no road mesh is under it. Reports per pose the count, the
// worst sunk and worst floating, and the cars more than 0.25 m into the road or 0.4 m over it (Kobina, 29 Oct 2026:
// "the car sinks below the road" on decks and beside the Ako Adjei cutting).
//   node tools/roads/sinkcheck.mjs --base=http://127.0.0.1:5209/ [--poses=ako,dimples] [--r=450] [--q=high]
// Poses: x, y, agl, heading, pitch (local metres); the built-in ones are the cuttings and a few decks.
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const POSES = {
  ako: [3140, -4105, 14, 128, -18],          // Ako Adjei: the cutting and its slip roads
  dimples: [600, 560, 25, 82, -20],          // Dimples over the N1 (the ring at 683, 574)
  legon: [4421, 4400, 30, 0, -25],           // the N4 under the Legon roundabout
  tq: [4828, 1445, 30, 300, -20],            // Tetteh Quarshie
  circle: [500, -4450, 30, 0, -25],          // Kwame Nkrumah Interchange
  harbour: [22837, 8128, 25, 0, -20],        // Harbour Road over the Tema Motorway (Community 9)
  achimota: [-1080, 1125, 25, 95, -15],      // Achimota Forest Road over the N6
  tantra: [-2930, 3833, 20, 320, -20],       // the N6 under the Tantra Hills roundabout
};
const want = (args.poses ?? Object.keys(POSES).join(',')).split(',');
const R = Number(args.r ?? 450);
const base = args.base ?? 'http://127.0.0.1:5209/';
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  for (const id of want) {
    const p = POSES[id];
    if (!p) { console.error('no pose', id); continue; }
    await page.evaluate((q) => window.__accra.look(...q), p);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(12000);              // (the cars in range ask for their roads' heights a step or two later)
    const r = await page.evaluate(async ([px, py, rr]) => {
      const T = await import('/node_modules/three/build/three.module.js');
      const life = window.__accra.life;
      let s = life.group;
      while (s.parent) s = s.parent;
      const meshes = [];
      s.traverse((o) => { if (o.isMesh && /^(roads_|struct_|landmark_cut)/.test(o.name)) meshes.push(o); });
      const f = life.tex.image.data, ox = f[2], oy = f[3], start = f[10], n = f[11];
      const rc = new T.Raycaster();
      rc.far = 6;
      const d = [];
      const worst = [];
      for (let k = 0; k < n; k++) {
        const o = (start + k * 3 + 1) * 4;
        const x = f[o] + ox, h = f[o + 1], y = -f[o + 2] + oy;
        if (Math.hypot(x - px, y - py) > rr) continue;
        rc.set(new T.Vector3(x, h + 3, -y), new T.Vector3(0, -1, 0));
        const hit = rc.intersectObjects(meshes, false)[0];
        const v = hit ? h - hit.point.y : h - window.__accra.groundAt(x, y);
        d.push(v);
        if (v < -0.25 || v > 0.4) worst.push([Math.round(x), Math.round(y), +v.toFixed(2)]);
      }
      return { n: d.length, below: d.length ? Math.min(...d) : 0, above: d.length ? Math.max(...d) : 0, worst };
    }, [p[0], p[1], R]);
    if (r.worst.length) bad++;
    console.log(`${id.padEnd(9)} ${String(r.n).padStart(4)} cars: worst ${r.below.toFixed(2)} m into the road, ${r.above.toFixed(2)} m over it;`
      + ` ${r.worst.length} outside -0.25 / +0.4${r.worst.length ? ': ' + JSON.stringify(r.worst.slice(0, 8)) : ''}`);
  }
  console.log(bad ? `${bad} poses with cars off the road` : 'every car on the road (within 0.25 m below, 0.4 m above)');
} finally {
  await browser.close();
}
