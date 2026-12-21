// The palms' look check (.claude/skills/look-check), 12 Dec 2026: a coconut palm (straight and bent) and a royal palm
// placed with the editor's plants on Black Star Square's open ground (as tools/editor/palmshots.mjs does), and each one
// shot in the game from all round: the air (straight down from 25, 60 and 150 m, four obliques), far, middle distance
// and eye level from eight sides, under the crown looking up, the foot close, the crown close from its side and from
// above, an oblique from 30 m; with what the vegetation drew at each.
//   node tools/veg/kits/palmlook.mjs [--base=http://127.0.0.1:5271/] [--q=high] [--out=<dir>] [--only=coconut,royal]
//     [--sets=air,far,mid,eye,close] [--qset=...] [--sun=az,el] [--views=name,name]
// --sun: the sun's azimuth (degrees clockwise from north) and elevation (degrees), as tools/lightshots.mjs sets it;
// without it the game's own. --views: only the views named (after --sets). --hide=veg_trunk,veg_canopy: those of the
// trees' draws write nothing (to tell one part's faults from another's; the names are vegetation.ts's leaders').
// --noground: the terrain, the roads (the square's paving is a road surface) and their decals hidden; or one at a time
// with --noterrain and --nolayers=roads_,decals_ (scene objects by name prefix). --marks: magenta blocks beside each
// plant's foot, square to the foot_60 view, banded by height over groundAt (the height plants stand on).
// Shots: <out>/<palm>-<view>.jpg (default docs/screens/look/palms-<q>[-sun<az>_<el>], git-ignored).
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; }));
const base = args.base ?? 'http://127.0.0.1:5271/';
const q = args.q ?? 'high';
const sun = args.sun ? args.sun.split(',').map(Number) : null;
const out = args.out ?? join(ROOT, 'docs/screens/look', `palms-${q}${sun ? `-sun${sun[0]}_${sun[1]}` : ''}`);
const pick = args.views ? args.views.split(',') : null;
await mkdir(out, { recursive: true });
// (the street life and the sound off: only the plants are looked at)
const qset = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', 'traffic:0', 'people:0', 'birds:0', ...(args.qset ? [args.qset] : [])].join(',');
// species 6 coconut, 7 royal; size class 20 (scale 1.0); bend in steps of 4 degrees; facing in degrees from east
// (on the square's west edge, where no road bed lies under the feet (under 1 cm within 0.8 m): on the paving a plant
// stands 3 to 8 cm too low, as the plants' worker samples the ground without the bed, src/workers/gen.worker.ts)
const PLANTS = [
  { name: 'coconut', x: 3000, y: -6952, sp: 6, k: 20, bend: 0, yaw: 0, top: 12.6 },
  { name: 'bent', x: 3000, y: -6938, sp: 6, k: 20, bend: 6, yaw: 90, top: 12.4 },
  { name: 'royal', x: 3000, y: -6924, sp: 7, k: 20, bend: 0, yaw: 0, top: 12.8 },
];
// --ref=SP: a tree of species SP (0 street, 1 park, 2 elm, 3 small) stood 14 m south of the coconut, in every view of
// it, to judge the palms' colour against an Eden tree's in the same light (not shot on its own)
if (args.ref) PLANTS.push({ name: 'ref', x: 3000, y: -6966, sp: Number(args.ref), k: 20, bend: 0, yaw: 0, top: 8, ref: true });
const only = args.only ? args.only.split(',') : null;
const sets = args.sets ? args.sets.split(',') : ['air', 'far', 'mid', 'eye', 'close'];
const DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
// --fard=m: the far views' distance (140 m: a palm some 80 px tall; 180 m, 60 px, where --qset=vegImpostorPx:90 shows
// its impostor beside the crown the game draws there by default, to check a bake: tools/veg/impbake.mjs)
const fard = Number(args.fard ?? 140);
// a pose looking from (x, y, h over the ground) at (tx, ty, th): [x, y, h, heading clockwise from north, pitch]
const toward = (x, y, h, tx, ty, th) => {
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
  return [x, y, h, (Math.atan2(dx, dy) * 180) / Math.PI, (Math.atan2(th - h, d) * 180) / Math.PI];
};
function views(p) {
  const v = [];
  const at = (deg, d) => [p.x + d * Math.sin((deg * Math.PI) / 180), p.y + d * Math.cos((deg * Math.PI) / 180)];
  if (sets.includes('air')) {
    for (const h of [25, 60, 150]) v.push([`down${h}`, [p.x, p.y, p.top + h, 0, -89]]);
    for (const [k, deg] of [['n', 0], ['e', 90], ['s', 180], ['w', 270]]) { const [x, y] = at(deg, 45); v.push([`air_${k}`, toward(x, y, 40, p.x, p.y, p.top)]); }
    { const [x, y] = at(225, 30); v.push(['obl30', toward(x, y, 30, p.x, p.y, p.top * 0.5)]); }
  }
  if (sets.includes('far')) for (const [k, deg] of [['n', 0], ['e', 90], ['s', 180], ['w', 270]]) { const [x, y] = at(deg, fard); v.push([`far_${k}`, toward(x, y, 6, p.x, p.y, p.top * 0.6)]); }
  if (sets.includes('mid')) DIRS.forEach((k, i) => { const [x, y] = at(i * 45, 32); v.push([`mid_${k}`, toward(x, y, 6, p.x, p.y, p.top * 0.6)]); });
  if (sets.includes('eye')) DIRS.forEach((k, i) => { const [x, y] = at(i * 45, 7); v.push([`eye_${k}`, toward(x, y, 1.7, p.x, p.y, 2.2)]); });
  if (sets.includes('close')) {
    for (const deg of [30, 210]) { const [x, y] = at(deg, 2.2); v.push([`up_${deg}`, toward(x, y, 1.7, p.x, p.y, p.top + 1)]); }
    for (const deg of [60, 240]) { const [x, y] = at(deg, 2.6); v.push([`foot_${deg}`, toward(x, y, 1.7, p.x, p.y, 0.2)]); }
    for (const deg of [0, 120, 240]) { const [x, y] = at(deg, 7); v.push([`crown_${deg}`, toward(x, y, p.top + 0.8, p.x, p.y, p.top + 0.8)]); }
    for (const deg of [0, 180]) { const [x, y] = at(deg, 3.2); v.push([`apex_${deg}`, toward(x, y, p.top + 5, p.x, p.y, p.top + 0.8)]); }
    for (const deg of [90, 270]) { const [x, y] = at(deg, 2.4); v.push([`under_${deg}`, toward(x, y, p.top - 2.2, p.x, p.y, p.top + 0.6)]); }
    // where the stem meets the crown's foot, from its side at that height and from just under it
    for (const deg of [45, 225]) { const [x, y] = at(deg, 2.6); v.push([`joint_${deg}`, toward(x, y, p.top, p.x, p.y, p.top + 0.4)]); }
    // (2.2 m off: the near plane is 0.12 of the height above the ground, 1.3 m up here, src/main.ts; from 1.2 m it cut
    // the stem's near side away)
    { const [x, y] = at(135, 2.2); v.push(['joint_under', toward(x, y, p.top - 1.8, p.x, p.y, p.top + 0.2)]); }
    { const [x, y] = at(150, 1.6); v.push(['bark', toward(x, y, 1.6, p.x, p.y, 1.8)]); }
  }
  return pick ? v.filter(([n]) => pick.includes(n)) : v;
}

