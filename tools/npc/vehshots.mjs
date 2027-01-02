// Close looks at vehicles in the running game: the camera goes to a pose, picks a vehicle of a kind out of the
// simulation's snapshot (the nearest, moving or standing still) and stands beside it, a few frames in a row, so a
// model, its wheels and its lamps can be judged where they are drawn, in the game's own light.
//   node tools/npc/vehshots.mjs --out=veh-wip --at=kerb --kind=sedan [--still] [--moving] [--n=3] [--dist=7] [--side=35]
//   options: --base= --q=high --size=1600x900 --side= (degrees round from straight ahead of it: 0 its nose, 90 its
//   left side, 180 its tail) --height=1.3 (the camera's, above the vehicle's wheels) --fov=32 --every=0.2 (seconds
//   between frames) --pick=0 (0 nearest, 1 the next ...) --fwd= --left= (metres from its middle to look at) --taxi
//   --turning (its heading is changing) --dense (the
//   vehicle with the most others within 14 m of it: a queue, a full kerb) --driven (not a parked car: someone at the
//   wheel; with --still, one standing in traffic) --night --qset= --extra= --settle=8 --model= (a model by its name in
//   vehicles.json, as a converted car's id: --kind is then its role, and the files are named after it)
//   --freeze (the traffic held where it is: with --each, whatever drives by is shot as well)
//   --each (one of every model that stands within --within=120 m, all in one load of the game) --sides=60,150 (more than one --side)
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const KINDS = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'];
const base = args.base ?? 'http://127.0.0.1:5183/';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, 'tools/npc/poses.json'), 'utf8'));
const at = poses.find((p) => p.id === (args.at ?? 'kerb'));
const kind = args.kind === undefined ? -1 : KINDS.indexOf(args.kind);
// the model slots as src/npc/assets.ts fills them: the roles' own, then the converted cars (their role and their name)
const meta = await (await fetch(new URL('data/v1/npc/vehicles.json', base))).json();
// (the converted cars' slots after the eight built ones: N_MODEL 40, src/npc/layout.ts)
const conv = meta.models.filter((x) => x.role && x.role !== x.name && KINDS.includes(x.role)).slice(0, 32);
const SLOTS = [...KINDS.map((k) => ({ name: k, role: KINDS.indexOf(k) })), ...conv.map((x) => ({ name: x.name, role: KINDS.indexOf(x.role) }))];
const model = args.model === undefined ? -1 : SLOTS.findIndex((x) => x.name === args.model);
if (args.model !== undefined && model < 0) throw new Error(`no model ${args.model} in vehicles.json`);
const outDir = join(ROOT, 'docs/screens/citylife', args.out ?? 'veh-wip');
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}${args.qset ? '&qset=' + args.qset : ''}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [at.x, at.y, at.agl, at.heading, at.pitch]);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 60000, polling: 250 });
  await page.waitForTimeout(Number(args.settle ?? 8) * 1000);
  // (--freeze: time stands still, the camera does not: the moving ones can be gone round too)
  if (args.freeze) await page.evaluate(async () => { const m = await import('/src/core/freeze.ts'); m.setFrozen(true); });
  const filt = { kind, model, roles: SLOTS.map((x) => x.role), still: args.still ? 1 : 0, moving: args.moving ? 1 : 0, taxi: args.taxi ? 1 : 0, turning: args.turning ? 1 : 0, dense: args.dense ? 1 : 0, driven: args.driven ? 1 : 0 };
  // the vehicles' records, three texels each: the place before, the place now (x, height, z, yaw), colour, flags + 8 kind
  const find = (origin, pick, lock) => page.evaluate(([o, pk, lk, fl]) => {
    const f = window.__accra.life.u.uLife.value.image.data;
    const start = f[10], n = f[11], ox = f[2], oy = f[3];
    const found = [];
    for (let i = 0; i < n; i++) {
      const k = (start + i * 3) * 4;
      const kd = Math.floor(f[k + 9] / 8), flags = f[k + 9] - kd * 8;
      const moved = Math.hypot(f[k + 4] - f[k], f[k + 6] - f[k + 2]);
      const turned = Math.abs(f[k + 7] - f[k + 3]);
      if ((fl.kind >= 0 && (fl.roles[kd] ?? kd) !== fl.kind) || (fl.model >= 0 && kd !== fl.model) || (fl.still && moved > 0.002) || (fl.moving && moved < 0.05) || (fl.taxi && !(flags & 2))
        || (fl.turning && (turned < 0.012 || moved < 0.03)) || (fl.driven && f[k + 11] < -0.5)) continue;
      const e = f[k + 4] + ox, nn = oy - f[k + 6];
      found.push({ e, n: nn, z: f[k + 5], h: f[k + 7], kind: kd, moved, steer: (f[k + 10] - Math.floor(f[k + 10]) - 0.5) * 1.4, d: Math.hypot(e - o[0], nn - o[1]) });
    }
    if (lk) found.sort((a, b) => Math.hypot(a.e - lk.e, a.n - lk.n) - Math.hypot(b.e - lk.e, b.n - lk.n));
    else if (fl.dense) {
      for (const a of found) a.near = found.reduce((k, b) => k + (Math.hypot(a.e - b.e, a.n - b.n) < 14 ? 1 : 0), 0);
      found.sort((a, b) => b.near - a.near || a.d - b.d);
    } else found.sort((a, b) => a.d - b.d);
    return found[lk ? 0 : pk] ?? null;
  }, [origin, pick, lock, filt]);
  if (args.each) {
    // every model about, the nearest of each, and each from every side asked for
    const near = new Map();
    for (let k = 0; k < 400; k++) { const w = await find([at.x, at.y], k, null); if (!w || w.d > Number(args.within ?? 120)) break; if (!near.has(w.kind)) near.set(w.kind, w); }
    for (const w of near.values()) for (const [j, s] of String(args.sides ?? args.side ?? 60).split(',').map(Number).entries()) {
      const a = (s * Math.PI) / 180, d = Number(args.dist ?? 7), v = (await find([at.x, at.y], 0, w)) ?? w, ce = v.e + d * Math.sin(v.h + a), cn = v.n - d * Math.cos(v.h + a), fwd = Number(args.fwd ?? 0);
      const te = v.e + fwd * Math.sin(v.h), tn = v.n - fwd * Math.cos(v.h);
      await page.evaluate(([x, y, h, hd, fv, aim, dd]) => { const A = window.__accra; A.look(x, y, h, hd, 0); const c = A.life.o.camera; c.fov = fv; c.updateProjectionMatrix(); A.look(x, y, h, hd, (Math.atan2(aim - c.position.y, dd) * 180) / Math.PI); },
        [ce, cn, Math.max(1.62, Number(args.height ?? 1.3)), (Math.atan2(te - ce, tn - cn) * 180) / Math.PI, Number(args.fov ?? 32), v.z + Number(args.aim ?? 0.75), d]);
      await page.waitForTimeout(j ? 500 : 1400);
      await page.screenshot({ path: join(outDir, `${SLOTS[w.kind]?.name ?? w.kind}-${s}.jpg`), type: 'jpeg', quality: 90 });
    }
    console.log([...near.keys()].map((k) => SLOTS[k]?.name ?? k).join(' ')); await browser.close(); process.exit(0);
  }
  let who = await find([at.x, at.y], Number(args.pick ?? 0), null);
  if (!who) throw new Error(`no ${args.kind ?? 'vehicle'} near ${at.id}`);
  const dist = Number(args.dist ?? 7), side = (Number(args.side ?? 35) * Math.PI) / 180;
  const fov = Number(args.fov ?? 32), up = Number(args.height ?? 1.3);
  for (let k = 0; k < Number(args.n ?? 3); k++) {
    who = (await find([at.x, at.y], 0, who)) ?? who;
    // it faces east sin h, north -cos h; the camera stands `side` round from its nose and looks back at it (at a point
    // --fwd= metres ahead of its middle and --left= to its left: a driver's seat, a mirror)
    const fwd = Number(args.fwd ?? 0), left = Number(args.left ?? 0);
    const te = who.e + fwd * Math.sin(who.h) + left * Math.cos(who.h), tn = who.n - fwd * Math.cos(who.h) + left * Math.sin(who.h);
    const ce = te + dist * Math.sin(who.h + side), cn = tn - dist * Math.cos(who.h + side);
    const heading = (Math.atan2(te - ce, tn - cn) * 180) / Math.PI;
    const aimed = await page.evaluate(([x, y, a, hd, fv, aim]) => {
      window.__accra.look(x, y, a, hd, 0);
      const c = window.__accra.life.o.camera; c.fov = fv; c.updateProjectionMatrix();
      // at its middle by its own height in the scene (the ground under the camera may be a kerb higher)
      const pt = (Math.atan2(aim[0] - c.position.y, aim[1]) * 180) / Math.PI;
      window.__accra.look(x, y, a, hd, pt);
      return pt;
    }, [ce, cn, Math.max(1.62, up), heading, fov, [who.z + Number(args.aim ?? 0.75), dist]]);
    await page.waitForTimeout(k === 0 ? 2500 : Number(args.every ?? 0.2) * 1000);
    const file = join(outDir, `${args.name ?? args.model ?? args.kind ?? 'veh'}-${k}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
    console.log(`${file.replace(ROOT, '')}  ${SLOTS[who.kind]?.name ?? who.kind}, moved ${who.moved.toFixed(3)} m a step, steering ${who.steer.toFixed(2)}, pitch ${aimed.toFixed(1)}`);
  }
} finally {
  await browser.close();
}
