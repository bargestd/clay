// Place labels: a pool of DOM labels, projected and de-overlapped every other frame. Areas and neighbourhoods
// (places.json) plus the detailed names (names.json, pipeline/accra_pipeline/names.py): localities, estates, junctions
// and trotro stops, public places, named buildings, street names laid along their roads, and areas named in the
// toolbox. Each kind has its own range and height window, so the city reads in layers as you come down: districts from
// high up, then neighbourhoods and estates, then junctions and main roads, then side streets and public places.
// Shown or not (one switch, L), and which kinds: the Debug drop-up in the status bar lists them (src/editor).
import * as THREE from 'three';
import type { Place } from '../data/manifest';
import type { TerrainSampler } from '../gen/terrainSampler';
import { viewRect } from './viewport';


/** public/data/v1/names.json */
export interface NamesData {
  v: number;
  cats: string[];
  pts: [string, number, number, number][];
  /** n name, c class (0 trunk ... 6 path), a anchors (x, y, angle deg) * k, l centrelines (x0, y0, dx, dy, ...) */
  roads: { n: string; c: number; a: number[]; l: number[][] }[];
}

/** an area named in the toolbox */
export interface NamedArea { id: string; name: string; kind: 'building' | 'road' | 'place'; ring: [number, number][] }

/** text placed in the editor (Clay's Text: a gate's name, a sign, a note): at a point (local m) and a height above the
 *  ground there, in one of three sizes, its colour, on a dark plate or not, seen within its range (m) */
export interface TextLabel { id: string; text: string; x: number; y: number; h: number; size: 0 | 1 | 2; colour?: string; plate?: boolean; range: number; hidden?: boolean }

/** label kinds: rank (lower wins), range (m), height window above ground (m), label height (m), css class */
interface Kind { rank: number; maxD: number; minAgl: number; maxAgl: number; yOff: number; cls: string; w: number }
const K = (rank: number, maxD: number, minAgl: number, maxAgl: number, yOff: number, cls: string, w = 7): Kind =>
  ({ rank, maxD, minAgl, maxAgl, yOff, cls, w });
const PLACE_KIND: Record<number, Kind> = {
  0: K(0, 7000, 110, 1e9, 70, 't0', 9.5), 1: K(2, 2600, 70, 1e9, 70, 't1'), 2: K(5, 1500, 40, 900, 45, 't2'),
  3: K(1, 2600, 25, 1e9, 45, 't3'),
};
/** names.json categories (pipeline names.py CATS) */
const CAT_KIND: Record<string, Kind> = {
  locality: K(5, 1500, 40, 900, 45, 't2'), estate: K(5, 1400, 30, 900, 30, 'es'), district: K(6, 1000, 20, 600, 25, 'es'),
  junction: K(3, 1300, 0, 700, 16, 'jn'),
  stop: K(7, 650, 0, 380, 9, 'sp', 6.5), school: K(8, 550, 0, 260, 14, 'po ps'), worship: K(8, 550, 0, 260, 16, 'po pw'),
  health: K(7, 700, 0, 320, 16, 'po ph'), market: K(6, 900, 0, 450, 12, 'po pm'), hotel: K(8, 550, 0, 260, 22, 'po pl'),
  mall: K(6, 900, 0, 450, 16, 'po pm'), civic: K(7, 650, 0, 300, 16, 'po pc'), park: K(7, 800, 0, 400, 8, 'po pp'),
  sport: K(8, 600, 0, 300, 10, 'po pp'), station: K(6, 800, 0, 400, 10, 'po pt'), building: K(9, 420, 0, 200, 22, 'po pb'),
};
const STREET_KIND: Kind[] = [
  K(2.5, 1600, 0, 900, 2.5, 'st s0', 7.5), K(3.5, 1100, 0, 600, 2.5, 'st s1'), K(4.5, 800, 0, 450, 2.5, 'st s2'),
  K(6.5, 520, 0, 320, 2.5, 'st s3'), K(7.5, 380, 0, 240, 2.5, 'st s4', 6.5), K(9, 240, 0, 140, 2.5, 'st s5', 6.5),
  K(10, 160, 0, 90, 2.5, 'st s6', 6),
];
const AREA_KIND: Record<NamedArea['kind'], Kind> = {
  building: K(1.5, 1500, 0, 1e9, 12, 't3 ua'), road: K(2, 1200, 0, 900, 3, 'st ua'), place: K(1.5, 2500, 0, 1e9, 24, 't1 ua'),
};

