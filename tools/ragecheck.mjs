// Road rage in the page (`?game=1`, Quality.gameRage; wasm/accra-phys rage.rs, gesture.rs; src/game/graphs/
// road.rage.graph.json), against the game's dev server (:5199), in headless Chromium (the Browser pane gets no frames
// while hidden). The graphs' events come from the worker's log (?gamelog):
//   1. on foot, Q with nobody in front: the player rages (how high the hands go, against the seconds before);
//   2. on foot, walked into the nearest street person, then again: bumped (they are taken and argue), bumped again
//      (they shove, the player staggers);
//   3. a car (the dev key 1) and the player at its wheel: drawn there as themselves (a person's record at the seat,
//      the stand-in driver not drawn); seen from beside the driver's window, then Q (the horn and the seated rage);
//   4. driven past street people at about 30 km/h, a metre and a half off them: near misses, the people taken, their
//      states, handed back.
// Screenshots of each into --shots (a folder outside the repository).
//   node tools/ragecheck.mjs [--url=http://localhost:5199/] [--bm=kwame-nkrumah-interchange] [--q=high] [--shots=dir] [--extra=&qset=k:v]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const bm = opt('bm', 'kwame-nkrumah-interchange');
const preset = opt('q', 'high');
const shots = opt('shots', '');
const extra = opt('extra', '');
if (shots) mkdirSync(shots, { recursive: true });
// the rig's hands' heads (people.json), to read a hand's height from a person's live rows
const pj = JSON.parse(readFileSync(new URL('../public/data/v1/npc/people.json', import.meta.url)));
const hands = [7, 10].map((b) => pj.bones[b].head);

