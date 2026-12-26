// The street's cars watched frame by frame while the camera turns, flies, walks and drives (Quality.lifeCull): in every frame,
// is every one that falls in the picture drawn? And pictures of one held frame, as the game draws it against every car drawn.
//   node tools/occlusion/carwatch.mjs [--base=http://127.0.0.1:5183] [--q=high] [--do=turn,fly,pair,old,walk,drive] [--at=ring,oxford,a1] [--secs=4] [--test=view] [--kmh=80] [--night] [--shots=<dir>]
//   turn   at 60, 200 and 500 degrees a second, up and down too, about faces between two frames, and a lens opening
//   fly    along the street at 8, 30 and 90 m/s, looking about
//   pair   the clock stopped and the list of cars kept while the camera turns 0 to 70 degrees: pixels that differ (none may)
//   old    the far cars, shadows and soft patches as one draw each, as before, against theirs now: pixels that differ
//   walk   the game (?game=1): the player walking and running, looking about
//   drive  the same at the wheel (`--at=ring,mway`): along the longest straight of road near the view, set going at `--kmh` and held to it by the
//          physics (wasm/accra-phys pg_launch); the street's cars stand in nobody's way then (Quality.gameTraffic 0): the camera goes
//          past them, and through them, at full speed
// What must be drawn is what shows: of the parts that fall in the picture, those nothing of the city stands in front of.
// `--test=view` (with --set=lifeCull:1, where walls hide nothing): all that falls in the picture. Nothing is timed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { goTo, openGame, options, straight, VIEWS } from './cars.mjs';

const opt = options(process.argv.slice(2)), todo = (opt.do ?? 'turn,fly,pair,old').split(','), at = (opt.at ?? 'ring,oxford,a1').split(','), secs = Number(opt.secs ?? 4), test = opt.test !== 'view', q = opt.q ?? 'high';
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let faults = 0;
const jpeg = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
const tell = (what, s) => {
  faults += s.late;
  console.log(`${q} ${what}: ${s.frames} frames, ${(s.asked / s.frames).toFixed(0)} records asked a frame, ${(s.seen / s.frames).toFixed(1)} ${test ? 'show' : 'in the picture'}, ${(s.sent / s.frames).toFixed(0)} drawn; the list ${s.turn} degrees behind at most, by bins ${s.bins}; ${s.late ? `${s.late} MISSING` : 'none missing'}${s.shone ? `; ${s.shone} shadows that used to shine through a wall left out (${Math.min(...s.shoneAt)} to ${Math.max(...s.shoneAt)} m off)` : ''}`);
  for (const f of s.faults.slice(0, 12)) console.log('   ', JSON.stringify(f));
};

