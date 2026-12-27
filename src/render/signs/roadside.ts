// The signs this game puts up itself (src/render/signs/signs.ts), on the main approaches to the signalised junctions
// (src/traffic/signals.ts: a carriageway of two lanes or more on a trunk, primary or secondary road and their links):
//   a direction board 35 m before the stop line on the traffic's right (an overhead board over three lanes or more), a row
//   for each way out of the junction (left, ahead, right, from the turn between the road in and the road out) naming
//   where it leads: a far town and a nearer district in that direction (places.json: the bearing within 40 degrees),
//   "Tema / Spintex", as Accra's boards read;
//   a speed limit 35 m before it: 100 km/h on a motorway, 80 on a trunk road, 50 in the city;
//   neither where it would stand on another approach's carriageway (two coming in side by side, a slip road's gore).
// Made once, when the signals and the places are in: a few hundred signs, a few milliseconds; and again when the editor
// moves, turns or takes one out (world.json `boards`, by "site id:approach index:b" for a board, ":s" for a speed limit).
import type { FurnEdit } from '../../data/worldEdits';
import type { SignalSite } from '../../traffic/signals';
import { SIGN, row, type SignRec } from './signs';
import { speedDesign, type Arrow } from './faces';

export interface Place { n: string; t: number; x: number; y: number }

/** towns a board names for the far way, and districts for the near (as places.json spells them) */
const FAR = ['Accra Central', 'Tema', 'Kasoa', 'Madina', 'Achimota', 'Aburi', 'Dodowa', 'Amasaman', 'Ashaiman', 'Weija', 'Adenta', 'Prampram',
  'Nsawam', 'Teshie', 'Nungua', 'Accra International Airport'];
const NEAR = ['Osu', 'Legon', 'East Legon', 'Spintex', 'Dansoman', 'Kaneshie', 'Adabraka', 'Lapaz', 'Dzorwulu', 'Cantonments', 'Mallam', 'Kotobabi',
  'Nima', 'Ridge', 'Tesano', 'Haatso', 'Pokuase', 'Ofankor', 'Labone', 'Airport Residential Area', 'Korle Gonno', 'Lartebiokorshie', 'Abossey Okai',
  'Kokomlemle', 'Asylum Down', 'Roman Ridge', 'North Kaneshie', 'Darkuman', 'Odorkor', 'Awoshie', 'Taifa', 'Dome', 'Kwabenya', 'Ashongman', 'Sakumono',
  'Lashibi', 'Abelenkpe', 'Adjiringanor', 'Shiashie', 'La', 'Christiansborg', 'Mamprobi', 'Chorkor', 'Sabon Zongo', 'Alajo', 'Accra New Town'];
/** how a board writes a place */
const SHORT: Record<string, string> = { 'Accra International Airport': 'Airport', 'Airport Residential Area': 'Airport Res.', 'Accra Central': 'Accra' };
/** the N routes through Accra by their roads' names (Ghana Highway Authority numbering: the N1 along the coast by the
 *  motorway and the George Walker Bush Highway, the N4 to Aburi, the N6 to Nsawam and Kumasi) */
const ROUTES: [RegExp, string][] = [[/\bN ?1\b|george (walker )?bush|motorway/i, 'N1'], [/\bN ?4\b|legon|madina road|aburi road|liberation road/i, 'N4'], [/\bN ?6\b|nsawam|kumasi road/i, 'N6']];
/** road classes (roads.py CLS) with boards: motorway, trunk, primary, secondary and their links */
const MAIN = new Set([0, 1, 2, 3, 5, 6, 7, 8]);

/** the national roads' boards are green, the city streets' blue (Kobina, 26 Dec 2026: "some directional signs have green
 *  backgrounds"; which roads is this game's rule, his to change) */
const TRUNK = new Set([0, 1, 5, 6]);

const bearing = (dx: number, dy: number) => ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;
/** whether (x, y) is on the carriageway of one of the site's approaches but `a` (within 0.8 m of its edge, up to 160 m
 *  back from its stop line), or within 6 m of one running the same way as `a`: where two carriageways come in side by
 *  side, the one's sign would stand in the other or on the painted gore between them */
const onRoad = (s: SignalSite, a: SignalSite['approaches'][number], x: number, y: number) => s.approaches.some((b) => {
  if (b === a) return false;
  const h = (b.hd * Math.PI) / 180, dx = Math.sin(h), dy = Math.cos(h), ox = x - b.x, oy = y - b.y, along = -(ox * dx + oy * dy);
  return along > -2 && along < 160 && Math.abs(ox * dy - oy * dx) < b.w / 2 + (Math.abs(turn(a.hd, b.hd)) < 35 ? 6 : 0.8);
});

