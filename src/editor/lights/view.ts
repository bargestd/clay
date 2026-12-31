// What is drawn over a view for the lights in it, and what a drag on it does: a badge at each light, the picked one's beam, reach, size and
// stop plane, and its grips. One piece for the playground (playground/lights.html), the world editor and the model editor; each gives it a
// LightView of its own. Drawn as SVG, only while somebody edits.
import * as THREE from 'three';
import { mountOn } from '../../render/lights/fixtures';
import { FIELDS, KINDS, LIGHT_DEFAULT, type LightDoc, type Vec3 } from '../../render/lights/doc';

/** a view with lights in it */
export interface LightView {
  camera: THREE.PerspectiveCamera;
  /** its size (CSS pixels) */
  width: number;
  height: number;
  /** a change to the picked light */
  edit(patch: Partial<LightDoc>): void;
  /** what the mouse's ray meets */
  hit(r: THREE.Ray): THREE.Vector3 | null;
  /** how far off a light's axis meets something */
  reachTo(p: THREE.Vector3, way: THREE.Vector3): number;
  plane(l: LightDoc): readonly number[] | null;
}
/** places: map axes (east, north, up) and three's */
export const T = (p: readonly number[], o = new THREE.Vector3()): THREE.Vector3 => o.set(p[0], p[2], -p[1]);
export const E = (v: THREE.Vector3): Vec3 => [v.x, -v.z, v.y];

