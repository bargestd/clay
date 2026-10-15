// The props kit's modelling: three.js's own primitives (boxes, cylinders, lathes, tubes, extrusions, quads) placed by a
// matrix, each with a surface of the kit (a texture layer, how much of it takes the paint, the paint's colour,
// metalness, glow), merged into one geometry for the one-sided material and one for the two-sided (cloth, thin sheet).
// Texture coordinates are metres over the layer's tile: boxed by the face's facing, or the primitive's own (round
// things run their texture round them); a sign's are its design's half of the layer. Models are made once a session,
// in metres, Y up, the front towards -Z, standing on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** the layers of public/textures/props.json */
export const L = {
  steelPaint: 0, steelRusty: 1, galvanised: 2, sheetPainted: 3, rust: 4, timber: 5, woodPainted: 6, plastic: 7, fabric: 8,
  rubber: 9, concrete: 10, steel: 11, plywood: 12, signs: 13,
} as const;
/** metres a tile, by layer (props_textures.py MATERIALS) */
const TILE = [1.5, 1.5, 1.2, 1.2, 1.5, 2.0, 1.5, 1.0, 0.6, 0.5, 2.0, 1.0, 1.2];

export interface Surf {
  layer: number;
  /** how much of the scan's paint takes the colour (0: the scan as it is) */
  paint?: number;
  /** the paint's colour; on a surface without paint, what its texture is multiplied by (white: as scanned) */
  tint?: THREE.ColorRepresentation;
  metal?: number;
  /** lit from within (a lamp, a sign at night) */
  glow?: number;
  /** two-sided (cloth, a single sheet) */
  double?: boolean;
}

/** a sign design's surface and its part of the layer (props.json `signs`: two designs a layer, the first above) */
export function signSurf(design: number, glow = 0): { s: Surf; v0: number } {
  return { s: { layer: L.signs + (design >> 1), glow, paint: 0 }, v0: (design & 1) * 0.5 };
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
/** a matrix: at (x, y, z), turned (radians: about x, y, z in that order), scaled */
export function at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
}

export class Kit {
  private readonly single: THREE.BufferGeometry[] = [];
  private readonly double: THREE.BufferGeometry[] = [];
  private readonly c = new THREE.Color();
  /** where what is added now goes (within()) */
  private xf: THREE.Matrix4 | null = null;

  /** what `f` adds, placed by `m` (a piece of one model in another: the umbrella over a stall) */
  within(m: THREE.Matrix4, f: () => void): this {
    const was = this.xf;
    this.xf = was ? was.clone().multiply(m) : m;
    try { f(); } finally { this.xf = was; }
    return this;
  }

