// The street's cars looked at from every side of a place (the look check's own ring of views, tools/look/ring.ts, and the driver's eye along the
// longest straight of road there), with Quality.lifeCull on. At each view, a picture, and in that same frame: does the picture as the game draws
// it differ from the picture with every car, window, driver and shadow drawn (`differ`: pixels, by how much at most of 255, the box they lie
// in), and is there one that shows and was not drawn (`missing`)? Where pixels differ, the picture is drawn twice more with what was left out in
// it, once forbidden to touch a pixel, and everything left out is asked, one by one, whether it reaches the pixels that still differ. Nothing
// does: the card's own rounding, which moves with how much was drawn before. A shadow that only ever shone through the wall it lies behind may
// be gone. Anything else is a fault. (`--plant` puts faults in on purpose, to see that they are found and named.) Nothing is timed.
//   node tools/occlusion/carring.mjs <outdir> [--at=ring,carpark,oxford,circle,mway] [--sets=air,far,mid,eye,road] [--base=http://127.0.0.1:5183] [--q=high] [--night] [--idle=4000] [--plant=life_vehcast_1:5]
import { mkdirSync, writeFileSync } from 'node:fs';
import { goTo, openGame, options, straight, VIEWS } from './cars.mjs';

/** the middle of each place, and how far it reaches (m) */
const SITES = {
  ring: [1089.5, -4326.9, 45], oxford: [4215.55, -5435.66, 40], knave: [699.61, -5252.52, 40], mway: [8526.7, 2755, 45],
  carpark: [9775, -4946, 40],            // the cars parked behind Laboma beach's bars
  circle: [509.7, -4467.6, 90],             // the Kwame Nkrumah interchange: decks over streets
};
const [out, ...rest] = process.argv.slice(2), opt = options(rest), q = opt.q ?? 'high', sets = (opt.sets ?? 'air,far,mid,eye,road').split(',');
const jpeg = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
mkdirSync(out, { recursive: true });
let faults = 0, views = 0;
const { browser, page, bad } = await openGame(opt);
try {
  for (const name of (opt.at ?? 'ring,carpark').split(',')) {
    const [x, y, r] = SITES[name], road = sets.includes('road') ? straight([x, y], 400) : null;
    await goTo(page, [x, y, 1.7, 0, -4, 62], 20000);
    // (--plant=life_vehcast_1:5: a fault put in on purpose, to see it found)
    if (opt.plant) await page.evaluate((p) => { for (const e of p.split(',')) { const [n, k] = e.split(':'); window.__cars.plant(n, Number(k)); } }, opt.plant);
    const list = await page.evaluate(async ([name, x, y, r, sets, road]) => {
      const L = await import('/tools/look/ring.ts'), A = window.__accra;
      const v = L.ring({ name, x, y, z: A.groundAt(x, y), r }, sets);
      if (road) { const a = (road.hd * Math.PI) / 180, n = Math.min(road.long, 360); v.push(...L.along('road', [[road.x, road.y], [road.x + Math.sin(a) * n, road.y + Math.cos(a) * n]], 1.3, 120, 40)); }
      return v.map((w) => [w.id, [w.x, w.y, w.z - A.groundAt(w.x, w.y), w.hd, w.p, w.fov ?? 62]]);
    }, [name, x, y, r, sets, road]);
    for (const [id, v] of list) {
      const at = await goTo(page, v, Number(opt.idle ?? 4000), 500);
      const s = await page.evaluate(async () => {
        const c = window.__cars;
        const shot = await c.shot();
        // (the street and the list held still: both questions are of the very same frame)
        await c.hold(true);
        c.setFrozen(true);
        await window.__accra.idle(300);
        const p = await c.pair(), n = await c.census();
        // (pixels that what was left out touches: which of it)
        const why = p.touch[0] > p.still[0] ? await c.why(p.px) : null;
        // (what the census leaves out: the soft patches, who drives and who rides)
        const others = {};
        for (const d of await c.ask(/^life_(vehshadow|driver|rider)/)) if (d.shows && !d.sent) { const k = d.name.replace(/[0-9_]+$/, '') + (d.shone ? ' (through a wall)' : ''); others[k] = (others[k] ?? 0) + 1; }
        c.setFrozen(false);
        await c.hold(false);
        return { shot, p, why, lost: n.lost, shone: n.shone, unsent: n.unsent, count: n.count, others };
      });
      writeFileSync(`${out}/${q}${'night' in opt ? '-night' : ''}_${name}_${id}.jpg`, jpeg(s.shot));
      views++;
      // (a far shadow that only ever shone through a wall it lies behind may be gone: `shone` counts those)
      const names = (o) => Object.entries(o).map(([k, n]) => `${k}${n > 1 ? ` (${n})` : ''}`).join(', ');
      const wrong = s.lost > 0 || Object.keys(s.others).some((k) => !/wall/.test(k)) || (s.why && Object.keys(s.why.seen).length > 0);
      faults += wrong;
      console.log(`${q} ${name} ${id.padEnd(9)} ${at.settled ? '' : '(still loading) '}cars ${s.count.all} near, ${s.count.sent} sent, ${s.count.shows} show; missing ${s.lost}${s.shone ? `, ${s.shone} shadows shone through a wall` : ''}; differ ${JSON.stringify(s.p.cut)}${s.p.still[0] ? ` (two drawn alike ${JSON.stringify(s.p.still)})` : ''}${s.p.cut[0] > s.p.still[0] ? (s.p.touch[0] > s.p.still[0] ? `, touched by what was left out ${JSON.stringify(s.p.touch)}` : ' (the card\'s own last digits: nothing left out touches a pixel)') : ''}, with no cars at all ${s.p.none[0]}${s.why ? `; of the ${s.why.of} that differ most:${Object.keys(s.why.seen).length ? ` REACHED by what was not drawn: ${names(s.why.seen)};` : ''}${Object.keys(s.why.through).length ? ` shone through a wall: ${names(s.why.through)};` : ''}${s.why.none ? ` ${s.why.none} reached by nothing that was left out (the card's own rounding)` : ''}` : ''}${s.unsent.length ? `; not drawn: ${s.unsent.map(([n, d, sh, u, v]) => `${n} at ${d} m (${Math.round(u * s.p.size[0])}, ${Math.round(v * s.p.size[1])})${sh ? '' : ' NOT behind anything'}`).join(', ')}` : ''}${Object.keys(s.others).length ? `; others that show and were not drawn: ${JSON.stringify(s.others)}` : ''}${wrong ? '   <-- WRONG' : ''}`);
    }
  }
} finally { await browser.close(); }
console.log(`${q}: ${views} views, ${faults ? `${faults} with something missing` : 'nothing missing in any'}${bad.length ? `, ${bad.length} other faults` : ''}`);
process.exit(faults || bad.length ? 1 : 0);