/** the way a light faces */
export const dirOf = (l: LightDoc): THREE.Vector3 => { const b = (l.bearing_deg * Math.PI) / 180, t = (l.down_deg * Math.PI) / 180; return T([Math.sin(b) * Math.cos(t), Math.cos(b) * Math.cos(t), -Math.sin(t)]); };
/** the way it faces, and its own across and up */
export function axes(l: LightDoc): { f: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3 } {
  const f = dirOf(l), t = (l.bearing_deg * Math.PI) / 180, a = T([Math.cos(t), -Math.sin(t), 0]).applyAxisAngle(f, (-l.roll_deg * Math.PI) / 180);
  return { f, a, b: a.clone().cross(f) };
}
export interface Handle { id: string; at: THREE.Vector3; look: string; title: string; drag(r: THREE.Ray): void }
const PLANE = new THREE.Plane(), HIT = new THREE.Vector3();
/** how far along a line through p (unit way d) the mouse's ray passes nearest */
function along(r: THREE.Ray, p: THREE.Vector3, d: THREE.Vector3): number {
  const w = p.clone().sub(r.origin), b = d.dot(r.direction), k = 1 - b * b;
  return k < 1e-4 ? 0 : (b * w.dot(r.direction) - w.dot(d)) / k;
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(0, 0, -1);
/** the grips a light has: moved along three axes (`move`), its reach, what it is aimed at, its beam and its size */
export function handles(l: LightDoc, v: LightView, move = true): Handle[] {
  const { camera, edit, reachTo } = v;
  const p = T(l.at_m), { f, a, b } = axes(l), out: Handle[] = [], size = camera.position.distanceTo(p) * 0.13, aimed = l.type !== 'point';
  if (move) for (const [k, d, c, name] of [[0, X, '#ff5d5d', 'east'], [1, N, '#62d26f', 'north'], [2, Y, '#5aa2ff', 'up']] as const)
    out.push({ id: `move-${name}`, at: p.clone().addScaledVector(d, size), look: c, title: `Move ${name}`, drag: (r) => { const at = [...l.at_m] as Vec3; at[k] = +(l.at_m[k] + along(r, p, d) - size).toFixed(2); edit({ at_m: at }); } });
  const rd = aimed && l.type !== 'tube' ? f : X;
  out.push({ id: 'reach', at: p.clone().addScaledVector(rd, l.reach_m), look: '#ffd166', title: `Reach ${l.reach_m} m`, drag: (r) => edit({ reach_m: +Math.max(0.5, along(r, p, rd)).toFixed(1) }) });
  if (aimed) {
    const d = Math.min(l.reach_m * 0.6, Math.max(1.2, reachTo(p, f)));
    out.push({ id: 'aim', at: p.clone().addScaledVector(f, d), look: '#ffffff', title: 'Aim: drag it onto what it should light', drag: (r) => {
      const h = v.hit(r);
      // (over the sky: at the place under the mouse as far off as the handle)
      const at = h ? h.clone() : r.at(camera.position.distanceTo(p) + d, new THREE.Vector3());
      if (at.distanceTo(p) < 0.2) return;
      const w = E(at.sub(p).normalize());
      edit({ bearing_deg: +((Math.atan2(w[0], w[1]) * 180) / Math.PI).toFixed(1), down_deg: +((-Math.asin(w[2]) * 180) / Math.PI).toFixed(1) });
    } });
  }
  if (l.type === 'spot') for (const [key, s, c] of [['beam_gone_deg', 1, '#ff9f43'], ['beam_full_deg', -1, '#ffe08a']] as const) {
    const t = (l[key] * Math.PI) / 180, d = Math.min(l.reach_m, 2.2);
    out.push({ id: key, at: p.clone().addScaledVector(f, d * Math.cos(t)).addScaledVector(a, s * d * Math.sin(t)), look: c, title: `${FIELDS[key]!.label} ${l[key]}°`, drag: (r) => {
      PLANE.setFromNormalAndCoplanarPoint(b, p);
      if (!r.intersectPlane(PLANE, HIT)) return;
      HIT.sub(p);
      const g = +((Math.atan2(Math.abs(HIT.dot(a)), HIT.dot(f)) * 180) / Math.PI).toFixed(1);
      edit(key === 'beam_gone_deg' ? { beam_gone_deg: Math.min(89, Math.max(1, g)), beam_full_deg: Math.min(l.beam_full_deg, Math.max(0, g - 0.5)) } : { beam_full_deg: Math.min(88, g, l.beam_gone_deg - 0.5) });
    } });
  }
  if (l.type === 'tube' || l.type === 'panel' || l.type === 'disc') for (const s of [1, -1])
    out.push({ id: `end${s}`, at: p.clone().addScaledVector(a, (s * l.length_m) / 2), look: '#7ee0ff', title: `${l.length_m} m`, drag: (r) => edit({ length_m: +Math.max(0.02, 2 * s * along(r, p, a)).toFixed(2) }) });
  if (l.type === 'panel') for (const s of [1, -1])
    out.push({ id: `side${s}`, at: p.clone().addScaledVector(b, (s * l.height_m) / 2), look: '#7ee0ff', title: `${l.height_m} m`, drag: (r) => edit({ height_m: +Math.max(0.02, 2 * s * along(r, p, b)).toFixed(2) }) });
  return out;
}
const PT = new THREE.Vector3();
/** where a place is in the view (CSS pixels of it), null behind the eye */
export const px = (p: THREE.Vector3, { camera, width, height }: LightView): [number, number] | null => { PT.copy(p).applyMatrix4(camera.matrixWorldInverse); if (PT.z > -camera.near) return null; PT.applyMatrix4(camera.projectionMatrix); return [((PT.x + 1) / 2) * width, ((1 - PT.y) / 2) * height]; };
export const line = (v: LightView, pts: THREE.Vector3[], c: string, w = 1.2, dash = ''): string => { let d = '', pen = false; for (const p of pts) { const s = px(p, v); if (!s) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${s[0].toFixed(1)} ${s[1].toFixed(1)}`; pen = true; } return `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"${dash && ` stroke-dasharray="${dash}"`}/>`; };
const ring = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, r: number, r2 = r): THREE.Vector3[] => Array.from({ length: 49 }, (_, i) => p.clone().addScaledVector(a, r * Math.cos((i * Math.PI) / 24)).addScaledVector(b, r2 * Math.sin((i * Math.PI) / 24)));
/** its beam or its reach, its size, and the plane its light stops at, as SVG */
export function outline(l: LightDoc, v: LightView): string {
  const { reachTo } = v, p = T(l.at_m), { f, a, b } = axes(l), c = '#ffd166', plane = v.plane(l);
  let s = '';
  if (l.type === 'spot') {
    const at = (g: number, d: number) => ring(p.clone().addScaledVector(f, d * Math.cos((g * Math.PI) / 180)), a, b, d * Math.sin((g * Math.PI) / 180));
    const end = at(l.beam_gone_deg, l.reach_m);
    s += line(v, end, c) + line(v, at(l.beam_full_deg, l.reach_m), c, 1, '4 4');
    for (const k of [0, 12, 24, 36]) s += line(v, [p, end[k]], c);
  } else if (l.type === 'road') {
    const h = Math.max(1, reachTo(p, f)), q4 = [[-2, -1.05], [2, -1.05], [2, 1.05], [-2, 1.05], [-2, -1.05]].map(([x, y]) => p.clone().addScaledVector(f, h).addScaledVector(a, x * h).addScaledVector(b, y * h));
    s += line(v, q4, c); for (const k of [0, 1, 2, 3]) s += line(v, [p, q4[k]], c, 1, '4 4');
  } else {
    s += line(v, ring(p, X, N, l.reach_m), c) + line(v, ring(p, X, Y, l.reach_m), c, 1, '4 4') + line(v, ring(p, N, Y, l.reach_m), c, 1, '4 4');
    const u = a.clone().multiplyScalar(l.length_m / 2), t = b.clone().multiplyScalar(l.height_m / 2);
    if (l.type === 'tube') s += line(v, [p.clone().sub(u), p.clone().add(u)], '#7ee0ff', 2);
    if (l.type === 'panel') s += line(v, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => p.clone().addScaledVector(u, x).addScaledVector(t, y)), '#7ee0ff', 2);
    if (l.type === 'disc') s += line(v, ring(p, a, b, l.length_m / 2), '#7ee0ff', 2);
    if (l.type === 'panel' || l.type === 'disc') s += line(v, [p, p.clone().addScaledVector(f, Math.min(1.5, l.reach_m))], '#fff', 1, '4 4');
  }
  if (plane) {
    // (where its light stops: a square of the plane by the lamp)
    const n = T([plane[0], plane[1], plane[2]]), o = p.clone().addScaledVector(n, -(n.dot(p) - plane[3]) + 0.03), t = Math.abs(n.y) > 0.9 ? X.clone() : Y.clone(), w = t.clone().cross(n).normalize();
    t.crossVectors(n, w);
    s += line(v, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => o.clone().addScaledVector(t, x * 0.6).addScaledVector(w, y * 0.6)), '#ff6b9d', 1.4, '2 3');
  }
  return s;
}