const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=${q}&qset=${qset}#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor && window.__accra.veg, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  if (sun) await page.evaluate(([az, el]) => window.__accra.lighting?.setSunAngles(az, el), sun);
  if (args.noground) await page.evaluate(() => window.__accra.setTerrain({ terrainVisible: false, layers: { roads_: false, decals_: false } }));
  if (args.noterrain) await page.evaluate(() => window.__accra.setTerrain({ terrainVisible: false }));
  if (args.nolayers) await page.evaluate((ls) => window.__accra.setTerrain({ layers: Object.fromEntries(ls.map((l) => [l, false])) }), args.nolayers.split(','));
  if (args.hide) await page.evaluate((names) => {
    for (const g of [window.__accra.veg.group, window.__accra.veg.farGroup]) g?.traverse((ob) => {
      if (!names.includes(ob.name)) return;
      for (const m of [ob.material, ob.customDepthMaterial].filter(Boolean)) { m.colorWrite = false; m.depthWrite = false; }
    });
  }, args.hide.split(','));
  // the plants, as Place Plant puts them (into the block's plant edits, the block built again)
  await page.evaluate(async ([plants, marks]) => {
    const ed = window.__accra.editor, s = ed.store.getState(), m = await import('/src/editor/ext/plants/module.tsx');
    const blocks = await import('/src/editor/modules/blocks.tsx');
    for (const p of plants) {
      const key = blocks.blockAt(p.x, p.y);
      s.addEntity(m.plantEntity(`plant-look-${p.x}-${p.y}`, key, { x: p.x, y: p.y, sp: p.sp, k: p.k, w: 4, h: 1, tone: 0, bend: p.bend, yaw: p.yaw }, { placed: true }), false, 'Place plant');
    }
    if (marks) {
      let scene = window.__accra.veg.group; while (scene.parent) scene = scene.parent;
      const THREE = await import('/node_modules/.vite-look/deps/three.js');
      // (posts beside the foot, square to the foot_60 view, banded: black below groundAt, then magenta 0 to 2 cm, cyan
      // 2 to 5, yellow 5 to 10, white 10 to 20)
      const bands = [[-0.1, 0, 0x000000], [0, 0.02, 0xff00ff], [0.02, 0.05, 0x00ffff], [0.05, 0.1, 0xffff00], [0.1, 0.2, 0xffffff]];
      for (const p of plants) for (const deg of [150, 330]) for (const r of [0.45, 0.6]) {
        const a = (deg * Math.PI) / 180, bx = p.x + r * Math.sin(a), by = p.y + r * Math.cos(a), g = window.__accra.groundAt(bx, by);
        for (const [lo, hi, col] of bands) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, hi - lo, 0.02), new THREE.MeshBasicMaterial({ color: col }));
          m.position.set(bx, g + (lo + hi) / 2, -by); m.name = 'look_mark'; scene.add(m);
        }
      }
    }
    window.__accra.look(3024, -6990, 1.7, 0, 12);
    await new Promise((r) => setTimeout(r, 4000));
    await window.__accra.idle(60000);
  }, [PLANTS, !!args.marks]);
  for (const p of PLANTS.filter((p) => !p.ref && (!only || only.includes(p.name)))) {
    for (const [name, pose] of views(p)) {
      const st = await page.evaluate(async (pose) => {
        window.__accra.look(...pose);
        await new Promise((r) => setTimeout(r, 2000));
        await window.__accra.idle(30000);
        await new Promise((r) => setTimeout(r, 700));
        const v = window.__accra.stats().veg;
        return v ? `cards ${v.cards}, mid ${Math.round(v.mid)}, far ${Math.round(v.far)}` : '';
      }, pose);
      await page.screenshot({ path: join(out, `${p.name}-${name}.jpg`), type: 'jpeg', quality: 88 });
      console.log(`${p.name}-${name}`.padEnd(22) + st);
    }
  }
  console.log(errors.length ? `console errors: ${errors.length}\n  ${errors.slice(0, 12).join('\n  ')}` : 'no console errors');
} finally {
  await browser.close();
}