const free = todo.filter((d) => d !== 'walk' && d !== 'drive'), played = todo.filter((d) => d === 'walk' || d === 'drive');
let wrong = 0;
if (free.length) {
  const { browser, page, bad } = await openGame(opt);
  try {
    for (const name of at) {
      const v = VIEWS[name], got = await goTo(page, v, Number(opt.idle ?? 8000));
      console.log(`${q} ${name}: ${got.vehicles} vehicles${got.settled ? '' : ', still loading'}`);
      const run = (kind, rate) => page.evaluate(async ([v, kind, rate, ms, test]) => {
        const A = window.__accra, [x, y, h, hd, p, fov] = v, agl = typeof h === 'string' ? Number(h.slice(1)) - A.groundAt(x, y) : h, r = Math.PI / 180;
        let n = 0;
        const s = await window.__cars.watch(ms, (t) => {
          n++;
          if (kind === 'turn') A.look(x, y, agl, hd + rate * t, p + 12 * Math.sin(t * rate * 0.05));
          else if (kind === 'about') A.look(x, y, agl, hd + ((n >> 3) & 1) * 180, p);
          else if (kind === 'lens') { A.look(x, y, agl, hd, p); A.setFov((n >> 3) & 1 ? 90 : 18); }
          else { const a = hd * r, d = ((t * rate) % (rate * 2)) - rate; A.look(x + Math.sin(a) * d, y + Math.cos(a) * d, agl + 0.4 + rate / 12, hd + 70 * Math.sin(t * 2.2), p - rate / 8); }
        }, { test });
        A.setFov(fov);
        return s;
      }, [v, kind, rate, secs * 1000, test]);
      if (free.includes('turn')) { for (const k of [60, 200, 500]) tell(`${name} turning ${k} deg/s`, await run('turn', k)); tell(`${name} about face`, await run('about', 0)); tell(`${name} lens 18 to 90`, await run('lens', 0)); }
      if (free.includes('fly')) for (const k of [8, 30, 90]) tell(`${name} flying ${k} m/s`, await run('fly', k));
      if (free.includes('old')) {
        await goTo(page, v, 2000);
        const o = await page.evaluate(async () => { const c = window.__cars; if (!c.culls) return null; c.setFrozen(true); await c.frame(); const r = await c.oldWay(); c.setFrozen(false); return r; });
        if (o) { console.log(`${q} ${name} as before against as now: ${JSON.stringify(o)}`); for (const k of ['far', 'cast', 'patch']) if (o[k] && (o[k][1][0] > 0 || o[k][0][0] > 0)) wrong++; }
      }
      if (free.includes('pair')) {
        for (const turn of [0, 0.5, 2, 6, 15, 30, 44, 70]) {
          await goTo(page, v, 500);
          const r = await page.evaluate(async ([v, turn]) => {
            const A = window.__accra, c = window.__cars, [x, y, h, hd, p] = v, agl = typeof h === 'string' ? Number(h.slice(1)) - A.groundAt(x, y) : h;
            await c.hold(true);
            c.setFrozen(true);
            A.look(x, y, agl, hd + turn, p);
            await A.idle(1500);
            const r = await c.pair();
            // (does anything that was left out reach the pixels that differ? else it is the card's own rounding: carring.mjs)
            r.why = r.touch[0] > r.still[0] ? await c.why(r.px) : null;
            r.shot = await c.shot();
            c.setFrozen(false);
            await c.hold(false);
            return r;
          }, [v, turn]);
          if (r.why && Object.keys(r.why.seen).length) wrong++;
          if (opt.shots) writeFileSync(`${opt.shots}/${q}_${name}_${turn}.jpg`, jpeg(r.shot));
          delete r.shot;
          console.log(`${q} ${name} turned ${turn}: ${JSON.stringify(r)}`);
        }
      }
    }
  } finally { await browser.close(); }
  wrong += bad.length;
}
for (const name of at) for (const what of played) {
  const v = VIEWS[name], line = what === 'drive' ? straight(v) : null, [x, y, hd] = line ? [line.x, line.y, line.hd] : [v[0], v[1], v[3]], kmh = Number(opt.kmh ?? 80);
  const lat = 5.61 + y / 110600, lon = -0.22 + x / (111320 * Math.cos((5.61 * Math.PI) / 180));
  const { browser, page, bad } = await openGame({ ...opt, ...(line ? { set: [opt.set, 'gameTraffic:0'].filter(Boolean).join(',') } : {}), url: `game=1${opt.url ? `&${opt.url}` : ''}#@${lat.toFixed(6)},${lon.toFixed(6)},3,${hd.toFixed(1)},-5` });
  try {
    await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 300 });
    await page.evaluate((ms) => window.__accra.idle(ms), Number(opt.idle ?? 8000));
    for (const look of [0, 1.5, 4]) {
      if (line) {
        // (from the start of the straight each time, going at once; watched once it is at its speed)
        await page.evaluate(([x, y, heading, kmh]) => window.__accra.game.pg.scene('drive', { model: 'sedan', x, z: -y, heading, kmh }), [x, y, hd, kmh]);
        await page.waitForFunction((v) => { const s = window.__accra.game.snapshot; return s[3] === 2 && s[12] * 3.6 > v * 0.9; }, kmh, { timeout: 20000, polling: 50 });
        await page.waitForTimeout(400);
      }
      const s = await page.evaluate(async ([ms, what, look, test]) => {
        const g = window.__accra.game, k = g.input.keys, A = window.__accra, kmh = [];
        let far = 0, from = null;
        const s = await window.__cars.watch(ms, (t) => {
          const p = A.life.o.camera.position; from ??= [p.x, p.z]; far = Math.max(far, Math.hypot(p.x - from[0], p.z - from[1]));
          if (look) g.input.lookX += look * (Math.sin(t * 1.7) > 0 ? 1 : -1) * 0.05;
          if (what === 'walk') { k.add('KeyW'); if (t % 2 > 1) k.add('ShiftLeft'); else k.delete('ShiftLeft'); return; }
          kmh.push(g.snapshot[12] * 3.6);
        }, { test });
        k.clear();
        return { ...s, least: Math.min(1e3, ...kmh), mean: kmh.reduce((a, b) => a + b, 0) / (kmh.length || 1), far };
      }, [secs * 1000, what, look, test]);
      tell(`${name} ${line ? `driving at ${s.mean.toFixed(0)} km/h (never under ${s.least.toFixed(0)})` : 'walking'}, ${s.far.toFixed(0)} m on, looking about at ${look}`, s);
    }
    if (opt.shots) writeFileSync(`${opt.shots}/${q}_${name}_${what}.jpg`, jpeg(await page.evaluate(() => window.__cars.shot())));
  } finally { await browser.close(); }
  wrong += bad.length;
}
console.log(`${q}: ${faults ? `${faults} sightings of something missing` : 'nothing missing'}${wrong ? `, ${wrong} other faults` : ''}`);
process.exit(faults || wrong ? 1 : 0);