/** a light's colour as its badge shows it */
export const badgeOf = (l: LightDoc): string => l.colour || (l.kelvin < 3500 ? '#ffc477' : l.kelvin < 5200 ? '#fff0d6' : '#dbe8ff');
/** everything drawn over the view for these lights: a badge each, the outlines of the picked, and the grips of one picked alone */
export function draw(all: readonly LightDoc[], picked: readonly string[], off: (l: LightDoc) => boolean, v: LightView, move = true): { svg: string; shown: { id: string; x: number; y: number }[]; grips: Handle[] } {
  let s = '';
  const shown: { id: string; x: number; y: number }[] = [], P0 = new THREE.Vector3();
  for (const l of all) {
    const c = px(T(l.at_m, P0), v);
    if (!c || c[0] < -20 || c[1] < -20 || c[0] > v.width + 20 || c[1] > v.height + 20) continue;
    shown.push({ id: l.id, x: c[0], y: c[1] });
    const on = picked.includes(l.id), dark = off(l);
    s += `<circle data-light="${l.id}"${on ? ' class="on"' : ''} cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${on ? 8 : 6}" fill="${badgeOf(l)}" fill-opacity="${dark ? 0.12 : 0.8}" stroke="${on ? '#ff8a1f' : '#0b0d12'}" stroke-width="${on ? 3 : 1.5}"${dark ? ' stroke-dasharray="3 2"' : ''}/>`;
  }
  const by = picked.map((id) => all.find((l) => l.id === id)).filter((l): l is LightDoc => !!l), one = by.length === 1 ? by[0] : null, grips = one ? handles(one, v, move) : [];
  for (const l of by.slice(0, 12)) s += outline(l, v);
  for (const g of grips) {
    const c = px(g.at, v);
    if (!c) continue;
    if (g.id.startsWith('move')) s += line(v, [T(one!.at_m), g.at], g.look, 2.5);
    s += `<circle data-grip="${g.id}" cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="5.5" fill="${g.look}" stroke="#0b0d12" stroke-width="1.5"><title>${g.title}</title></circle>`;
  }
  return { svg: s, shown, grips };
}
/** the grip, or the badge, under a place in the view */
export const gripAt = (grips: readonly Handle[], x: number, y: number, v: LightView): Handle | null => grips.find((g) => { const c = px(g.at, v); return c && Math.hypot(c[0] - x, c[1] - y) < 9; }) ?? null;
export function badgeAt(shown: readonly { id: string; x: number; y: number }[], x: number, y: number): string | null { let b: string | null = null, d = 11; for (const s of shown) { const k = Math.hypot(s.x - x, s.y - y); if (k < d) { d = k; b = s.id; } } return b; }
/** where a new light of a kind goes on a surface: on a wall or under a ceiling fixed there and facing out; over the ground as high as its kind stands */
export function spotFor(kind: string, h: { point: THREE.Vector3; normal: THREE.Vector3 }): { at_m: Vec3; bearing_deg?: number; down_deg?: number } {
  const k = KINDS[kind];
  if (k.set.lamp) return mountOn({ ...LIGHT_DEFAULT, ...k.set, id: '' } as LightDoc, E(h.point), E(h.normal), k.up_m) as { at_m: Vec3 };
  const n = E(h.normal), p = E(h.point), type = k.set.type ?? 'point', off = 0.07 + (type === 'point' ? k.set.bulb_radius_m ?? 0.03 : 0);
  return { at_m: (n[2] > 0.7 ? [p[0], p[1], p[2] + k.up_m] : p.map((v, i) => v + n[i] * off)) as Vec3, ...(Math.abs(n[2]) < 0.7 ? { bearing_deg: (Math.atan2(n[0], n[1]) * 180) / Math.PI, ...(type === 'tube' ? { down_deg: 0 } : {}) } : {}) };
}
