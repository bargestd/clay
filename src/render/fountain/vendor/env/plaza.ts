// The plaza the fountains stand in: pale paving, a ring of red pavers round each fountain, lawns beyond, low hedges,
// benches, lamp posts that light at night, and blocks of buildings round it (one merged geometry a look). Static and
// few draws; it is there to be reflected in the water and seen through it.
import * as THREE from 'three';
import { mergeGeometries } from '../fountain/basin';
import type { FountainSpec } from '../fountain/spec';
import { facadeTexture, lawnTexture, pavingTextures } from './textures';

export class Plaza {
  readonly group = new THREE.Group();
  private readonly lampHeads: THREE.MeshStandardMaterial;

  constructor(fountains: FountainSpec[]) {
    this.group.name = 'plaza';
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      return mesh;
    };
    // ---- the ground: paving within the plaza, lawn beyond
    const pave = pavingTextures();
    pave.map.repeat.set(1, 1);
    const paveMat = new THREE.MeshStandardMaterial({ map: pave.map, roughnessMap: pave.rough, roughness: 0.92 });
    // (every ground surface is cut where another lies: the paving round each pool and ring, the lawn round the plaza,
    // so no two are ever in the same place for the depth buffer to choose between. The holes' edges lie under the
    // basins' stone, which hides any gap)
    const SEG = 96;
    const hole = (cx: number, cz: number, r: number): THREE.Path => {
      const p = new THREE.Path();
      p.absarc(cx, -cz, r, 0, Math.PI * 2, false);
      return p;
    };
    const rectPath = (cx: number, cz: number, hx: number, hz: number, into: THREE.Path = new THREE.Path()): THREE.Path => {
      into.moveTo(cx - hx, -cz - hz); into.lineTo(cx + hx, -cz - hz); into.lineTo(cx + hx, -cz + hz); into.lineTo(cx - hx, -cz + hz); into.lineTo(cx - hx, -cz - hz);
      return into;
    };
    const flat = (shape: THREE.Shape, per: number) => {
      const g = new THREE.ShapeGeometry(shape, SEG / 4);
      g.rotateX(-Math.PI / 2);
      uvMetres(g, per);
      return g;
    };
    /** where a basin's stone stands: the ground stops halfway under it */
    const footprint = (f: FountainSpec): THREE.Path => f.basin.shape === 'round'
      ? hole(f.at[0], f.at[1], f.basin.radius! + f.basin.rimWidth * 0.5)
      : rectPath(f.at[0], f.at[1], f.basin.halfX! + f.basin.rimWidth * 0.5, f.basin.halfZ! + f.basin.rimWidth * 0.5);
    const PX = 10, PZ = -8, PW = 55, PD = 45;
    const plazaShape = new THREE.Shape();
    rectPath(PX, PZ, PW, PD, plazaShape);
    for (const f of fountains) plazaShape.holes.push(f.ring && f.basin.shape === 'round' ? hole(f.at[0], f.at[1], f.ring.radius) : footprint(f));
    add(flat(plazaShape, 2), paveMat, false);
    const lawn = lawnTexture();
    const lawnMat = new THREE.MeshStandardMaterial({ map: lawn, roughness: 1 });
    const lawnShape = new THREE.Shape();
    rectPath(0, 0, 600, 600, lawnShape);
    lawnShape.holes.push(rectPath(PX, PZ, PW, PD));
    add(flat(lawnShape, 6), lawnMat, false);
    // ---- a ring of red pavers round each round fountain, from under its stone out to the paving's hole
    const red = pavingTextures('#a65a44', '#6e3d30');
    const redMat = new THREE.MeshStandardMaterial({ map: red.map, roughnessMap: red.rough, roughness: 0.9 });
    for (const f of fountains) {
      if (!f.ring || f.basin.shape !== 'round') continue;
      const ring = new THREE.Shape();
      ring.absarc(f.at[0], -f.at[1], f.ring.radius, 0, Math.PI * 2, false);
      ring.holes.push(footprint(f));
      add(flat(ring, 2), redMat, false);
    }
    // ---- hedges along the plaza's edges, benches round the fountains
    const hedgeMat = new THREE.MeshStandardMaterial({ map: lawn, color: 0x6f8f55, roughness: 1 });
    const hedges: THREE.BufferGeometry[] = [];
    for (const [x, z, w, d] of [[10, 37, 100, 1.2], [10, -53, 100, 1.2], [-45, -8, 1.2, 80], [65, -8, 1.2, 80]] as const) {
      const b = new THREE.BoxGeometry(w, 1.1, d); b.translate(x, 0.55, z); hedges.push(b);
    }
    add(mergeGeometries(hedges), hedgeMat);
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 0.8 });
    const benches: THREE.BufferGeometry[] = [];
    for (const f of fountains) {
      const r = (f.ring?.radius ?? (f.basin.radius ?? 4) + 2) + 1.6;
      if (f.basin.shape !== 'round') continue;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        const b = new THREE.BoxGeometry(2.2, 0.45, 0.6);
        b.translate(0, 0.225, 0);
        b.rotateY(-a + Math.PI / 2);
        b.translate(f.at[0] + Math.cos(a) * r, 0, f.at[1] + Math.sin(a) * r);
        benches.push(b);
      }
    }
    if (benches.length) add(mergeGeometries(benches), benchMat);
    // ---- lamp posts (their heads glow at night)
    const posts: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, x = 10 + Math.cos(a) * 44, z = -8 + Math.sin(a) * 36;
      const p = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8); p.translate(x, 2.1, z); posts.push(p);
      const h = new THREE.SphereGeometry(0.22, 12, 8); h.translate(x, 4.35, z); heads.push(h);
    }
    add(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.5, metalness: 0.6 }));
    this.lampHeads = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.3 });
    add(mergeGeometries(heads), this.lampHeads, false);
    // ---- the blocks round the plaza: three looks, each one merged geometry with its facade in metres
    const looks = [facadeTexture('#d8cfbf'), facadeTexture('#c9b79c', '#26343c'), facadeTexture('#e6e1d6', '#34424a')];
    const blocks: THREE.BufferGeometry[][] = [[], [], []];
    const rnd = mulberry(7);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rnd() * 0.1, r = 95 + rnd() * 60;
      const w = 16 + rnd() * 22, d = 14 + rnd() * 16, h = 9 + Math.floor(rnd() * 6) * 3.4;
      const b = new THREE.BoxGeometry(w, h, d);
      boxUv(b, w, h, d);
      b.rotateY(rnd() * Math.PI);
      b.translate(10 + Math.cos(a) * r, h / 2, -8 + Math.sin(a) * r);
      blocks[i % 3].push(b);
    }
    looks.forEach((t, i) => add(mergeGeometries(blocks[i]), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })));
    for (const c of this.group.children) c.updateMatrix();
  }

  /** the lamps come on at dusk */
  setNight(n: number): void { this.lampHeads.emissiveIntensity = n * 6; }
}

function uvMetres(g: THREE.BufferGeometry, per: number): void {
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / per, -p.getZ(i) / per);
}

/** a box's faces with uv in units of the facade's tile (12 m across, 13.6 m high) */
function boxUv(b: THREE.BoxGeometry, w: number, h: number, d: number): void {
  const uv = b.getAttribute('uv');
  // BoxGeometry's faces: +x, -x, +y, -y, +z, -z, four vertices each
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    const top = f === 2 || f === 3;
    uv.setXY(i, top ? 0.02 : uv.getX(i) * size[f][0] / 12, top ? 0.02 : uv.getY(i) * size[f][1] / 13.6);
  }
}

function mulberry(seed: number): () => number {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