interface Item { n: string; k: Kind; X: number; Y: number; Z: number; ang?: number; tag: number; c?: string }
const TAG = { area: 0, neighbourhood: 1, locality: 2, landmark: 3, junction: 4, stop: 5, poi: 6, street: 7, user: 8, estate: 9, text: 10 } as const;
/** the kinds a player can switch on and off, as bits of `Labels.kinds` */
export const LABEL_KINDS: { id: string; name: string; bits: number }[] = [
  { id: 'districts', name: 'Districts', bits: 1 << TAG.area },
  { id: 'neighbourhoods', name: 'Neighbourhoods and localities', bits: (1 << TAG.neighbourhood) | (1 << TAG.locality) },
  { id: 'estates', name: 'Estates', bits: 1 << TAG.estate },
  { id: 'landmarks', name: 'Landmarks', bits: 1 << TAG.landmark },
  { id: 'junctions', name: 'Junctions', bits: 1 << TAG.junction },
  { id: 'stops', name: 'Trotro stops', bits: 1 << TAG.stop },
  { id: 'places', name: 'Public places', bits: 1 << TAG.poi },
  { id: 'streets', name: 'Street names', bits: 1 << TAG.street },
  { id: 'named', name: 'Areas named in the editor', bits: 1 << TAG.user },
  { id: 'text', name: 'Text placed in the editor', bits: 1 << TAG.text },
];
export const ALL_LABEL_KINDS = LABEL_KINDS.reduce((m, k) => m | k.bits, 0);
const POOL = 64;
/** labels that may appear per update (each new one costs a text layout) */
const NEW_PER_UPDATE = 6;

export class Labels {
  private items: Item[] = [];
  private pool: HTMLDivElement[] = [];
  /** labels on screen and their elements; elements not in use */
  private readonly bound = new Map<Item, HTMLDivElement>();
  private free: HTMLDivElement[] = [];
  private readonly v = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  /** named roads: centrelines for "on which road" (flat x, y per road, NaN between parts) */
  private streets: { n: string; c: number; pts: Float32Array; bb: [number, number, number, number] }[] = [];
  private user: (NamedArea & { bb: [number, number, number, number] })[] = [];
  /** labels drawn at all */
  on = true;
  /** which kinds (bits of LABEL_KINDS) */
  kinds = ALL_LABEL_KINDS;

  constructor(root: HTMLElement, places: Place[], private terrain: TerrainSampler) {
    for (const p of places) {
      const k = PLACE_KIND[p.t];
      if (k) this.items.push(this.item(p.n, k, p.x, p.y, p.t === 0 ? TAG.area : p.t === 1 ? TAG.neighbourhood : p.t === 2 ? TAG.locality : TAG.landmark));
    }
    for (let i = 0; i < POOL; i++) {
      const d = document.createElement('div');
      d.className = 'lbl';
      root.appendChild(d);
      this.pool.push(d);
      this.free.push(d);
    }
  }

  private item(n: string, k: Kind, x: number, y: number, tag: number, ang?: number): Item {
    return { n, k, X: x, Z: -y, Y: Math.max(this.terrain.heightAt(x, y), 0) + k.yOff, tag, ang };
  }

