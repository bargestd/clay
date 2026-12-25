// How few triangles each kind of fish can do with, level by level (CLAUDE.md, "Every model from outside goes through the remesher"):
// each piece of it is brought down a step at a time by Kobina's remesher, every step from the source itself, and the lowest step that
// lies no further off the source than half a pixel (one, for the near level) at the nearest that level is seen from is the one kept: measured as it lies and as
// it bends in its stroke. Out: tools/fish/levels.json (what pack.mjs makes the fish from), with every step tried.
//   node tools/fish/levels.mjs [ids]            node tools/fish/levels.mjs --sheet=<out.png> <ids>
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { farOff, level, pieces, PREP, readPrep, ROOT } from './mesh.mjs';
import { draw, png, sheet } from './draw.mjs';

/** the most pixels a level's fish is long on the screen: nearer than that the one before is drawn (species.ts KIT_LODS) */
export const PIXELS = [420, 90, 28, 9];
/** how far off it may lie there, as a share of its length: half a pixel, and one for the near level (whose fish are hundreds long: the
 *  sheet shows nothing gives before two) */
const mine = (id) => Object.values(KINDS).find((q) => q.kit === id), half = (id) => PIXELS.map((p, k) => (k ? 0.5 : 1) / (k ? p : mine(id)?.close ?? p));
/** what a level leaves out (too small there to be seen): the eyes are on the body's picture as well; and of the far two a kind's `thin` pieces
 *  (kinds.json: a catfish's barbels, a tenth of a pixel wide there) */
const NONE = [[], [], ['pect', 'eyes'], ['pect', 'eyes', 'fin']];
const FILE = `${ROOT}tools/fish/levels.json`;
export const KINDS = JSON.parse(readFileSync(`${ROOT}tools/fish/kinds.json`, 'utf8')).kinds;

/** a fish as it bends in its stroke (the shape of it alone, for measuring): its tail swings a tenth of its length */
function bent(m) {
  const p = Float32Array.from(m.position ?? m.a.position), L = m.len ?? m.swim.length, s0 = m.snout ?? m.swim.snout;
  for (let i = 0; i < p.length; i += 3) { const s = (s0 - p[i]) / L; p[i + 2] += L * 0.1 * (0.15 + 0.85 * s * s) * Math.sin(2 * Math.PI * (s / 0.95 - 0.2)); }
  return p;
}
async function choose(id) {
  const m = readPrep(id), L = m.swim.length, sw = { ...m, a: { ...m.a, position: bent(m) } }, out = {};
  for (const [name, idx] of pieces(m)) {
    const steps = [], n = idx.length / 3;
    // (the body bowed by a tenth, a third or all of its bend, or not at all, whichever lies nearest the source at that count; flat fins
    // by all of it, and what does not bend by none)
    const bows = name === 'body' ? [0, 0.1, 0.3, 1] : name === 'pect' || name === 'eyes' ? [0] : [1];
    for (let c = n > 900 ? 900 : n, last = 0; c >= 2; c = Math.floor(c * 0.78)) {
      let best = null;
      for (const b of bows) {
        const l = await level(m, { [name]: [c, b] });
        const off = farOff(m, l, name).p99 / L, move = farOff(sw, { ...l, position: bent({ position: l.position, len: L, snout: m.swim.snout }) }, name).p99 / L;
        if (!best || Math.max(off, move) < Math.max(best[1], best[2])) best = [l.triangles, off, move, b];
      }
      if (best[0] === last) break;
      last = best[0];
      steps.push([best[0], +(100 * best[1]).toFixed(3), +(100 * best[2]).toFixed(3), best[3]]);
    }
    const keep = half(id).map((h, k) => { if (NONE[k].some((x) => name.startsWith(x)) || (k > 1 && mine(id)?.thin?.includes(name))) return 0; const s = steps.filter(([, a, b]) => Math.max(a, b) <= 100 * h).pop() ?? steps[0]; return [s[0], s[3]]; });
    out[name] = { of: n, keep, steps };
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), sheetTo = args.find((a) => a.startsWith('--sheet='))?.slice(8), ids = (args.find((a) => !a.startsWith('--')) ?? Object.values(KINDS).map((k) => k.kit).join()).split(',');
  const all = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { about: 'tools/fish/levels.mjs: of each piece of each fish, its triangles in the kit, how many each level keeps (and how much of the bend it was brought down with: mesh.mjs bow), and every step tried: [triangles, how far off in % of its length lying still, and bent in its stroke, the bend]', pixels: PIXELS, kinds: {} };
  if (args.includes('--one')) { process.stdout.write(JSON.stringify(await choose(ids[0]))); process.exit(0); }
  if (!sheetTo) {
    // (four kinds at a time, each in a process of its own at the lowest priority)
    const todo = [...ids], one = (id) => new Promise((ok, no) => execFile('nice', ['-n', '15', process.execPath, fileURLToPath(import.meta.url), id, '--one'], { maxBuffer: 1 << 24 }, (e, out, err) => (e ? no(new Error(`${id}: ${err}`)) : ok(JSON.parse(out)))));
    await Promise.all([0, 1, 2, 3].map(async () => { for (let id; (id = todo.shift());) {
      const k = (all.kinds[id] = await one(id)), sum = [0, 1, 2, 3].map((q) => Object.values(k).reduce((s, p) => s + (p.keep[q][0] ?? 0), 0));
      console.log(`${id.padEnd(12)} ${sum.join(' / ')}   ${Object.entries(k).map(([n, p]) => `${n} ${p.keep.map((x) => x[0] ?? 0).join('/')}`).join('  ')}`);
    } }));
    writeFileSync(FILE, JSON.stringify(all).replace(/("[a-z0-9]+":\{"body")/g, '\n  $1').replace(/\}\}$/, '\n }\n}\n'));
  }
  else {
    // the sheet: a row a fish; the kit's own at each level's nearest size, and that level's under it; the small ones shown larger
    const list = [], cell = [440, 220, 150, 110], times = [1, 2, 5, 11], H = 480;
    let y = 0;
    for (const id of ids) {
      const m = readPrep(id), pic = { data: new Uint8Array(readFileSync(`${PREP}${id}_map.rgba`)), w: m.pictures.map[0], h: m.pictures.map[1] }, src = { position: m.a.position, normal: m.a.normal, uv: m.a.uv, index: [...pieces(m).values()].flat() };
      let x = 0;
      for (let k = 0; k < 4; k++) {
        const want = Object.fromEntries(Object.entries(all.kinds[id]).map(([n, p]) => [n, p.keep[k]])), l = await level(m, want), w = k ? Math.ceil(PIXELS[k] * 1.15) : 440, h = k ? Math.ceil(PIXELS[k] * 0.62) : 236;
        [src, l].forEach((g, j) => list.push({ pic: draw(g, pic, { len: m.swim.length, px: PIXELS[k], w, h, yaw: -0.5, pitch: 0.25 }), x, y: y + j * 240, times: times[k] }));
        x += w * times[k] + 6;
      }
      y += H;
    }
    png(sheetTo, sheet(1140, y, list));
  }
}