export function junctionSigns(sites: readonly SignalSite[], places: readonly Place[], ground: (x: number, y: number) => number,
  edits?: Record<string, FurnEdit>, nameAt?: (x: number, y: number) => string | null): SignRec[] {
  const pick = (names: string[]) => names.map((n) => places.find((p) => p.n === n)).filter((p): p is Place => !!p);
  const far = pick(FAR), near = pick(NEAR);
  /** the nearest of `list` whose bearing from (x, y) is within 40 degrees of `b`, between d0 and d1 m */
  const dest = (list: Place[], x: number, y: number, b: number, d0: number, d1: number, not?: Place) => {
    let best: Place | undefined, bd = Infinity;
    for (const p of list) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (p === not || d < d0 || d > d1 || Math.abs(turn(b, bearing(p.x - x, p.y - y))) > 40 || d >= bd) continue;
      best = p; bd = d;
    }
    return best;
  };
  const out: SignRec[] = [];
  /** a sign, as the editor left it (moved, turned, or taken out) */
  const put = (r: SignRec) => {
    const e = edits?.[r.key!];
    if (e?.hidden) return;
    if (e?.x !== undefined && e.y !== undefined) { r.x = e.x; r.y = e.y; r.z = ground(e.x, e.y); }
    if (e?.hd !== undefined) r.head = (e.hd * Math.PI) / 180;
    out.push(r);
  };
  for (const s of sites) {
    if (s.dead || s.placed) continue;
    for (const [ai, a] of s.approaches.entries()) {
      if (!MAIN.has(a.cls) || a.lanes < 2) continue;
      const h = (a.hd * Math.PI) / 180, dx = Math.sin(h), dy = Math.cos(h), rx = dy, ry = -dx, face = Math.atan2(-dx, -dy);
      // the ways out: each other approach's road, leaving; their turns from this one, left to right
      const ways: { arrow: Arrow; t: number; words: string }[] = [];
      for (const b of s.approaches) {
        if (b === a) continue;
        const out = (b.hd + 180) % 360, t = turn(a.hd, out);
        if (Math.abs(t) > 150) continue;
        const arrow: Arrow = Math.abs(t) < 30 ? 'up' : t < -60 ? 'left' : t < 0 ? 'upleft' : t > 60 ? 'right' : 'upright';
        if (ways.some((w) => w.arrow === arrow)) continue;
        const f = dest(far, s.x, s.y, out, 2500, 45000), n = dest(near, s.x, s.y, out, 700, 8000, f);
        const words = [f, n].filter((p): p is Place => !!p).map((p) => SHORT[p.n] ?? p.n).join(' / ');
        if (words) ways.push({ arrow, t, words });
      }
      if (!ways.length) continue;
      ways.sort((p, q) => p.t - q.t);
      const rows = ways.slice(0, 3).map((w) => row(w.arrow, w.words));
      const over = a.lanes >= 3 && a.cls <= 2;
      const back = over ? 45 : 35, side = a.w / 2 + (over ? 1.2 : 2.2);
      const name = nameAt?.(a.x - dx * 25, a.y - dy * 25), route = name && a.cls <= 2 ? ROUTES.find(([re]) => re.test(name))?.[1] : undefined;
      const bx = a.x - dx * back + rx * side, by = a.y - dy * back + ry * side, half = over ? 0 : 1.5;
      if (!onRoad(s, a, bx - rx * half, by - ry * half) && !onRoad(s, a, bx + rx * half, by + ry * half))
        put({ x: bx, y: by, z: ground(bx, by), head: face, shape: over ? SIGN.overhead : rows.length > 2 ? SIGN.board3 : SIGN.board2, design: -1, text: rows, route, green: !!route || TRUNK.has(a.cls), key: `${s.id}:${ai}:b` });
      const kmh = a.cls === 0 || a.cls === 5 ? 100 : a.cls === 1 || a.cls === 6 ? 80 : 50;
      const sx = a.x - dx * (back + 35) + rx * (a.w / 2 + 1.1), sy = a.y - dy * (back + 35) + ry * (a.w / 2 + 1.1);
      if (!onRoad(s, a, sx, sy)) put({ x: sx, y: sy, z: ground(sx, sy), head: face, shape: SIGN.round, design: speedDesign(kmh), key: `${s.id}:${ai}:s` });
    }
  }
  return out;
}