  /** the detailed names (loaded after the city is flyable), taken in slices of a few milliseconds so no frame stalls */
  async addNames(d: NamesData): Promise<void> {
    let t0 = performance.now();
    const yieldSometimes = async () => {
      if (performance.now() - t0 < 4) return;
      await new Promise((r) => setTimeout(r, 0));
      t0 = performance.now();
    };
    for (const [n, c, x, y] of d.pts) {
      await yieldSometimes();
      const cat = d.cats[c], k = CAT_KIND[cat];
      if (!k) continue;
      const tag = cat === 'junction' ? TAG.junction : cat === 'stop' ? TAG.stop : cat === 'locality' ? TAG.locality : cat === 'estate' ? TAG.estate : TAG.poi;
      this.items.push(this.item(n, k, x, y, tag));
    }
    for (const r of d.roads) {
      await yieldSometimes();
      const k = STREET_KIND[Math.min(r.c, STREET_KIND.length - 1)];
      for (let i = 0; i + 2 < r.a.length; i += 3) this.items.push(this.item(r.n, k, r.a[i], r.a[i + 1], TAG.street, (r.a[i + 2] * Math.PI) / 180));
      const flat: number[] = [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const l of r.l) {
        let x = l[0], y = l[1];
        if (flat.length) flat.push(NaN, NaN);
        flat.push(x, y);
        for (let j = 2; j + 1 < l.length; j += 2) { x += l[j]; y += l[j + 1]; flat.push(x, y); }
      }
      for (let j = 0; j < flat.length; j += 2) {
        if (Number.isNaN(flat[j])) continue;
        x0 = Math.min(x0, flat[j]); x1 = Math.max(x1, flat[j]); y0 = Math.min(y0, flat[j + 1]); y1 = Math.max(y1, flat[j + 1]);
      }
      this.streets.push({ n: r.n, c: r.c, pts: new Float32Array(flat), bb: [x0, y0, x1, y1] });
    }
  }

