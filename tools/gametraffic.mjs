// The street and the game's player in the page (`?game=1`, Quality.gameTraffic; src/game/link.ts, wasm/accra-phys
// traffic.rs, wasm/accra-sim game.rs), against the game's dev server (:5199), in headless Chromium (the Browser pane
// gets no frames while hidden):
//   1. yield: the player's car stood in its lane for up to 20 s; the street's moving cars in that lane behind and ahead:
//      the least gap they leave, whether any drives into it, whether one has come to stand behind it;
//   2. crash: reversed into the car standing behind it (reverse tops out at 25 km/h), or else driven forward by an
//      autopilot steering at the nearest moving street car ahead at up to 45 km/h: taken or not, the player's speed
//      before and after, the taken car's paint and dents;
//   3. a person: driven at the nearest street person ahead at up to 20 km/h: taken, down, up, handed back;
//   4. (run second) a drift: from its lane up to 45 km/h, then S and the wheel left: the drift, the tyres' skid, marks, smoke;
//   5. off the road onto soft ground: worn tracks, and the grass's wear map in use.
// Screenshots of each into --shots (a folder outside the repository).
//   node tools/gametraffic.mjs [--url=http://localhost:5199/] [--bm=kwame-nkrumah-interchange] [--q=high] [--shots=dir] [--extra=&qset=k:v] [--uncapped]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const bm = opt('bm', 'kwame-nkrumah-interchange');
const preset = opt('q', 'high');
const shots = opt('shots', '');
/** more URL parameters (an A/B: --extra='&qset=tyreSmoke:0,tyreMarks:0') */
const extra = opt('extra', '');
if (shots) mkdirSync(shots, { recursive: true });

// helpers put into the page: the player's car, the street's cars and people from street life's last snapshot (the
// vehicles' run, the people's run), the game's own people, and an autopilot that steers at a point
const HELPERS = `(() => {
  const A = window.__accra, g = A.game;
  window.__t = {
    me() { const s = g.snapshot, x = s[64] + s[1], z = s[66] - s[2], qx = s[67], qy = s[68], qz = s[69], qw = s[70];
      return { x, z, fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: s[12], mode: s[3] }; },
    cars() { const f = A.life.kit.snapshot(); if (!f) return []; const ox = f[2], oy = f[3], start = f[10], n = f[11], out = [];
      for (let k = 0; k < n; k++) { const o = (start + k * 3) * 4; out.push({ x: f[o + 4] + ox, z: f[o + 6] - oy, vx: (f[o + 4] - f[o]) / 0.05, vz: (f[o + 6] - f[o + 2]) / 0.05, parked: f[o + 11] < 0 }); }
      return out; },
    people() { const f = A.life.kit.snapshot(); if (!f) return []; const ox = f[2], oy = f[3], start = f[12], n = f[13], out = [];
      for (let k = 0; k < n; k++) { const o = (start + k * 6) * 4; if (f[o + 14] < 0) continue; out.push({ x: f[o + 4] + ox, z: f[o + 6] - oy }); }
      return out; },
    /** the game's vehicles: slot, place, speed, paint */
    vehicles() { const s = g.snapshot, out = []; for (let i = 0; i < s[15]; i++) { const o = 64 + i * 32; out.push({ slot: s[o + 22], x: s[o] + s[1], z: s[o + 2] - s[2], v: s[o + 16], paint: s[o + 23] }); } return out; },
    /** the game's people: slot, state (0 up, 1 down, 2 getting up), from the street */
    chars() { const s = g.snapshot, out = []; for (let i = 0; i < s[16]; i++) { const o = 576 + i * 308; const x = s[o] + s[1], z = s[o + 2] - s[2]; out.push({ slot: s[o + 8], state: s[o + 6], street: s[o + 9] > 0.5, agl: s[o + 1] - A.groundAt(x, -z) }); } return out; },
    street() { const t = g.snapshot[30]; return { cars: t & 255, people: (t >> 8) & 255, taken: t >> 16 }; },
    keys(w, a, d, s) { const k = g.input.keys; for (const [c, on] of [['KeyW', w], ['KeyA', a], ['KeyD', d], ['KeyS', s]]) on ? k.add(c) : k.delete(c); },
    /** one frame of steering at (x, z), the throttle up to kmh */
    steer(x, z, kmh) { const me = this.me(), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1, cross = (me.fx * dz - me.fz * dx) / d;
      this.keys(me.v * 3.6 < kmh, cross < -0.06, cross > 0.06, false); },
    dented(slot) { const v = g.draw?.veh?.get(slot); return v ? v.dented : null; },
  };
})()`;

