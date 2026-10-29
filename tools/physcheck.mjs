// The game's physics in the page (`?game=1`), after Kobina's list of 25 Oct 2026 ("the game physics however, barely
// works"), against the game's dev server (:5199), in headless Chromium (the Browser pane gets no frames while hidden):
//   drive  a car (the dev key 1): full throttle to 60 km/h and let go (how fast it slows); to 50 and S (how far to a stop)
//   foot   on foot (the dev key 3): a jump standing and one running (how high, how long in the air), Ctrl and W (crawling:
//          how far, how low the hands), Ctrl again
//   knock  a car driven at the nearest street walker: their states after (down, getting up, up) and when
//   crash  a car driven straight on until it hits something hard: dents, lamps and windows broken, shards thrown
//   grass  a car driven off the road onto the grass beside it (--bm=kotoka-runway): its wheels on soft ground, the marks it
//          leaves (worn tracks against rubber)
// Screenshots of each into --shots (a folder outside the repository).
//   node tools/physcheck.mjs [--url=http://localhost:5199/] [--bm=kwame-nkrumah-interchange] [--q=high] [--only=drive,foot] [--shots=dir]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const bm = opt('bm', 'kwame-nkrumah-interchange');
const preset = opt('q', 'high');
const shots = opt('shots', '');
const extra = opt('extra', '');
const only = new Set(opt('only', 'drive,foot,knock,crash').split(','));
if (shots) mkdirSync(shots, { recursive: true });
const pj = JSON.parse(readFileSync(new URL('../public/data/v1/npc/people.json', import.meta.url)));
const heads = pj.bones.map((b) => b.head);

