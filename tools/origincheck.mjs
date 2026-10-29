// The physics' floating origin in the page (`?game=1`), after Kobina's report of 29 Oct 2026 ("when I cross one city
// block to the other, the transition is not seamless ... I usually end up on a position I don't expect and crash"):
// a car (the dev key 1) on the Tema Motorway (the Kwame Nkrumah Motorway, N1: names.json's line of it, straight for
// kilometres), driven east along it at up to --kmh until the origin has moved --moves times (wasm/accra-phys world.rs
// recentre: every kilometre). Every frame it reads the snapshot as the page
// draws it (the camera and the car in city coordinates: physics plus the snapshot's own origin) and tells, at each move
// and elsewhere: how far the camera moved in a frame beyond the car's own move (the old origin left the camera behind
// and it flew back from a kilometre away), which wheels stood on something, and the frame's interval and the snapshot's
// age (a long step at the move).
//   node tools/origincheck.mjs [--url=http://localhost:5199/] [--q=high] [--kmh=110] [--moves=1] [--shots=dir] [--trace] [--extra=&qset=...]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
// the motorway's first line from its start at Tetteh Quarshie, as points (east, north): names.json keeps a start and
// steps
const road = JSON.parse(readFileSync(new URL('../public/data/v1/names.json', import.meta.url))).roads.find((r) => r.n.startsWith('Kwame Nkrumah Motorway'));
const line = [];
for (let k = 0, x = 0, y = 0; k + 1 < road.l[0].length; k += 2) { x += road.l[0][k]; y += road.l[0][k + 1]; line.push([x, y]); }
const preset = opt('q', 'high');
const kmh = +opt('kmh', '110');
const moves = +opt('moves', '1');
const shots = opt('shots', '');
const trace = args.includes('--trace');
const extra = opt('extra', '');
if (shots) mkdirSync(shots, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text()); });
  // (the page starts with its camera over the motorway 600 m on from its second point, `#@east,north,agl,heading,pitch`:
  // the game puts the player on the road it looks at)
  const [a, b] = [line[1], line[2]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = 600 / len;
  const at = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], hd = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  // (`#@` takes latitude and longitude: the frame's transverse Mercator about 5.61 N, 0.22 W, near enough here as degrees
  // of so many metres; the game puts the player on the nearest road whatever the few metres)
  const lat = 5.61 + (at[1] - 25) / 110600, lon = -0.22 + at[0] / (111320 * Math.cos((5.61 * Math.PI) / 180));
  // (the street's cars and people left out of the game's physics: a slow lorry in the lane stopped the drive)
  await page.goto(`${url}?harness=1&q=${preset}&game=1&qset=gameTraffic:0${extra}#@${lat.toFixed(6)},${lon.toFixed(6)},30,${hd.toFixed(1)},-45`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  const where = await page.evaluate(() => { const s = window.__accra.game.snapshot; return [s[22], -s[23]]; });
  if (trace) console.log(`  the player at (${where.map((v) => v.toFixed(0))}), the motorway's point (${at.map((v) => v.toFixed(0))})`);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__accra.game.press(1024));
  await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async ([kmh, moves, trace, line]) => {
    const g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now();
    const k = g.input.keys;
    const s = () => g.snapshot;
    const me = () => { const c = s(); const qx = c[67], qy = c[68], qz = c[69], qw = c[70];
      return { x: c[64] + c[1], z: c[66] - c[2], fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: c[12] }; };
    const cam = () => { const c = s(); return { x: c[4] + c[1], z: c[6] - c[2] }; };
    // (along the motorway's line, 60 m ahead of the nearest point of it, kept as far to its side as the car began)
    const P = line.map(([e, n]) => [e, -n]);
    const near = (x, z) => { let best = null;
      for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
        if (!best || d < best.d) { const l = Math.sqrt(l2); best = { d, i, t, px, pz, ux: dx / l, uz: dz / l }; } }
      return best; };
    const m0 = me(), n0 = near(m0.x, m0.z), dir = Math.sign(m0.fx * n0.ux + m0.fz * n0.uz) || 1;
    const side = (m0.x - n0.px) * -n0.uz + (m0.z - n0.pz) * n0.ux;
    const steer = () => { const m = me(), n = near(m.x, m.z);
      const tx = n.px + n.ux * 60 * dir - n.uz * side, tz = n.pz + n.uz * 60 * dir + n.ux * side;
      const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz) || 1;
      const cross = (m.fx * dz - m.fz * dx) / d;
      for (const [c, on] of [['KeyW', m.v * 3.6 < kmh], ['KeyA', cross < -0.03], ['KeyD', cross > 0.03], ['KeyS', false]]) on ? k.add(c) : k.delete(c); };
    let ox = s()[1], oy = s()[2], pc = cam(), pm = me(), pt = now(), pTime = s()[0];
    const seen = [], trail = [];
    let worst = 0, wheelsOff = 0, frames = 0, longest = 0, staleMax = 0;
    const t0 = now();
    while (seen.length < moves && now() - t0 < 120000) {
      steer();
      await frame();
      const c = cam(), m = me(), t = now(), sn = s();
      const jump = Math.hypot(c.x - pc.x - (m.x - pm.x), c.z - pc.z - (m.z - pm.z));
      const wheels = (sn[93] >> 4) & 15;
      frames++;
      if (wheels !== 15) wheelsOff++;
      const dt = t - pt, stale = sn[0] === pTime ? dt : 0;
      if (sn[1] !== ox || sn[2] !== oy) {
        seen.push({ at: Math.round(m.x), kmh: Math.round(m.v * 3.6), from: [ox, oy], to: [sn[1], sn[2]], jump: +jump.toFixed(3), wheels, dt: +dt.toFixed(1), frames });
        ox = sn[1]; oy = sn[2];
      } else if (frames > 5) { worst = Math.max(worst, jump); longest = Math.max(longest, dt); staleMax = Math.max(staleMax, stale); }
      // (the frames round a move: their jumps too)
      if (seen.length && frames - seen[seen.length - 1].frames <= 30) seen[seen.length - 1].after = Math.max(seen[seen.length - 1].after ?? 0, +jump.toFixed(3));
      if (trace && frames % 300 === 0) trail.push(`${((t - t0) / 1000).toFixed(0)} s: (${m.x.toFixed(0)}, ${m.z.toFixed(0)}) ${(m.v * 3.6).toFixed(0)} km/h, origin (${sn[1]}, ${sn[2]})`);
      pc = c; pm = m; pt = t; pTime = sn[0];
    }
    for (const c of ['KeyW', 'KeyA', 'KeyD']) k.delete(c);
    return { seen, worst, wheelsOff, frames, longest, secs: (now() - t0) / 1000, colliders: s()[21], trail };
  }, [kmh, moves, trace, line]);
  for (const l of r.trail) console.log(`  ${l}`);
  for (const m of r.seen) {
    console.log(`origin (${m.from}) -> (${m.to}) at ${m.at} m east, ${m.kmh} km/h: the camera moved ${m.jump} m beyond the car in that frame, `
      + `${m.after} m at most in the 30 frames after; wheels down ${m.wheels.toString(2).padStart(4, '0')}; the frame ${m.dt} ms`);
  }
  console.log(`${r.frames} frames in ${r.secs.toFixed(1)} s (${r.colliders} colliders); elsewhere the camera's worst jump beyond the car ${r.worst.toFixed(3)} m, `
    + `the longest frame ${r.longest.toFixed(1)} ms; frames with a wheel off the ground ${r.wheelsOff}`);
  if (shots) await page.screenshot({ path: `${shots}/origin-after.png` });
} finally {
  await browser.close();
}