// (--uncapped: frame intervals that mean cost, for the drift's A/B)
const browser = await launchGpuBrowser({ uncapped: args.includes('--uncapped') });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text()); });
  await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low&game=1${extra}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.evaluate(HELPERS);
  await page.waitForTimeout(3000);
  console.log('street linked:', await page.evaluate(() => window.__accra.game.note));

  // a picture once the page says so
  const shotAt = (cond, name) => shots ? page.waitForFunction(cond, null, { timeout: 30000, polling: 50 }).then(() => page.screenshot({ path: `${shots}/${name}` })).catch(() => {}) : null;
  // ---- 1. yield
  await page.evaluate(() => window.__accra.game.press(1024));
  await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
  await page.waitForTimeout(1500);
  const y = await page.evaluate(async () => {
    const t = window.__t;
    let behind = Infinity, ahead = Infinity, into = 0, seen = 0, stopped = 0;
    for (let k = 0; k < 80 && !(stopped > 8 && k > 24); k++) {
      await new Promise((r) => setTimeout(r, 250));
      const me = t.me();
      for (const c of t.cars()) {
        if (c.parked) continue;
        const dx = c.x - me.x, dz = c.z - me.z, along = dx * me.fx + dz * me.fz, side = -dx * me.fz + dz * me.fx;
        if (Math.abs(side) > 1.4 || Math.abs(along) > 45) continue;
        seen++;
        const gap = Math.abs(along) - 4.5;
        if (gap < 0) into++;
        if (along < 0) { behind = Math.min(behind, gap); if (Math.hypot(c.vx, c.vz) < 0.3 && gap < 12) stopped++; } else ahead = Math.min(ahead, gap);
      }
    }
    return { seen, into, behind, ahead, stopped, street: t.street() };
  });
  console.log(`1. stood in its lane: ${y.seen} sightings of street cars in the lane within 45 m; least gap behind ${y.behind.toFixed(1)} m, ahead ${y.ahead.toFixed(1)} m; `
    + `${y.into} sightings inside the player's car; standing behind it within 12 m: ${y.stopped} sightings; colliders ${JSON.stringify(y.street)}`);
  if (shots) await page.screenshot({ path: `${shots}/1-yield.png` });

  // ---- 4. a drift: from where it stood in its lane, up to 45 km/h, then S and the wheel left 1.6 s (marks, smoke, the
  // drift's own number)
  const driftShot = shotAt(() => window.__t.driftAt && performance.now() - window.__t.driftAt > 900, '4-drift.png');
  const d = await page.evaluate(async () => {
    const t = window.__t, g = window.__accra.game, k = g.input.keys;
    const t0 = performance.now();
    while (performance.now() - t0 < 12000 && t.me().v * 3.6 < 45) { k.add('KeyW'); await new Promise((r) => requestAnimationFrame(r)); }
    k.delete('KeyW');
    const sn = g.snapshot, why = `mode ${sn[3]} gear ${sn[14]} rpm ${sn[13].toFixed(0)} after ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    const v0 = t.me().v * 3.6, segs0 = g.tyres?.segN ?? 0;
    t.driftAt = performance.now();
    let drift = 0, skid = 0, puffs = false, last = performance.now();
    const dt = [];
    k.add('KeyS'); k.add('KeyA');
    while (performance.now() - t.driftAt < 1600) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      dt.push(now - last);
      last = now;
      const s = g.snapshot;
      for (let i = 0; i < s[15]; i++) { const o = 64 + i * 32; if (s[o + 8] & 4) { drift = Math.max(drift, s[o + 30]); for (let w = 0; w < 4; w++) skid = Math.max(skid, s[o + 25 + w]); } }
      puffs ||= !!g.tyres?.puffs?.visible;
    }
    k.clear();
    dt.sort((a, b) => a - b);
    return { v0, v1: t.me().v * 3.6, drift, skid, marks: (g.tyres?.segN ?? 0) - segs0, puffs, why, p50: dt[dt.length >> 1], max: dt[dt.length - 1], frames: dt.length };
  });
  console.log(`   (${d.why})`);
  console.log(`4. drift from ${d.v0.toFixed(0)} km/h, S and left 1.6 s: drift ${d.drift.toFixed(2)}, tyres' skid up to ${d.skid.toFixed(2)}, ${d.marks} mark segments, smoke ${d.puffs ? 'drawn' : 'none'}, ${d.v1.toFixed(0)} km/h after; frames over it p50 ${d.p50.toFixed(2)} ms, longest ${d.max.toFixed(2)} (${d.frames} frames${args.includes('--uncapped') ? ', uncapped' : ', vsync'})`);
  await driftShot;

  // ---- 2. crash: back into the car standing behind, or forward into one ahead (a picture 0.4 s after the hit)
  const hitShot = shotAt(() => window.__t.hitAt && performance.now() - window.__t.hitAt > 400, '2-hit.png');
  const c = await page.evaluate(async (back) => {
    const t = window.__t;
    const t0 = performance.now(), taken0 = t.street().taken;
    let target = null, vMax = 0, hit = null, log = [];
    while (performance.now() - t0 < 20000) {
      await new Promise((r) => requestAnimationFrame(r));
      const me = t.me();
      if (!hit && back) {
        t.keys(false, false, false, true);
        vMax = Math.max(vMax, -me.v);
        if (t.street().taken > taken0) { hit = { at: (performance.now() - t0) / 1000, v: vMax * 3.6, target: 'behind' }; t.keys(false, false, false, false); t.hitAt = performance.now(); }
      } else if (!hit) {
        // the nearest ahead, kept once chosen while it is still listed near where it was
        let best = null, bd = 1e9;
        for (const c of t.cars()) {
          const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz);
          if (d < 6 || d > 70 || c.parked) continue;
          if ((dx * me.fx + dz * me.fz) / d < 0.8) continue;
          const sticky = target && Math.hypot(c.x - target.x, c.z - target.z) < 4 ? 0.5 : 1;
          if (d * sticky < bd) { bd = d * sticky; best = c; }
        }
        if (best) target = best;
        if (target) t.steer(target.x + target.vx * 0.3, target.z + target.vz * 0.3, 45); else t.keys(true, false, false, false);
        vMax = Math.max(vMax, me.v);
        if (t.street().taken > taken0) { hit = { at: (performance.now() - t0) / 1000, v: vMax * 3.6, target }; t.keys(false, false, false, false); t.hitAt = performance.now(); }
      } else if ((performance.now() - t0) / 1000 > hit.at + 6) break;
      if (hit && !hit.after && (performance.now() - t0) / 1000 > hit.at + 0.25) hit.after = Math.abs(me.v) * 3.6;
      if (log.length < 60 && (performance.now() - t0) / 1000 > log.length * 0.5) log.push(`${(me.v * 3.6).toFixed(0)}${target ? '' : '?'}`);
    }
    t.keys(false, false, false, false);
    const wrecks = t.vehicles().filter((v) => v.paint > 0);
    return { hit, wrecks: wrecks.map((w) => ({ ...w, dented: t.dented(w.slot) })), street: t.street(), log: log.join(' ') };
  }, y.stopped > 8);
  if (c.hit) {
    console.log(`2. ${c.hit.target === 'behind' ? 'reversed into the street car standing behind' : 'driven at a street car ahead'}: taken ${c.hit.at.toFixed(1)} s in, at ${c.hit.v.toFixed(0)} km/h, the player's car ${c.hit.after?.toFixed(0)} km/h a quarter second after; `
      + `taken cars ${c.wrecks.length}: ${c.wrecks.map((w) => `slot ${w.slot} paint ${w.paint} dented ${w.dented} speed ${w.v.toFixed(2)} m/s`).join('; ')}; colliders ${JSON.stringify(c.street)}`);
  } else console.log(`2. driven at a street car: nothing taken in 20 s (speeds ${c.log})`);
  await hitShot;
  if (shots) await page.screenshot({ path: `${shots}/2-after.png` });

  // ---- 3. a person
  await page.evaluate(() => window.__accra.game.press(32));            // (R: upright where it is)
  await page.waitForTimeout(1000);
  const downShot = shotAt(() => window.__t.downAt && performance.now() - window.__t.downAt > 700, '3-down.png');
  const p = await page.evaluate(async () => {
    const t = window.__t;
    const t0 = performance.now();
    let target = null, took = null, states = [], gone = null, high = 0;
    while (performance.now() - t0 < 25000) {
      await new Promise((r) => requestAnimationFrame(r));
      const s = (performance.now() - t0) / 1000, me = t.me();
      const mine = t.chars().filter((c) => c.street);
      if (!took) {
        let best = null, bd = 1e9;
        for (const q of t.people()) {
          const dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz);
          if (d < 4 || d > 50 || (dx * me.fx + dz * me.fz) / d < 0.7) continue;
          const sticky = target && Math.hypot(q.x - target.x, q.z - target.z) < 3 ? 0.5 : 1;
          if (d * sticky < bd) { bd = d * sticky; best = q; }
        }
        if (best) target = best;
        if (target) t.steer(target.x, target.z, 20); else t.keys(me.v < 2, false, false, false);
        if (mine.length) { took = s; t.keys(false, false, false, false); }
      } else {
        for (const c of mine) high = Math.max(high, c.agl);
        const st = mine.map((c) => c.state).join('');
        if (states[states.length - 1] !== st) states.push(st);
        if (st.includes('1') && !t.downAt) t.downAt = performance.now();
        if (!mine.length && !gone) { gone = s; }
        if (gone && s > gone + 1) break;
      }
    }
    t.keys(false, false, false, false);
    return { took, states, gone, high };
  });
  console.log(p.took ? `3. driven at a street person: taken ${p.took.toFixed(1)} s in; the game's street people's states in turn (0 up, 1 down, 2 getting up) ${p.states.join(' > ') || '-'}; `
    + `handed back ${p.gone ? `${(p.gone - p.took).toFixed(1)} s after` : 'not yet'}; their body at most ${p.high.toFixed(2)} m over the ground` : '3. driven at a street person: nobody taken in 25 s');
  await downShot;
  if (shots) await page.screenshot({ path: `${shots}/3-after.png` });
  // ---- 5. off the road onto soft ground: the worn tracks, and the grass's wear map
  const wearShot = shotAt(() => window.__t.softAt && performance.now() - window.__t.softAt > 2500, '5-grass.png');
  const w = await page.evaluate(async () => {
    const t = window.__t, g = window.__accra.game, k = g.input.keys;
    const t0 = performance.now();
    let soft = false;
    while (performance.now() - t0 < 15000) {
      await new Promise((r) => requestAnimationFrame(r));
      const s = g.snapshot;
      let bits = 0;
      for (let i = 0; i < s[15]; i++) { const o = 64 + i * 32; if (s[o + 8] & 4) bits = s[o + 29]; }
      if (!soft && (bits & 15)) { soft = true; t.softAt = performance.now(); }
      // (round to the right until on soft ground, then on at a crawl for 4 s)
      t.keys(t.me().v * 3.6 < (soft ? 15 : 20), false, !soft, false);
      if (soft && performance.now() - t.softAt > 4000) break;
    }
    k.clear();
    const b = g.tyres?.segBuf?.array, n = g.tyres?.segN ?? 0;
    let worn = 0;
    for (let i = 0; i < n; i++) if (b[i * 10 + 7] > 0.5) worn++;
    const { grassWearUniforms } = await import('/src/render/grassWear.ts');
    return { soft, worn, wearOn: grassWearUniforms.uWearRect.value.w };
  });
  console.log(`5. onto soft ground: ${w.soft ? 'reached' : 'never reached in 15 s'}; worn segments ${w.worn}; the grass's wear map ${w.wearOn ? 'in use' : 'unused'}`);
  await wearShot;
  console.log('end:', await page.evaluate(() => window.__accra.game.note));
} finally {
  await browser.close();
}