  /** a three.js geometry placed by `m`, in surface `s`. uv: 'box' (by the face's facing), 'own' (the primitive's
   *  coordinates times su, sv metres), or a sign rectangle [u0, v0, u1, v1] over the primitive's own (0..1) */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, s: Surf, uv: 'box' | 'raw' | { su: number; sv: number } | [number, number, number, number] = 'box'): this {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    g.dispose();
    geo.applyMatrix4(this.xf ? this.xf.clone().multiply(m) : m);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const pos = geo.getAttribute('position'), nrm = geo.getAttribute('normal'), own = geo.getAttribute('uv');
    const n = pos.count, kuv = new Float32Array(n * 2), kit = new Uint8Array(n * 4), col = new Uint8Array(n * 3);
    const tile = s.layer < TILE.length ? TILE[s.layer] : 1;
    this.c.set(s.tint ?? 0xffffff);
    // (the colour as three keeps it, linear, in bytes)
    const cr = Math.round(Math.min(1, this.c.r) * 255), cg = Math.round(Math.min(1, this.c.g) * 255), cb = Math.round(Math.min(1, this.c.b) * 255);
    for (let i = 0; i < n; i++) {
      let u = 0, v = 0;
      if (uv === 'box' || !own) {
        // a triangle's three corners share the facing of its first normal (no seam inside a face)
        const k = i - (i % 3);
        const nx = Math.abs(nrm.getX(k)), ny = Math.abs(nrm.getY(k)), nz = Math.abs(nrm.getZ(k));
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = -y; } else { u = x; v = -y; }
        u /= tile; v /= tile;
      } else if (uv === 'raw') {
        u = own.getX(i); v = own.getY(i);
      } else if (Array.isArray(uv)) {
        u = uv[0] + (uv[2] - uv[0]) * own.getX(i);
        v = uv[1] + (uv[3] - uv[1]) * (1 - own.getY(i));
      } else {
        u = (own.getX(i) * uv.su) / tile;
        v = (own.getY(i) * uv.sv) / tile;
      }
      kuv[i * 2] = u; kuv[i * 2 + 1] = v;
      kit.set([s.layer, Math.round((s.paint ?? 0) * 255), Math.round((s.metal ?? 0) * 255), Math.round((s.glow ?? 0) * 255)], i * 4);
      col.set([cr, cg, cb], i * 3);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', pos);
    out.setAttribute('normal', nrm);
    out.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    out.setAttribute('aKUv', new THREE.BufferAttribute(kuv, 2));
    out.setAttribute('aKit', new THREE.BufferAttribute(kit, 4));
    (s.double ? this.double : this.single).push(out);
    geo.dispose();
    return this;
  }

  /** a box w x h x d, its foot's middle at (x, y, z), turned about y */
  box(x: number, y: number, z: number, w: number, h: number, d: number, s: Surf, ry = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), at(x, y + h / 2, z, 0, ry), s);
  }

  /** a box from its middle, turned any way */
  boxM(m: THREE.Matrix4, w: number, h: number, d: number, s: Surf): this {
    return this.add(new THREE.BoxGeometry(w, h, d), m, s);
  }

  /** an upright cylinder (or cone) of radius r0 at the foot, r1 at the top, its foot's middle at (x, y, z) */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, s: Surf, caps = true): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1, !caps), at(x, y + h / 2, z), s, { su: 2 * Math.PI * Math.max(r0, r1), sv: h });
  }

  /** a cylinder along a matrix's y (a rail, a strut, a pipe) */
  rod(m: THREE.Matrix4, r: number, len: number, seg: number, s: Surf): this {
    return this.add(new THREE.CylinderGeometry(r, r, len, seg, 1, false), m, s, { su: 2 * Math.PI * r, sv: len });
  }

  /** a rod from a to b */
  bar(a: THREE.Vector3Like, b: THREE.Vector3Like, r: number, seg: number, s: Surf): this {
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q, new THREE.Vector3(1, 1, 1));
    return this.rod(m, r, len, seg, s);
  }

  /** a surface of revolution from [radius, height] pairs, bottom up, at (x, y, z) */
  lathe(x: number, y: number, z: number, profile: [number, number][], seg: number, s: Surf): this {
    let len = 0;
    for (let i = 1; i < profile.length; i++) len += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
    const rmax = Math.max(...profile.map((p) => p[0]));
    return this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(1e-4, r), h)), seg), at(x, y, z), s, { su: 2 * Math.PI * rmax, sv: len });
  }

  /** a tube along points */
  tube(pts: THREE.Vector3[], r: number, seg: number, s: Surf, steps = 24): this {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return this.add(new THREE.TubeGeometry(curve, steps, r, seg, false), new THREE.Matrix4(), s, { su: curve.getLength(), sv: 2 * Math.PI * r });
  }

  /** a profile [x, y] (counter-clockwise) extruded `depth` along z, placed by m (its back face at z = 0) */
  extrude(profile: [number, number][], depth: number, m: THREE.Matrix4, s: Surf, bevel = 0): this {
    const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });
    g.deleteAttribute('uv');
    return this.add(g, m, s);
  }

  /** a flat rectangle w x h facing +z (two-sided with a double surface), placed by m; uv: a sign's rectangle */
  quad(w: number, h: number, m: THREE.Matrix4, s: Surf, uv?: [number, number, number, number]): this {
    return this.add(new THREE.PlaneGeometry(w, h), m, s, uv ?? 'box');
  }

  /** the model's geometries: one for the one-sided material, one for the two-sided (null where it has none) */
  done(): { single: THREE.BufferGeometry | null; double: THREE.BufferGeometry | null } {
    const merge = (l: THREE.BufferGeometry[]) => {
      if (!l.length) return null;
      const g = l.length === 1 ? l[0] : mergeGeometries(l, false);
      if (l.length > 1) for (const x of l) x.dispose();
      g?.computeBoundingBox();
      g?.computeBoundingSphere();
      return g;
    };
    return { single: merge(this.single), double: merge(this.double) };
  }
}