const HELPERS = `((hands) => {
  const A = window.__accra, g = A.game;
  window.__ev = [];
  window.__t = {
    me() { const s = g.snapshot, x = s[64] + s[1], z = s[66] - s[2], qx = s[67], qy = s[68], qz = s[69], qw = s[70];
      return { x, z, fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: s[12], mode: s[3] }; },
    /** the game's people: slot, state (0 up, 1 down, 2 getting up, 3 at the wheel), from the street, feet, the hands' highest */
    chars() { const s = g.snapshot, out = []; for (let i = 0; i < s[16]; i++) { const o = 576 + i * 308, r = o + 20;
      const hp = [7, 10].map((b, k) => { const h = hands[k], m = r + b * 12; return [0, 1, 2].map((i) => s[m + i * 4] * h[0] + s[m + i * 4 + 1] * h[1] + s[m + i * 4 + 2] * h[2] + s[m + i * 4 + 3]); });
      out.push({ slot: s[o + 8], state: s[o + 6], street: s[o + 9] > 0.5, x: s[o] + s[1], y: s[o + 1], z: s[o + 2] - s[2], yaw: s[o + 3], hand: Math.max(hp[0][1], hp[1][1]), hands: hp }); } return out; },
    people() { const f = A.life.kit.snapshot(); if (!f) return []; const ox = f[2], oy = f[3], start = f[12], n = f[13], out = [];
      for (let k = 0; k < n; k++) { const o = (start + k * 6) * 4; if (f[o + 14] < 0) continue; out.push({ x: f[o + 4] + ox, z: f[o + 6] - oy }); }
      return out; },
    /** the player on foot (the one of the game's not from the street), the camera's view along the ground */
    player() { return this.chars().find((c) => !c.street); },
    view() { const s = g.snapshot, qx = s[7], qy = s[8], qz = s[9], qw = s[10]; return { x: -2 * (qx * qz + qw * qy), z: -(1 - 2 * (qx * qx + qy * qy)) }; },
    keys(w, a, d, s) { const k = g.input.keys; for (const [c, on] of [['KeyW', w], ['KeyA', a], ['KeyD', d], ['KeyS', s]]) on ? k.add(c) : k.delete(c); },
    steer(x, z, kmh) { const me = this.me(), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1, cross = (me.fx * dz - me.fz * dx) / d;
      this.keys(me.v * 3.6 < kmh, cross < -0.04, cross > 0.04, false); },
    /** turns the camera (and so the way the player walks) a part of the way to face (x, z) from (fx, fz) */
    face(fromX, fromZ, x, z) { const v = this.view(), h0 = Math.atan2(v.x, -v.z), h1 = Math.atan2(x - fromX, -(z - fromZ));
      let d = h1 - h0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.input.lookX += d * 0.25; return d; },
    events(name) { return window.__ev.filter((e) => e.name === name); },
  };
})`;

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => {
    const t = m.text();
    const ev = /^\[game\] (\w+) (.*)$/.exec(t);
    if (ev) void page.evaluate(([name, a]) => window.__ev?.push({ name, a: a.split(' ').map(Number), t: performance.now() }), [ev[1], ev[2]]).catch(() => {});
    else if (m.type() === 'error') console.log('  console:', t);
  });
  await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low&game=1&gamelog=1${extra}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.evaluate(`${HELPERS}(${JSON.stringify(hands)})`);
  await page.waitForTimeout(3000);
  const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}` }); };
  /** the editor's camera 4 m to the side of a point (city x, z) and the way it looks along (fx, fz), at chest height */
  const side = (x, z, fx, fz, d = 4) => page.evaluate(([x, z, fx, fz, d]) => {
    const A = window.__accra;
    A.game.setView('editor');
    const cx = x - fz * d, cz = z + fx * d;
    A.look(cx, -cz, 1.5, (Math.atan2(x - cx, -(z - cz)) * 180) / Math.PI, -8);
  }, [x, z, fx, fz, d]);

  // ---- 1. Q on foot, nobody in front
  const r1 = await page.evaluate(async () => {
    const t = window.__t, g = window.__accra.game, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // (how high the hands go, and how far they move: each hand's box over the time, the larger's diagonal)
    const watch = async (ms) => {
      let h = 0; const lo = [[9, 9, 9], [9, 9, 9]], hi = [[-9, -9, -9], [-9, -9, -9]];
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        const p = t.player();
        if (p) { h = Math.max(h, p.hand); p.hands.forEach((q, k) => q.forEach((v, i) => { lo[k][i] = Math.min(lo[k][i], v); hi[k][i] = Math.max(hi[k][i], v); })); }
        await new Promise((r) => requestAnimationFrame(r));
      }
      return { h, moved: Math.max(...[0, 1].map((k) => Math.hypot(...[0, 1, 2].map((i) => hi[k][i] - lo[k][i])))) };
    };
    const before = await watch(2000);
    g.press(8192);
    const after = await watch(3000);
    return { before, after };
  });
  console.log(`1. Q on foot: the player's hands up to ${r1.after.h.toFixed(2)} m, moving over ${r1.after.moved.toFixed(2)} m (the 2 s before: ${r1.before.h.toFixed(2)} m, ${r1.before.moved.toFixed(2)} m)`);
  await page.evaluate(() => window.__accra.game.press(8192));
  await page.waitForTimeout(900);
  await shot('1-rage-on-foot.png');
  await page.waitForTimeout(2500);

  // ---- 2. a street person close in front: Q shoves them (they become the game's, stagger and rage back); then walked
  // into while they still rage: bumped while gesturing, they shove the player back, who staggers
  const r2 = await page.evaluate(async () => {
    const t = window.__t, g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r));
    const t0 = performance.now(), sec = () => (performance.now() - t0) / 1000;
    let target = null, near = Infinity, since = performance.now(), q = null, taken = null, bump = null;
    // (people the player could not get nearer to in 1.5 s, something in the way: passed over)
    const blocked = [];
    while (sec() < 45 && !bump) {
      await frame();
      const me = t.player();
      if (!me) break;
      const mine = t.chars().find((c) => c.street && c.state !== 3);
      if (mine && !taken) taken = { s: sec() };
      if (q && !mine && sec() > q.s + 1) q = null;              // (they stepped aside before Q: again)
      if (!q && !mine) {
        // anyone of the street's within 1.3 m ahead: Q
        const v = t.view();
        const close = t.people().find((p) => { const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); return d < 1.3 && dx * v.x + dz * v.z > 0.3 * d; });
        if (close) { g.press(8192); q = { s: sec() }; t.keys(false, false, false, false); continue; }
      }
      if (mine) target = mine;
      else {
        let best = null, bd = 30;
        for (const p of t.people()) {
          const d = Math.hypot(p.x - me.x, p.z - me.z);
          if (d < bd && !blocked.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 3)) { bd = d; best = p; }
        }
        if (best && (!target || Math.hypot(best.x - target.x, best.z - target.z) > 1.5)) { near = Infinity; since = performance.now(); }
        target = best;
      }
      if (target && !mine) {
        const d = Math.hypot(target.x - me.x, target.z - me.z);
        if (d < near - 0.3) { near = d; since = performance.now(); }
        else if (performance.now() - since > 1500) { blocked.push({ x: target.x, z: target.z }); target = null; near = Infinity; since = performance.now(); }
      }
      // (once Q has taken them, a moment for the shove before walking into them)
      if (!target || (taken && sec() < taken.s + 1.2)) { t.keys(false, false, false, false); continue; }
      const off = t.face(me.x, me.z, target.x, target.z);
      t.keys(Math.abs(off) < 0.5, false, false, false);
      const e = t.events('personBumped');
      if (e.length) bump = { s: sec(), a: e[e.length - 1].a };
    }
    t.keys(false, false, false, false);
    window.__t.shoveAt = performance.now();
    // the player's hands over the 2 s after (a stagger moves the whole body)
    let lo = 9, hi = -9;
    const t1 = performance.now();
    while (performance.now() - t1 < 2000) { const p = t.player(); if (p) for (const h of p.hands) { lo = Math.min(lo, h[2]); hi = Math.max(hi, h[2]); } await frame(); }
    return { q, taken, bump, sway: hi - lo, chars: t.chars().map((c) => `${c.street ? 'street' : 'player'}:${c.state}`).join(' ') };
  });
  console.log(`2. Q beside a street person: ${r2.q ? `pressed at ${r2.q.s.toFixed(1)} s` : 'nobody came close in 45 s'}; taken ${r2.taken ? `at ${r2.taken.s.toFixed(1)} s` : 'no'}; `
    + `walked into while they rage: ${r2.bump ? `bumped at ${r2.bump.s.toFixed(1)} s (person ${r2.bump.a[0]} by ${r2.bump.a[1]} at ${r2.bump.a[2].toFixed(1)} m/s); the player's hands then sway ${r2.sway.toFixed(2)} m fore and aft` : 'no bump'}; the game's people now ${r2.chars}`);
  if (r2.bump && shots) {
    // (they shove again on the next bump: a side view of that)
    const at = await page.evaluate(() => { const t = window.__t, p = t.player(), o = t.chars().find((c) => c.street); return o && p ? { x: (p.x + o.x) / 2, z: (p.z + o.z) / 2, fx: o.x - p.x, fz: o.z - p.z } : null; });
    if (at) {
      const l = Math.hypot(at.fx, at.fz) || 1;
      await side(at.x, at.z, at.fx / l, at.fz / l, 3.2);
      await page.waitForTimeout(700);
      await shot('2-side.png');
      await page.evaluate(() => window.__accra.game.setView('game'));
    }
  }
  await page.waitForTimeout(4000);

  // ---- 3. a car and the player at its wheel
  await page.evaluate(() => window.__accra.game.press(1024));
  await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
  await page.waitForTimeout(1500);
  const r3 = await page.evaluate(() => {
    const t = window.__t, g = window.__accra.game;
    const seated = t.chars().find((c) => c.state === 3);
    const me = t.me();
    const drv = [...(g.draw?.veh?.values() ?? [])].map((v) => v.drv.some((m) => m.visible));
    return { seated, me, standIn: drv };
  });
  console.log(`3. at the wheel: drawn as a person in the seat ${r3.seated ? `yes (hips' root ${r3.seated.y.toFixed(2)} m up, the car at ${r3.me.x.toFixed(1)}, ${r3.me.z.toFixed(1)})` : 'no'}; the stand-in driver drawn: ${JSON.stringify(r3.standIn)}`);
  await shot('3-chase.png');
  // the editor's camera beside the driver's door (the left: they drive on the right), level with the window
  await page.evaluate(({ me }) => {
    const A = window.__accra, g = A.game;
    g.setView('editor');
    const lx = me.fz, lz = -me.fx;          // (the car's left along the ground: its forward turned anticlockwise)
    const x = me.x + lx * 3.2 + me.fx * 0.4, z = me.z + lz * 3.2 + me.fz * 0.4;
    const heading = (Math.atan2(me.x - x, -(me.z - z)) * 180) / Math.PI;
    A.look(x, -z, 1.35, heading, -6);
  }, r3);
  await page.waitForTimeout(1200);
  await shot('3-seated.png');
  await page.evaluate(() => window.__accra.game.press(8192));
  await page.waitForTimeout(1300);
  await shot('3-seated-rage.png');
  const hornHeard = await page.evaluate(() => window.__accra.game.note);
  await page.evaluate(() => window.__accra.game.setView('game'));
  await page.waitForTimeout(2500);

  // ---- 4. past street people at about 30 km/h, a metre and a half off them
  const r4 = await page.evaluate(async () => {
    const t = window.__t, frame = () => new Promise((r) => requestAnimationFrame(r));
    const t0 = performance.now(), had = t.events('nearMiss').length;
    let target = null, side = 0, states = [], taken = 0, given = 0, prev = 0;
    while (performance.now() - t0 < 40000 && t.events('nearMiss').length - had < 3) {
      // (after the first near miss, a pause for a side view of whoever it was: ragecheck's node side)
      if (t.events('nearMiss').length > had && !t.sideAt) {
        t.keys(false, false, false, false);
        const who = t.chars().find((c) => c.street);
        if (who) { t.sideAt = { x: who.x, z: who.z, fx: t.me().fx, fz: t.me().fz }; break; }
        t.sideAt = {};
      }
      await frame();
      const me = t.me(), nx = -me.fz, nz = me.fx;
      // the nearest street person ahead, kept while still ahead; aimed 2.4 m to the side of, on the side the car is
      if (!target || ((target.x - me.x) * me.fx + (target.z - me.z) * me.fz) < 2) {
        let best = null, bd = 60;
        for (const q of t.people()) {
          const dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz), along = dx * me.fx + dz * me.fz;
          if (along < 12 || d > bd || along / d < 0.85) continue;
          bd = d; best = q;
        }
        target = best;
        if (target) side = Math.sign((target.x - me.x) * nx + (target.z - me.z) * nz) || 1;
      }
      if (target) t.steer(target.x - nx * side * 2.4, target.z - nz * side * 2.4, 32); else t.keys(me.v * 3.6 < 25, false, false, false);
      const n = t.chars().filter((c) => c.street).length;
      if (n > prev) taken += n - prev; else if (n < prev) given += prev - n;
      prev = n;
      const st = t.chars().filter((c) => c.street).map((c) => c.state).join('');
      if (states[states.length - 1] !== st) states.push(st);
    }
    t.keys(false, false, false, false);
    return { s: (performance.now() - t0) / 1000, misses: t.events('nearMiss').slice(had).map((e) => e.a), taken, given, states };
  });
  const sv = await page.evaluate(() => window.__t.sideAt);
  if (sv?.x !== undefined) {
    await side(sv.x, sv.z, sv.fx, sv.fz, 4.5);
    await page.waitForTimeout(400);
    await shot('4-side-a.png');
    await page.waitForTimeout(900);
    await shot('4-side-b.png');
    await page.evaluate(() => window.__accra.game.setView('game'));
  }
  console.log(`4. driven past street people: ${r4.misses.length} near misses in ${r4.s.toFixed(0)} s (${r4.misses.map((a) => `person ${a[0]} by ${a[1]} at ${(a[2] * 3.6).toFixed(0)} km/h, ${a[6].toFixed(2)} m off`).join('; ')}); street people taken ${r4.taken}, handed back ${r4.given}; their states in turn ${r4.states.join(' > ') || '-'}`);
  await shot('4-after.png');
  await page.waitForTimeout(6000);
  console.log('end:', await page.evaluate(() => `${window.__accra.game.note}; events seen: ${[...new Set(window.__ev.map((e) => e.name))].join(', ')}`), hornHeard ? '' : '');
} finally {
  await browser.close();
}