const HELPERS = `((heads) => {
  const A = window.__accra, g = A.game;
  window.__ev = [];
  window.__t = {
    me() { const s = g.snapshot, x = s[64] + s[1], z = s[66] - s[2], qx = s[67], qy = s[68], qz = s[69], qw = s[70];
      return { x, z, fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: s[12], mode: s[3] }; },
    /** the game's people: state (0 up, 1 down, 2 getting up, 3 at the wheel), from the street, root, each bone's joint */
    chars() { const s = g.snapshot, out = []; for (let i = 0; i < s[16]; i++) { const o = 576 + i * 308, r = o + 20;
      const bone = (b) => { const h = heads[b], m = r + b * 12; return [0, 1, 2].map((i) => s[m + i * 4] * h[0] + s[m + i * 4 + 1] * h[1] + s[m + i * 4 + 2] * h[2] + s[m + i * 4 + 3]); };
      out.push({ slot: s[o + 8], state: s[o + 6], street: s[o + 9] > 0.5, x: s[o] + s[1], y: s[o + 1], z: s[o + 2] - s[2], yaw: s[o + 3], bone }); } return out; },
    people() { const f = A.life.kit.snapshot(); if (!f) return []; const ox = f[2], oy = f[3], start = f[12], n = f[13], out = [];
      for (let k = 0; k < n; k++) { const o = (start + k * 6) * 4; if (f[o + 14] < 0) continue; out.push({ x: f[o + 4] + ox, z: f[o + 6] - oy }); }
      return out; },
    player() { return this.chars().find((c) => !c.street); },
    view() { const s = g.snapshot, qx = s[7], qy = s[8], qz = s[9], qw = s[10]; return { x: -2 * (qx * qz + qw * qy), z: -(1 - 2 * (qx * qx + qy * qy)) }; },
    keys(w, a, d, s, shift) { const k = g.input.keys; for (const [c, on] of [['KeyW', w], ['KeyA', a], ['KeyD', d], ['KeyS', s]]) on ? k.add(c) : k.delete(c);
      if (shift) g.input.held |= 64; else g.input.held &= ~64; },
    steer(x, z, kmh) { const me = this.me(), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1, cross = (me.fx * dz - me.fz * dx) / d;
      this.keys(me.v * 3.6 < kmh, cross < -0.04, cross > 0.04, false); },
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
    else if (m.type() === 'error' || t.startsWith('dbg')) console.log('  console:', t);
  });
  await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low&game=1&gamelog=1${extra}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.evaluate(`${HELPERS}(${JSON.stringify(heads)})`);
  await page.waitForTimeout(3000);
  const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}` }); };
  /** the editor's camera `d` m to the side of a point (city x, z), looking at it along (fx, fz), at `h` m */
  const side = (x, z, fx, fz, d = 4, h = 1.2) => page.evaluate(([x, z, fx, fz, d, h]) => {
    const A = window.__accra;
    A.game.setView('editor');
    const cx = x - fz * d, cz = z + fx * d;
    A.look(cx, -cz, h, (Math.atan2(x - cx, -(z - cz)) * 180) / Math.PI, -10);
  }, [x, z, fx, fz, d, h]);
  const car = async () => {
    await page.evaluate(() => window.__accra.game.press(1024));
    await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
    await page.waitForTimeout(1200);
  };
  const foot = async () => {
    await page.evaluate(() => window.__accra.game.press(4096));
    await page.waitForFunction(() => window.__accra.game.snapshot[3] === 3 || window.__t.player()?.state === 0, null, { timeout: 20000, polling: 200 });
    await page.waitForTimeout(1500);
  };

  if (only.has('drive')) {
    await car();
    await shot('drive-start.png');
    const r = await page.evaluate(async () => {
      const t = window.__t, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      // (straight on the way it faced at the start: a long straight road, --bm)
      const h = t.me(), ahead = (k) => { const m = t.me(); t.steer(m.x + h.fx * 200, m.z + h.fz * 200, k); };
      let t0 = now();
      while (t.me().v * 3.6 < 60 && now() - t0 < 12) { ahead(61); await frame(); }
      const top = t.me().v * 3.6;
      t.keys(false, false, false, false);
      t0 = now();
      const coast = [];
      while (now() - t0 < 3) { ahead(0); await frame(); coast.push([now() - t0, t.me().v * 3.6]); }
      const at = (s) => coast.find((c) => c[0] >= s)?.[1] ?? NaN;
      t0 = now();
      while (t.me().v * 3.6 < 50 && now() - t0 < 10) { ahead(51); await frame(); }
      const from = t.me().v * 3.6;
      t0 = now();
      let d = 0, last = now();
      while (t.me().v > 0.3 && now() - t0 < 6) { t.keys(false, false, false, true); await frame(); const n = now(); d += t.me().v * (n - last); last = n; }
      const stop = now() - t0;
      t.keys(false, false, false, false);
      return { top, c0: at(0.05), c1: at(1), c2: at(2), c3: at(2.9), from, stop, d };
    });
    console.log(`drive: let go at ${r.top.toFixed(0)} km/h: ${r.c0.toFixed(1)} -> ${r.c1.toFixed(1)} -> ${r.c2.toFixed(1)} -> ${r.c3.toFixed(1)} km/h over 3 s `
      + `(${(((r.c0 - r.c2) / 3.6) / 2).toFixed(2)} m/s2 over the first 2 s); S from ${r.from.toFixed(0)} km/h: stopped in ${r.stop.toFixed(2)} s, ${r.d.toFixed(1)} m`);
    await page.waitForTimeout(800);
  }

  if (only.has('foot')) {
    await foot();
    const r = await page.evaluate(async () => {
      const t = window.__t, g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      const watch = async (secs) => {
        const t0 = now(), y0 = t.player().y;
        let top = 0, air = 0, lastUp = 0;
        while (now() - t0 < secs) { await frame(); const p = t.player(); if (!p) continue; const dy = p.y - y0; top = Math.max(top, dy); if (dy > 0.03) lastUp = now() - t0; }
        return { top, air: lastUp };
      };
      g.press(1);
      const stand = await watch(1.6);
      let t0 = now();
      while (now() - t0 < 1.5) { t.keys(true, false, false, false, true); await frame(); }
      const x0 = t.player().x, z0 = t.player().z;
      g.press(1);
      const run = await watch(1.2);
      const along = Math.hypot(t.player().x - x0, t.player().z - z0);
      t.keys(false, false, false, false, false);
      await new Promise((r) => setTimeout(r, 800));
      g.press(128);
      await new Promise((r) => setTimeout(r, 600));
      const c0 = t.player();
      t0 = now();
      let hands = 9, hips = 9;
      while (now() - t0 < 3) { t.keys(true, false, false, false); await frame(); const p = t.player(); hands = Math.min(hands, p.bone(7)[1], p.bone(10)[1]); hips = Math.min(hips, p.bone(0)[1]); }
      t.keys(false, false, false, false);
      const c1 = t.player();
      return { stand, run, along, crawl: Math.hypot(c1.x - c0.x, c1.z - c0.z), hands, hips, at: { x: c1.x, z: c1.z, yaw: c1.yaw } };
    });
    console.log(`foot: a jump standing ${r.stand.top.toFixed(2)} m up, off the ground ${r.stand.air.toFixed(2)} s; running ${r.run.top.toFixed(2)} m up, ${r.run.air.toFixed(2)} s, ${r.along.toFixed(1)} m on; `
      + `crawling 3 s: ${r.crawl.toFixed(1)} m, hands down to ${r.hands.toFixed(2)} m and hips to ${r.hips.toFixed(2)} m over the feet`);
    if (shots) {
      await side(r.at.x, r.at.z, Math.sin(r.at.yaw), -Math.cos(r.at.yaw), 3, 0.9);
      await page.waitForTimeout(900);
      await shot('foot-crawl.png');
      await page.evaluate(() => window.__accra.game.setView('game'));
    }
    await page.evaluate(() => window.__accra.game.press(128));
    await page.waitForTimeout(1200);
  }

  if (only.has('knock')) {
    await car();
    const hit = await page.evaluate(async () => {
      const t = window.__t, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      const t0 = now();
      let target = null;
      while (now() - t0 < 40) {
        await frame();
        const me = t.me();
        if (!target || now() - target.since > 6) {
          let best = null, bd = 60;
          for (const p of t.people()) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d > 8 && d < bd) { bd = d; best = p; } }
          target = best ? { ...best, since: now() } : null;
        }
        if (target) t.steer(target.x, target.z, 30); else t.keys(false, false, false, false);
        const e = t.events('personDown');
        if (e.length) { t.keys(false, false, false, true); return { s: now() - t0, who: e[e.length - 1].a[0], kmh: me.v * 3.6, fx: me.fx, fz: me.fz }; }
      }
      t.keys(false, false, false, false);
      return null;
    });
    if (!hit) console.log('knock: no street walker reached in 40 s');
    else {
      const t0 = Date.now(), seen = [];
      const look = async () => page.evaluate((who) => {
        const t = window.__t, c = t.chars().find((x) => x.street) ?? t.chars().find((x) => x.slot === who);
        if (window.__t.me().v < 0.5) window.__t.keys(false, false, false, false);
        if (!c) return null;
        const hip = c.bone(0), head = c.bone(4);
        return { state: c.state, x: c.x + hip[0], z: c.z - hip[2], hips: c.y + hip[1], head: c.y + head[1] };
      }, hit.who);
      const plan = [[0.25, 'knock-1-struck'], [0.6, 'knock-2-falling'], [2.2, 'knock-3-ground']];
      let up = null, k = 0, at = null;
      while (Date.now() - t0 < 15000) {
        const c = await look();
        const s = (Date.now() - t0) / 1000;
        if (!c) { seen.push(['gone', s]); break; }
        if (!seen.length || seen[seen.length - 1][0] !== c.state) seen.push([c.state, s, c.hips, c.head]);
        if (c.state === 2 && up === null) up = s;
        if (!at) at = c;
        const due = k < plan.length ? plan[k][0] : up !== null && k < plan.length + 2 ? up + (k - plan.length + 1) * 1.2 : Infinity;
        if (shots && s >= due) {
          const name = k < plan.length ? plan[k][1] : `knock-${4 + k - plan.length}-getup`;
          await side(c.x, c.z, -hit.fx, -hit.fz, 5, 2.2);
          await page.waitForTimeout(150);
          await shot(`${name}.png`);
          await page.evaluate(() => window.__accra.game.setView('game'));
          k++;
        }
        await page.waitForTimeout(50);
      }
      console.log(`knock: hit at ${hit.s.toFixed(1)} s at ${hit.kmh.toFixed(0)} km/h; then ${seen.map((x) => `${['up', 'down', 'getting up', 'seated'][x[0]] ?? x[0]} at ${x[1].toFixed(1)} s`
        + (x[2] !== undefined ? ` (hips ${x[2].toFixed(2)} m, head ${x[3].toFixed(2)} m)` : '')).join(' -> ')}`);
    }
    await page.evaluate(() => window.__t.keys(false, false, false, false));
  }

  if (only.has('crash')) {
    await car();
    if (shots) {
      const me = await page.evaluate(() => window.__t.me());
      await side(me.x + me.fx * 1.5, me.z + me.fz * 1.5, -me.fz, me.fx, 4.5, 1.4);
      await page.waitForTimeout(900);
      await shot('crash-before.png');
      await page.evaluate(() => window.__accra.game.setView('game'));
      await page.waitForTimeout(500);
    }
    const r = await page.evaluate(async () => {
      const t = window.__t, g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      const t0 = now();
      let hit = null;
      window.__ev.length = 0;
      while (now() - t0 < 30 && !hit) {
        await frame();
        t.keys(t.me().v * 3.6 < 55, false, false, false);
        const e = t.events('vehicleHit').find((x) => x.a[6] > 6);
        if (e) hit = { s: now() - t0, dv: e.a[6], what: e.a[2] };
      }
      t.keys(false, false, false, false);
      await new Promise((r) => setTimeout(r, 1500));
      let lamps = 0, glass = 0, dented = false;
      for (const vm of g.draw?.veh?.values() ?? []) {
        dented ||= vm.dented;
        if (vm.broken) for (const x of vm.broken) { if (x === 1) lamps++; else if (x === 2) glass++; }
      }
      const me = t.me();
      return { hit, dented, lamps, glass, shards: g.shards?.count ?? 0, me };
    });
    console.log(`crash: ${r.hit ? `hit at ${r.hit.s.toFixed(1)} s, its speed jolted by ${r.hit.dv.toFixed(1)} m/s (what: ${r.hit.what})` : 'nothing hit in 30 s'}; `
      + `dented ${r.dented}; broken vertices: lamps ${r.lamps}, glass ${r.glass}; shards thrown ${r.shards}`);
    if (shots && r.hit) {
      // (in front of it, looking back at its nose)
      await side(r.me.x + r.me.fx * 1.5, r.me.z + r.me.fz * 1.5, r.me.fz, -r.me.fx, 4, 1.1);
      await page.waitForTimeout(900);
      await shot('crash-front.png');
      if (args.includes('--panes')) {
        // (the panes back on the model's own vertices, to tell what the dented ones do to them)
        await page.evaluate(() => { const g = window.__accra.game; for (const vm of g.draw.veh.values()) if (vm.glass && vm.dented) { const k = window.__accra.life.kit.veh; const own = k.glass[vm.model]; for (const a of ['position', 'normal']) vm.glass.geometry.setAttribute(a, own.getAttribute(a)); } });
        await page.waitForTimeout(500);
        await shot('crash-front-own-panes.png');
      }
      await page.evaluate(() => window.__accra.game.setView('game'));
    }
  }
  if (only.has('grass')) {
    await car();
    const r = await page.evaluate(async () => {
      const t = window.__t, g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      // (off to the right of the way it faced, 40 degrees, at 30 km/h for 8 s)
      const h = t.me(), c = Math.cos(0.7), s = Math.sin(0.7), fx = h.fx * c - h.fz * s, fz = h.fx * s + h.fz * c;
      const t0 = now();
      let soft = 0, all = 0;
      while (now() - t0 < 8) {
        const m = t.me();
        t.steer(m.x + fx * 200, m.z + fz * 200, 30);
        await frame();
        const sn = g.snapshot, bits = sn[64 + 29];
        for (let w = 0; w < 4; w++) { if ((bits >> (4 + w)) & 1) { all++; if ((bits >> w) & 1) soft++; } }
      }
      t.keys(false, false, false, true);
      await new Promise((r) => setTimeout(r, 1500));
      t.keys(false, false, false, false);
      const ty = g.tyres, a = ty?.segBuf?.array;
      let wear = 0, rubber = 0;
      if (a) for (let k = 0; k < ty.segN; k++) { if (a[k * 10 + 7] > 0.5) wear++; else rubber++; }
      const me = t.me();
      return { soft, all, wear, rubber, me };
    });
    console.log(`grass: wheels on soft ground ${r.soft} of ${r.all} wheel-frames on the ground; marks: ${r.wear} worn-track segments, ${r.rubber} rubber`);
    if (shots) {
      await side(r.me.x - r.me.fx * 6, r.me.z - r.me.fz * 6, r.me.fx, r.me.fz, 6, 2.5);
      await page.waitForTimeout(900);
      await shot('grass.png');
      await page.evaluate(() => window.__accra.game.setView('game'));
    }
  }
} finally {
  await browser.close();
}