  /** areas named in the toolbox: a label at their centre, and they win the "where" line when you are inside one */
  setUserAreas(areas: NamedArea[]): void {
    this.items = this.items.filter((i) => i.tag !== TAG.user);
    for (const [item, el] of this.bound) if (item.tag === TAG.user) { this.bound.delete(item); el.style.display = 'none'; this.free.push(el); }
    this.user = [];
    for (const a of areas) {
      if (a.ring.length < 3) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
      for (const [x, y] of a.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); cx += x; cy += y; }
      cx /= a.ring.length; cy /= a.ring.length;
      this.user.push({ ...a, bb: [x0, y0, x1, y1] });
      // a road stretch: the label lies along the stretch's long axis
      let ang: number | undefined;
      if (a.kind === 'road') {
        let sxx = 0, syy = 0, sxy = 0;
        for (const [x, y] of a.ring) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy); }
        ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      }
      this.items.push(this.item(a.name, AREA_KIND[a.kind], cx, cy, TAG.user, ang));
    }
  }

  /** the eye is in a building (src/mall/city.ts): no names of what is outside it */
  muted = false;
  update(camera: THREE.PerspectiveCamera, agl = 1000): void {
    if (!this.on || this.muted) {
      for (const [, el] of this.bound) { el.style.display = 'none'; this.free.push(el); }
      this.bound.clear();
      return;
    }
    const cam = camera.position, W = viewRect.w, H = viewRect.h;
    const cands: { p: Item; d: number; sx: number; sy: number; rot: number; op: number }[] = [];
    for (const p of this.items) {
      const k = p.k;
      if (((this.kinds >> p.tag) & 1) === 0) continue;
      if (agl > k.maxAgl * 1.25 || agl < k.minAgl * 0.6) continue;
      // street-level kinds reach less far the lower you are, so the skyline stays clear at eye level
      const maxD = k.minAgl > 0 ? k.maxD : Math.min(k.maxD, k.maxD * 0.25 + agl * 3);
      const dx = p.X - cam.x, dz = p.Z - cam.z;
      if (Math.abs(dx) > maxD || Math.abs(dz) > maxD) continue;
      const d = Math.hypot(dx, dz, p.Y - cam.y);
      if (d > maxD || d < 12) continue;
      this.v.set(p.X, p.Y, p.Z).project(camera);
      if (this.v.z > 1 || this.v.x < -1.05 || this.v.x > 1.05 || this.v.y < -1.05 || this.v.y > 1.05) continue;
      const sx = ((this.v.x + 1) / 2) * W, sy = ((1 - this.v.y) / 2) * H;
      let rot = 0;
      if (p.ang !== undefined) {
        // lay the name along the road: project a few metres either way along it
        const ca = Math.cos(p.ang) * 8, sa = Math.sin(p.ang) * 8;
        this.v2.set(p.X + ca, p.Y, p.Z - sa).project(camera);
        const ex = ((this.v2.x + 1) / 2) * W - sx, ey = ((1 - this.v2.y) / 2) * H - sy;
        if (this.v2.z > 1 || Math.hypot(ex, ey) < 3) continue;
        rot = Math.atan2(ey, ex);
        if (rot > Math.PI / 2) rot -= Math.PI; else if (rot < -Math.PI / 2) rot += Math.PI;
      }
      // fade at the ends of the range and the height window
      const op = Math.min(1, (maxD - d) / (maxD * 0.25), (k.maxAgl * 1.25 - agl) / (k.maxAgl * 0.25 + 1),
        k.minAgl > 0 ? (agl - k.minAgl * 0.6) / (k.minAgl * 0.4) : 1);
      if (op <= 0.02) continue;
      cands.push({ p, d, sx, sy, rot, op });
    }
    cands.sort((a, b) => a.p.k.rank - b.p.k.rank || a.d - b.d);
    const placed: number[][] = [];
    const shownStreets = new Map<string, number[][]>();
    const show: { c: (typeof cands)[number]; street: boolean }[] = [];
    for (const c of cands) {
      if (show.length >= POOL) break;
      const w = c.p.n.length * c.p.k.w + 14, h = 18;
      const cr = Math.abs(Math.cos(c.rot)), sr = Math.abs(Math.sin(c.rot));
      const bw = w * cr + h * sr, bh = w * sr + h * cr;
      const street = c.p.k.cls.startsWith('st');
      const box = street ? [c.sx - bw / 2, c.sy - bh / 2, c.sx + bw / 2, c.sy + bh / 2] : [c.sx - w / 2, c.sy - h, c.sx + w / 2, c.sy];
      if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
      // the same street name only once per 420 px of screen
      if (street) {
        const prev = shownStreets.get(c.p.n);
        if (prev?.some(([x, y]) => Math.hypot(x - c.sx, y - c.sy) < 420)) continue;
        if (prev) prev.push([c.sx, c.sy]); else shownStreets.set(c.p.n, [[c.sx, c.sy]]);
      }
      placed.push(box);
      show.push({ c, street });
    }
    // Each label keeps its element while it stays on screen (changing an element's text makes the browser lay it out
    // again, and a whole pool of them at once stalls the frame); new labels take free elements, a few per update.
    const keep = new Set(show.map((x) => x.c.p));
    for (const [item, el] of this.bound) if (!keep.has(item)) { this.bound.delete(item); el.style.display = 'none'; this.free.push(el); }
    let fresh = 0;
    for (const { c, street } of show) {
      let el = this.bound.get(c.p);
      if (!el) {
        if (fresh >= NEW_PER_UPDATE || !this.free.length) continue;
        el = this.free.pop()!;
        fresh++;
        this.bound.set(c.p, el);
        el.textContent = c.p.n;
        el.className = 'lbl ' + c.p.k.cls;
        el.style.color = c.p.c ?? '';
        el.style.display = 'block';
      }
      el.style.opacity = Math.min(1, c.op).toFixed(2);
      el.style.transform = street
        ? `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px) translate(-50%, -50%) rotate(${c.rot.toFixed(3)}rad)`
        : `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  /** text placed in the editor: labels of their own, ranked over the city's names */
  setTexts(texts: readonly TextLabel[]): void {
    this.items = this.items.filter((i) => i.tag !== TAG.text);
    for (const [item, el] of this.bound) if (item.tag === TAG.text) { this.bound.delete(item); el.style.display = 'none'; el.style.color = ''; this.free.push(el); }
    for (const t of texts) {
      if (t.hidden || !t.text.trim()) continue;
      const k = K(0.5, t.range, 0, 1e9, t.h, `tx tx${t.size}${t.plate ? ' plate' : ''}`, [6.5, 8.5, 11.5][t.size] ?? 8.5);
      const it = this.item(t.text, k, t.x, t.y, TAG.text);
      if (t.colour) it.c = t.colour;
      this.items.push(it);
    }
  }

  /** where the camera is (local x, y), most specific first: a named area you are inside, the road under you, the
   *  junction or stop nearby, the neighbourhood or estate, the district */
  where(x: number, y: number, agl: number): { place: string | null; area: string | null; detail: string[] } {
    const z = -y;
    let user: string | null = null;
    for (const a of this.user) {
      if (x < a.bb[0] || x > a.bb[2] || y < a.bb[1] || y > a.bb[3]) continue;
      if (inRing(x, y, a.ring)) { user = a.name; if (a.kind === 'building') break; }
    }
    const near = (tags: number[], maxD: number): Item | null => {
      let best: Item | null = null, bd = maxD;
      for (const p of this.items) {
        if (!tags.includes(p.tag)) continue;
        const d = Math.hypot(p.X - x, p.Z - z);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    const area = near([TAG.area], 2600);
    const local = near([TAG.neighbourhood, TAG.locality, TAG.estate], 1100);
    const detail: string[] = [];
    if (agl < 260) {
      const road = this.roadAt(x, y, 28);
      if (road) detail.push(road);
    }
    if (agl < 600) {
      const j = near([TAG.junction, TAG.stop], 380);
      if (j) detail.push('near ' + j.n);
    }
    if (user) detail.unshift(user);
    return { place: local ? local.n : area ? area.n : null, area: area && local && area.n !== local.n ? area.n : null, detail };
  }

  /** name of the nearest named road within `maxD` metres */
  roadAt(x: number, y: number, maxD: number): string | null {
    let best: string | null = null, bd = maxD, bc = 9;
    for (const s of this.streets) {
      if (x < s.bb[0] - maxD || x > s.bb[2] + maxD || y < s.bb[1] - maxD || y > s.bb[3] + maxD) continue;
      const p = s.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3];
        if (Number.isNaN(ax) || Number.isNaN(bx)) continue;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const d = Math.hypot(ax + dx * t - x, ay + dy * t - y) + s.c * 1.5;     // prefer the bigger road at a junction
        if (d < bd || (d === bd && s.c < bc)) { bd = d; best = s.n; bc = s.c; }
      }
    }
    return best;
  }

  /** the named street nearest a point within maxD (m): its name, class (0 trunk .. 6 path) and the stretch of it there
   *  (the part of its line the point is on: local metres, x, y pairs) */
  streetAt(x: number, y: number, maxD: number): { n: string; c: number; pts: Float32Array } | null {
    let best: { s: Labels['streets'][number]; i: number } | null = null, bd = maxD;
    for (const s of this.streets) {
      if (x < s.bb[0] - maxD || x > s.bb[2] + maxD || y < s.bb[1] - maxD || y > s.bb[3] + maxD) continue;
      const p = s.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3];
        if (Number.isNaN(ax) || Number.isNaN(bx)) continue;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
        if (d < bd) { bd = d; best = { s, i }; }
      }
    }
    if (!best) return null;
    // (the part: from the NaN before it to the NaN after)
    const p = best.s.pts;
    let a = best.i, b = best.i + 2;
    while (a > 0 && !Number.isNaN(p[a - 2])) a -= 2;
    while (b + 2 < p.length && !Number.isNaN(p[b + 2])) b += 2;
    return { n: best.s.n, c: best.s.c, pts: p.slice(a, b + 2) };
  }

  nearestArea(x: number, z: number): string | null {
    return this.where(x, -z, 1000).place;
  }
}

function inRing(x: number, y: number, r: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
