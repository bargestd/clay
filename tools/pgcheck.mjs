// The game's physics playgrounds, one subject a page (/playground/<subject>.html: src/playground, src/workers/
// playground.ts, wasm/accra-phys playground.rs, tune.rs), against a dev server, in headless Chromium: each page opened
// on its own, its start checked (the driving page at the wheel, the on-foot page at the kerbs), its tests run through
// the page's playground (window.__pg.game.pg) or its keys, and what its read-out says after; its Numbers tab checked to
// hold only the subject's numbers; one number changed and seen to change what happens; the clock slowed, held and
// stepped; each page shot with both tabs of its panel.
//   node tools/pgcheck.mjs [--base=http://localhost:5199] [--only=drive,foot,ragdoll,crash,rage] [--q=high] [--shots=dir]
import { launchGpuBrowser } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5199');
const only = opt('only', 'drive,foot,ragdoll,crash,rage').split(',');
const preset = opt('q', 'high');
const shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });

const MODES = ['up', 'balance', 'struck', 'falling', 'down', 'limp', 'getting up', 'seated'];
const browser = await launchGpuBrowser();
let failed = 0;
const fail = (s) => { failed++; console.log(`  FAIL ${s}`); };
try {
  for (const id of only) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text()); });
    console.log(`\n== ${id}`);
    await page.goto(`${base}/playground/${id}.html?q=${preset}`);
    await page.waitForFunction(() => !!window.__pg, null, { timeout: 120000, polling: 500 });
    // (the subject's start: its scene answered)
    await page.waitForFunction(() => { const l = window.__pg.game.pg.last; return l && (l.name === 'player' || l.name === 'drive'); }, null, { timeout: 60000, polling: 300 });
    await page.waitForTimeout(1500);
    const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/pg-${id}-${name}.png` }); };
    const scene = (name, a = {}) => page.evaluate(async ([name, a]) => {
      const pg = window.__pg.game.pg, before = pg.last;
      pg.scene(name, a);
      for (let i = 0; i < 100 && pg.last === before; i++) await new Promise((r) => setTimeout(r, 30));
      return pg.last;
    }, [name, a]);
    /** the read-out over `secs`: what each person's body did (mode changes), the log, the last status */
    const watch = (secs) => page.evaluate(async (secs) => {
      const pg = window.__pg.game.pg, seen = {}, t0 = performance.now();
      let st = null;
      while (performance.now() - t0 < secs * 1000) {
        await new Promise((r) => setTimeout(r, 100));
        st = pg.status;
        if (!st) continue;
        for (const p of st.people) {
          const s = (seen[p.slot] ??= { modes: [], hipsHi: 0, yHi: -1e9 });
          const last = s.modes[s.modes.length - 1];
          if (!last || last[0] !== p.mode) s.modes.push([p.mode, +st.time.toFixed(2)]);
          if (p.mode > 0) s.hipsHi = Math.max(s.hipsHi, p.hips);
          s.yHi = Math.max(s.yHi, p.y);
        }
      }
      return { seen, st };
    }, secs);
    const told = (r) => Object.entries(r.seen).filter(([, s]) => s.modes.length > 1).map(([k, s]) => `#${k} ${s.modes.map(([m, t]) => `${MODES[m]}@${t}`).join(' > ')}`).join('; ');
    const me = () => page.evaluate(() => { const p = window.__pg.game.pg.status.people.find((q) => q.player); return p && { ...p, where: window.__pg.view.where(p.x, p.z) }; });
    const hold = async (code, ms) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); };

    // ---- the Numbers tab holds only the subject's numbers
    await page.evaluate(() => { const pg = window.__pg.game.pg; pg.watch(true); if (!pg.info) pg.ask(); });
    await page.waitForFunction(() => !!window.__pg.game.pg.info, null, { timeout: 10000 });
    const nums = await page.evaluate(() => {
      const s = window.__pg.subject, defs = window.__pg.game.pg.info.defs;
      const keys = s.tunes.flatMap((g) => g.keys);
      return { mine: keys.length, known: keys.filter((k) => defs.some((d) => d.key === k)).length, all: defs.length };
    });
    console.log(`numbers: ${nums.known} of the game's ${nums.all} on this page`);
    if (nums.known !== nums.mine) fail(`${nums.mine - nums.known} of the page's keys are not in tune.rs`);

    if (id === 'drive') {
      const d0 = await page.evaluate(() => window.__pg.game.pg.status.drive);
      if (!d0) fail('not at the wheel at the start');
      await hold('KeyW', 12000);
      let d = await page.evaluate(() => window.__pg.game.pg.status.drive);
      console.log(`W 12 s: ${(d.speed * 3.6).toFixed(0)} km/h, 0 to 100 in ${Number.isFinite(d.zeroTo100) ? d.zeroTo100.toFixed(2) + ' s' : '-'}`);
      await page.keyboard.down('KeyS');
      await page.waitForFunction(() => { const d = window.__pg.game.pg.status.drive; return d && d.stop; }, null, { timeout: 15000, polling: 100 });
      await page.keyboard.up('KeyS');
      d = await page.evaluate(() => window.__pg.game.pg.status.drive);
      const g = d.stop.from / d.stop.secs / 9.81;
      console.log(`S: stopped from ${(d.stop.from * 3.6).toFixed(0)} km/h in ${d.stop.dist.toFixed(1)} m, ${d.stop.secs.toFixed(2)} s (${g.toFixed(2)} g)`);
      await shot('test');
      // (the brakes halved: the same stop longer)
      const k = await page.evaluate(() => window.__pg.game.pg.info.defs.findIndex((x) => x.key === 'veh.brakeG'));
      await page.evaluate((k) => window.__pg.game.pg.set(k, 0.45), k);
      await hold('KeyW', 6000);
      const was = d.stop.from;
      await page.keyboard.down('KeyS');
      await page.waitForFunction((was) => { const d = window.__pg.game.pg.status.drive; return d?.stop && d.stop.from !== was; }, was, { timeout: 15000, polling: 100 });
      await page.keyboard.up('KeyS');
      d = await page.evaluate(() => window.__pg.game.pg.status.drive);
      console.log(`veh.brakeG 0.45: stopped from ${(d.stop.from * 3.6).toFixed(0)} km/h in ${d.stop.dist.toFixed(1)} m (${(d.stop.from / d.stop.secs / 9.81).toFixed(2)} g)`);
      await page.evaluate((k) => window.__pg.game.pg.set(k, 0.95), k);
    } else if (id === 'foot') {
      let p = await me();
      console.log(`start: ${p.where} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
      await hold('KeyW', 2500);
      p = await me();
      console.log(`W 2.5 s at the 10 cm kerb: ${p.where}, y ${p.y.toFixed(2)}`);
      if (!/kerb/.test(p.where)) fail('did not get onto the kerb');
      await shot('test');
      await scene('player', { x: 23, z: 4, heading: 180 });
      await page.waitForTimeout(600);
      await hold('KeyW', 4000);
      p = await me();
      console.log(`W 4 s at the 15 degree ramp: ${p.where}, y ${p.y.toFixed(2)}`);
      await scene('player', { x: 59, z: 4, heading: 180 });
      await page.waitForTimeout(600);
      await hold('KeyW', 4000);
      p = await me();
      console.log(`W 4 s at the 55 degree ramp: ${p.where}, y ${p.y.toFixed(2)}`);
    } else if (id === 'ragdoll') {
      let r = await scene('shove', { impulse: 250 });
      let w = await watch(4);
      console.log(`shove 250 N s: ${r.note}; ${told(w)}`);
      await scene('clear');
      r = await scene('drop', { height: 4, limp: true });
      w = await watch(4);
      console.log(`drop 4 m, limp: ${r.note}; ${told(w)}`);
      await scene('clear');
      r = await scene('crashPerson', { kmh: 35, hitFrom: 90, run: 25 });
      w = await watch(10);
      console.log(`car into someone at 35 km/h from their side: ${r.note}; ${told(w)}`);
      await shot('test');
      await scene('clear');
      // ---- a number changed: down at least 6 s (it was 0.7), the same crash
      const k = await page.evaluate(() => window.__pg.game.pg.info.defs.findIndex((d) => d.key === 'rag.groundMin'));
      await page.evaluate((k) => window.__pg.game.pg.set(k, 6), k);
      r = await scene('crashPerson', { kmh: 35, hitFrom: 90, run: 25 });
      w = await watch(14);
      console.log(`rag.groundMin 6 s, the same crash: ${told(w)}`);
      await page.evaluate((k) => window.__pg.game.pg.set(k, 0.7), k);
      await scene('clear');
      // ---- the clock: a quarter speed, held, a step
      const clock = await page.evaluate(async () => {
        const pg = window.__pg.game.pg, at = () => pg.status.time, wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const t0 = at(); await wait(2000); const full = at() - t0;
        pg.time(0.25, false); await wait(300); const t1 = at(); await wait(2000); const quarter = at() - t1;
        pg.time(0.25, true); await wait(400); const t2 = at(); await wait(1000); const held = at() - t2;
        pg.step(12); await wait(600); const stepped = at() - t2;
        pg.time(1, false);
        return { full, quarter, held, stepped };
      });
      console.log(`clock: 2 s at full ${clock.full.toFixed(2)} s of game time, at a quarter ${clock.quarter.toFixed(2)}; held 1 s ${clock.held.toFixed(3)}; a step of 12 ${clock.stepped.toFixed(3)} s`);
    } else if (id === 'crash') {
      let r = await scene('crashCar', { kmh: 50, otherKmh: 0, angle: 90 });
      let w = await watch(4);
      const hits = w.st.log.filter((e) => e.name === 'vehicleHit' && e.a[2] === 1);
      console.log(`car into a car's side at 50 km/h: ${r.note}; the hardest jolt ${hits.length ? Math.max(...hits.map((e) => e.a[6])).toFixed(1) : '-'} m/s`);
      await shot('test');
      await scene('clear');
      r = await scene('crashWall', { kmh: 50 });
      w = await watch(4);
      const wh = w.st.log.filter((e) => e.name === 'vehicleHit' && e.a[2] === 0);
      console.log(`car into a wall at 50 km/h: ${r.note}; the hardest jolt ${wh.length ? Math.max(...wh.map((e) => e.a[6])).toFixed(1) : '-'} m/s`);
      await scene('clear');
      r = await scene('crashOkada', { kmh: 45, bikeKmh: 20, rider: true });
      w = await watch(5);
      console.log(`car into an okada: ${r.note}; ${told(w) || 'nobody thrown'}; the okada over: ${w.st.vehicles.filter((v) => v.bike).map((v) => v.upset).join(',')}`);
      await scene('clear');
    } else if (id === 'rage') {
      let r = await scene('crowd', { n: 3, radius: 1.8, arc: 120 });
      console.log(`crowd: ${r.ok} ${r.note}`);
      await page.waitForTimeout(800);
      r = await scene('gesture', { who: -2, gesture: 'rageArgue', secs: 4, atPlayer: true });
      let w = await watch(1.2);
      console.log(`gesture: ${r.note}; playing: ${w.st.people.filter((p) => p.gesture).map((p) => `#${p.slot} ${p.gesture}`).join(', ')}`);
      await shot('test');
      r = await scene('bump', { who: -1 });
      w = await watch(2.5);
      console.log(`bump: ${r.note}; log: ${w.st.log.filter((e) => e.name === 'personBumped').length} bumps`);
      r = await scene('nearMiss', { who: -1, kmh: 45, gap: 0.7 });
      w = await watch(4.5);
      console.log(`near miss: ${r.note}; log: ${w.st.log.filter((e) => e.name === 'nearMiss').map((e) => `person ${e.a[0]} at ${(e.a[2] * 3.6).toFixed(0)} km/h, ${e.a[6]} m`).join('; ') || 'none'}`);
      await scene('clear');
    }
    if (shots) {
      // (the follow camera holds the pointer: Esc lets it go, as a person would)
      await page.evaluate(() => document.exitPointerLock());
      await page.locator('.pg-tabs button', { hasText: 'Numbers' }).click();
      await page.waitForTimeout(500);
      await shot('numbers');
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
