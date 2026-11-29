import * as THREE from 'three';
import { STRAND_PARTS } from './strandMaterial';

/**
 * The strands the strand shaders draw, as polylines: the same hairs, worked out here
 * instead of on the GPU, for the glTF export. (Level of detail and the wave of a braid's
 * base hair are left out: every strand is given, as a line from root to tip.)
 */
export interface StrandLines {
  /** Which hair these are: 'hair' (short hair on the scalp) or a part's name. */
  name: string;
  positions: Float32Array;
  /** Pairs of points: line segments. */
  index: Uint32Array;
  strands: number;
}

/** Hair on the skin at a strand's root, as the scalp map gives it to the shader. */
export interface RootSample {
  edge: number;
  density: number;
  /** Length of the head's short hair there (m). */
  shell: number;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (x: number) => x - Math.floor(x);
/** The shaders' hash of a lattice cell (see scalpHash3). */
function hash3(x: number, y: number, z: number): number {
  x = fract(x * 0.1031);
  y = fract(y * 0.1031);
  z = fract(z * 0.1031);
  const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

class Builder {
  private readonly lists = new Map<string, { pos: number[]; idx: number[]; strands: number }>();
  line(name: string, points: number[]) {
    let l = this.lists.get(name);
    if (!l) this.lists.set(name, (l = { pos: [], idx: [], strands: 0 }));
    const base = l.pos.length / 3;
    for (const v of points) l.pos.push(v);
    for (let i = 0; i < points.length / 3 - 1; i++) l.idx.push(base + i, base + i + 1);
    l.strands++;
  }
  done(): StrandLines[] {
    return [...this.lists].map(([name, l]) => ({ name, positions: new Float32Array(l.pos), index: new Uint32Array(l.idx), strands: l.strands }));
  }
}

/** One strand, as the strand shaders draw it. */
export interface Strand {
  /** 0: short hair on the scalp; else the part's number (1 beard, 2 moustache, 3 brows, 4 sideburns, 5 lashes, 6 lower lashes). */
  part: number;
  /** Points along it, root first (xyz, xyz, ...). */
  points: number[];
  /** The skin's normal at its root. */
  normal: THREE.Vector3;
  /** Its three random numbers. */
  rnd: [number, number, number];
  /** Its length (m). */
  length: number;
  /** The radius of its coil (m); 0 if it is straight (or its coil was left out). */
  coil: number;
  /** Whether it is hair drawn in to a rope or a braid, or root hair under longer hair. */
  gathered: boolean;
  /** Whether it is root hair under longer hair (cards lie over it). */
  covered: boolean;
  /** How far its tip hangs down under its own weight (m; a point a share t along it hangs t² of this). 0: it does not hang. */
  sag: number;
}

export interface StrandOptions {
  /** Reads the hair field at a root, in place of the values stored with each strand. */
  sample?: (x: number, y: number, z: number) => RootSample;
  /** Which strands (by their place in their buffer; default: all). */
  scalp?: (i: number, rnd: ArrayLike<number>) => boolean;
  face?: (i: number, rnd: ArrayLike<number>) => boolean;
  /** Leave the coil out of each strand: the line a coil winds round, in few points (as a card follows it). */
  spine?: boolean;
}

/**
 * Every strand of the two strand meshes (or those picked), worked out as the shaders
 * work them out. `lean` and `bend` are the head's short hair's lean and bend (the shader's
 * uShellLean and uStrandBend). The Strand handed to `visit` is reused: copy what is kept.
 */
export function eachStrand(scalp: THREE.InstancedBufferGeometry, face: THREE.InstancedBufferGeometry, faceUniforms: Record<string, THREE.IUniform>, lean: number, bend: number, visit: (s: Strand) => void, options: StrandOptions = {}) {
  const N = new THREE.Vector3(), c = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3(), grain = new THREE.Vector3();
  const s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), bow = new THREE.Vector3(), mid = new THREE.Vector3(), comb = new THREE.Vector3();
  const strand: Strand = { part: 0, points: [], normal: N, rnd: [0, 0, 0], length: 0, coil: 0, gathered: false, covered: false, sag: 0 };
  const frame = (nrm: Float32Array, cmb: Float32Array, i: number, ang: number, leanV: number, flat: number, cover: number) => {
    N.fromArray(nrm, i * 3).normalize();
    comb.fromArray(cmb, i * 3);
    c.copy(comb).addScaledVector(N, -comb.dot(N)).addScalar(1e-5).normalize();
    b.crossVectors(N, c);
    grain.copy(c).multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang));
    dir.copy(N).multiplyScalar(mix(1, 0.3, leanV)).addScaledVector(grain, 0.95 * leanV).normalize();
    if (flat > 0) dir.copy(grain).addScaledVector(N, mix(0.04, 0.1, cover)).normalize();
    s1.crossVectors(dir, N).addScalar(1e-5).normalize();
    s2.crossVectors(dir, s1);
  };

  // Short hair on the scalp: straight, as long as the scalp map says.
  const count = scalp.getAttribute('aRnd')?.count ?? 0;
  if (count > 0) {
    const root = scalp.getAttribute('aRoot').array as Float32Array, nrm = scalp.getAttribute('aNrm').array as Float32Array, cmb = scalp.getAttribute('aComb').array as Float32Array;
    const rnd = scalp.getAttribute('aRnd').array as Float32Array, gather = scalp.getAttribute('aGather').array as Float32Array;
    const map = scalp.getAttribute('aMap')?.array as Float32Array | undefined;
    const pick = options.scalp, rs = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      rs[0] = rnd[i * 4];
      rs[1] = rnd[i * 4 + 1];
      rs[2] = rnd[i * 4 + 2];
      if (pick && !pick(i, rs)) continue;
      const x = root[i * 3], y = root[i * 3 + 1], z = root[i * 3 + 2];
      let edge: number, density: number, shell: number;
      if (options.sample || !map) {
        const f = options.sample!(x, y, z);
        edge = f.edge;
        density = f.density;
        shell = f.shell;
      } else {
        edge = map[i * 3];
        shell = map[i * 3 + 1];
        density = map[i * 3 + 2];
      }
      const g = gather[i], gathered = Math.abs(g) > 1e-5 ? 1 : 0, cover = g < -1e-5 ? 1 : 0;
      let len = shell * mix(0.4, 1, smoothstep(0, 1.4, edge)) * mix(0.72, 1, rs[0]);
      if (gathered) len = Math.abs(g) * mix(mix(0.9, 0.6, cover), 1, rs[0]);
      if (rs[1] >= density * smoothstep(-0.2, 0.8, edge) || len < 0.00015) continue;
      const leanV = Math.min(1, Math.max(0, lean + (fract(rs[0] * 13.7) - 0.5) * 0.3));
      frame(nrm, cmb, i, (rs[2] - 0.5) * mix(0.8, 0.3, gathered), leanV, gathered, cover);
      const ph = rs[1] * 41;
      bow.copy(s1).multiplyScalar(Math.sin(ph)).addScaledVector(s2, Math.cos(ph)).multiplyScalar(bend * 0.16 * len * (1 - 0.8 * gathered));
      const pts = strand.points;
      pts.length = 0;
      const steps = options.spine ? (len > 0.012 ? 2 : 1) : 3;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        pts.push(x + dir.x * t * len + bow.x * t * t, y + dir.y * t * len + bow.y * t * t, z + dir.z * t * len + bow.z * t * t);
      }
      strand.part = 0;
      strand.rnd[0] = rs[0];
      strand.rnd[1] = rs[1];
      strand.rnd[2] = rs[2];
      strand.length = len;
      strand.coil = 0;
      strand.gathered = gathered > 0;
      strand.covered = cover > 0;
      visit(strand);
    }
  }

  // The parts with settings of their own: length, lean, curl, sag, clumps and shape per strand.
  const fcount = face.getAttribute('aRnd')?.count ?? 0;
  if (fcount > 0) {
    const root = face.getAttribute('aRoot').array as Float32Array, nrm = face.getAttribute('aNrm').array as Float32Array, cmb = face.getAttribute('aComb').array as Float32Array;
    const rnd = face.getAttribute('aRnd').array as Float32Array, lens = face.getAttribute('aLen').array as Float32Array;
    const lift = face.getAttribute('aLift').array as Float32Array, pull = face.getAttribute('aPull').array as Float32Array;
    const map = face.getAttribute('aMap')?.array as Float32Array | undefined;
    const curls = faceUniforms.uPartCurl.value as THREE.Vector4[], bodies = faceUniforms.uPartBody.value as THREE.Vector4[], flags = faceUniforms.uPartFlags.value as THREE.Vector4[];
    const maxTurns = faceUniforms.uFaceTurns.value as number, faceBend = faceUniforms.uStrandBend.value as number;
    const pick = options.face, rs = [0, 0, 0];
    for (let i = 0; i < fcount; i++) {
      const r0 = rnd[i * 4], r1 = rnd[i * 4 + 1], r2 = rnd[i * 4 + 2];
      rs[0] = r0;
      rs[1] = r1;
      rs[2] = r2;
      if (pick && !pick(i, rs)) continue;
      const x = root[i * 3], y = root[i * 3 + 1], z = root[i * 3 + 2];
      const part = Math.min(STRAND_PARTS.length - 1, Math.max(0, Math.round(rnd[i * 4 + 3]) - 1));
      const pc = curls[part], pb = bodies[part], unmapped = flags[part].x > 0.5;
      let edge = 1.5, density = 1;
      if (!unmapped) {
        if (options.sample || !map) {
          const f = options.sample!(x, y, z);
          edge = f.edge;
          density = f.density;
        } else {
          edge = map[i * 3];
          density = map[i * 3 + 2];
        }
      }
      const open = Math.min(pc.w, 1), pressed = Math.max(pc.w - 1, 0), curl = pc.x, frizz = pc.z;
      const len = lens[i] * (unmapped ? 1 : mix(0.4, 1, smoothstep(0, 1.4, edge))) * (1 + 0.7 * curl * open) * (1 + 0.12 * pressed) * mix(0.72, 1, r0);
      if ((!unmapped && r1 >= density * smoothstep(-0.2, 0.8, edge)) || len < 0.00015) continue;
      const spread = pb.y * (1 - 0.5 * open) * (1 - 0.6 * pressed);
      const leanBase = Math.min(1, Math.max(0, pb.x + 0.22 * open + 0.25 * pressed - lift[i]));
      const unruly = (0.5 + frizz) * (1 - 0.5 * pressed);
      frame(nrm, cmb, i, (r2 - 0.5) * spread, Math.min(1, Math.max(0, leanBase + (fract(r0 * 13.7) - 0.5) * 0.3 * unruly)), 0, 0);
      const ph = r1 * 41;
      bow.copy(s1).multiplyScalar(Math.sin(ph)).addScaledVector(s2, Math.cos(ph)).multiplyScalar(faceBend * 0.16 * len * (1 - 0.7 * open) * (1 - 0.8 * pressed) * (0.5 + frizz));
      const sag = pb.z * (1 - 0.75 * curl * (1 - open)) * 9 * len * len;
      let R = Math.min(pc.y * mix(0.7, 1.3, fract(r1 * 7.7)), len * 0.45) * smoothstep(0, 0.2, curl);
      const turns = Math.min((len * 2.4) / Math.max(6.2832 * R, 1e-6), maxTurns) * mix(0.3, 1, curl) * (r2 > 0.5 ? 1 : -1) * (1 - open);
      R *= (1 + 0.8 * open) * (1 - open ** 3);
      const clump = flags[part].w, lock = 0.004 + 0.25 * len;
      const cx = Math.floor(x / lock), cy = Math.floor(y / lock), cz = Math.floor(z / lock);
      mid.set(
        (cx + 0.5 + 0.5 * (hash3(cx, cy, cz) - 0.5)) * lock - x,
        (cy + 0.5 + 0.5 * (hash3(cx + 17.3, cy + 17.3, cz + 17.3) - 0.5)) * lock - y,
        (cz + 0.5 + 0.5 * (hash3(cx + 41.7, cy + 41.7, cz + 41.7) - 0.5)) * lock - z,
      );
      mid.addScaledVector(N, -mid.dot(N));
      const pullLen = Math.hypot(pull[i * 3], pull[i * 3 + 1], pull[i * 3 + 2]);
      // Enough points to follow a curl; a straight hair needs few. (A card's spine: the line without the coil.)
      const wound = !options.spine && R > 1e-5;
      const curved = Math.abs(sag) > 0.002 || clump > 0 || pullLen > 0.002;
      const steps = options.spine ? (curved ? (len > 0.03 ? 5 : 3) : len > 0.012 ? 2 : 1) : wound ? Math.max(6, Math.ceil(Math.abs(turns) * 8)) : curved ? 6 : 3;
      const pts = strand.points;
      pts.length = 0;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, t2 = t * t, cl = 0.85 * clump * t * Math.sqrt(t);
        const th = turns * 6.2832 * t + ph, coil = wound ? R * smoothstep(0, 0.3, t) * (1 + 0.6 * frizz * Math.sin(t * 11 + ph * 3)) : 0;
        const cs = Math.cos(th) * coil, sn = Math.sin(th) * coil;
        pts.push(
          x + dir.x * t * len + bow.x * t2 + pull[i * 3] * t2 + mid.x * cl + s1.x * cs + s2.x * sn,
          y + dir.y * t * len + bow.y * t2 + pull[i * 3 + 1] * t2 + mid.y * cl + s1.y * cs + s2.y * sn - sag * t2,
          z + dir.z * t * len + bow.z * t2 + pull[i * 3 + 2] * t2 + mid.z * cl + s1.z * cs + s2.z * sn,
        );
      }
      strand.part = part + 1;
      strand.rnd[0] = r0;
      strand.rnd[1] = r1;
      strand.rnd[2] = r2;
      strand.length = len;
      strand.coil = R > 1e-5 ? R : 0;
      strand.gathered = false;
      strand.covered = false;
      // (An eyelash's bend is its curl, not its weight.)
      strand.sag = unmapped ? 0 : Math.max(0, sag);
      visit(strand);
    }
  }
}

/**
 * Every strand of the two strand meshes as a polyline. `sample` reads the hair field at a
 * root (what the shader reads from the scalp map); `lean` and `bend` are the head's short
 * hair's lean and bend (the shader's uShellLean and uStrandBend).
 */
export function strandLines(scalp: THREE.InstancedBufferGeometry, face: THREE.InstancedBufferGeometry, faceUniforms: Record<string, THREE.IUniform>, sample: (x: number, y: number, z: number) => RootSample, lean: number, bend: number): StrandLines[] {
  const out = new Builder();
  eachStrand(scalp, face, faceUniforms, lean, bend, (s) => out.line(s.part === 0 ? 'hair' : STRAND_PARTS[s.part - 1], s.points), { sample });
  return out.done();
}
