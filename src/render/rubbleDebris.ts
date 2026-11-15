// The pieces a crash breaks off a wall or a median barrier (wasm/accra-phys lib.rs debris, DEBRIS), drawn where their
// loose bodies go (src/game/draw.ts drawLoose): one material a kind (its variant: 0 concrete from a jersey unit, 1
// sandcrete block, 2 a precast panel's piece, 3 a sheet, 4 a railing's bar), each instance sized by its record (half its
// length in the body's size; the other two halves packed in its `more`: thousandths of a metre, then the fraction).
// The broken concrete and block (0 to 2) are knocked-about blocks, not boxes (Kobina, 15 Nov 2026: the open items of the
// fracture, "rubble still boxes"): three chipped shapes made once for the page, 48 faceted triangles each, inside their
// body's box so they lie on the ground as it does; which of the three a body is follows from its size, so it keeps its
// shape as the others come and go. The sheets and bars stay boxes. (A crash's fracture throws its own pieces, its
// small ones too, src/destruct/pieces.ts; these are the physics' impact debris, thrown where the fracture is off: Low
// and Medium, and the sheets and railings everywhere.) Up to RUBBLE_CAP of a kind; they go when their bodies do.
import * as THREE from 'three';
import type { DebrisPlacer } from '../game/draw';

// (broken sandcrete and precast are mid grey inside: the first sandcrete, 168, read as white beside a fracture's pieces)
const COLOUR: [number, number, number][] = [[150, 147, 140], [124, 119, 110], [138, 136, 130], [128, 130, 134], [70, 66, 62]];
const ROUGH = [0.95, 0.97, 0.92, 0.55, 0.6], METAL = [0, 0, 0, 0.45, 0.6];
/** chunks drawn of a kind at once (the physics' own cap on loose bodies is 128, layout.rs BOX_CAP) */
const RUBBLE_CAP = 128;
/** the kinds drawn as chunks, and how many chunk shapes there are */
const CHUNKY = 3, SHAPES = 3;
let box: THREE.BoxGeometry | null = null;
let chunks: THREE.BufferGeometry[] | null = null;

/** a broken lump inside the box from -1 to 1: the box's corners and edges knocked in by a varying amount, its faces
 *  dented a little, each face flat (faceted), and a shade a face so the facets read in flat light */
function chunk(seed: number): THREE.BufferGeometry {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // (the box's 26 points: corners, edge middles, face middles; each moved once and shared by the faces round it)
  const key = (x: number, y: number, z: number) => (x + 1) * 9 + (y + 1) * 3 + (z + 1);
  const at = new Map<number, THREE.Vector3>();
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const on = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (on === 0) continue;
    // (a corner in by a tenth or so, an edge by a few hundredths, a face's middle by a little: none out past the box. The
    // body's box is often a block twice as long as it is high, and a unit lump scaled so: a corner a third in made the
    // long ones points, shards standing on end; this much reads as a block knocked about)
    const k = on === 3 ? 0.84 + 0.1 * rnd() : on === 2 ? 0.92 + 0.06 * rnd() : 0.97 + 0.03 * rnd();
    const j = on === 1 ? 0 : 0.05;
    at.set(key(x, y, z), new THREE.Vector3(x * k + (rnd() - 0.5) * j * (x === 0 ? 1 : 0), y * k + (rnd() - 0.5) * j * (y === 0 ? 1 : 0), z * k + (rnd() - 0.5) * j * (z === 0 ? 1 : 0)));
  }
  const pos: number[] = [], col: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, shade: number) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) col.push(shade, shade, shade);
  };
  // each face of the box as four quads round its middle, each quad two triangles (outward: the face's own axis first)
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    const p = (a: number, b: number) => { const q = [0, 0, 0]; q[ax] = sg; q[u] = a; q[v] = b; return at.get(key(q[0], q[1], q[2]))!; };
    for (const [a0, b0] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const c00 = p(a0, b0), c10 = p(a0 + 1, b0), c11 = p(a0 + 1, b0 + 1), c01 = p(a0, b0 + 1);
      const sh = 0.86 + 0.18 * rnd();
      if (sg > 0) { tri(c00, c10, c11, sh); tri(c00, c11, c01, sh); } else { tri(c00, c11, c10, sh); tri(c00, c01, c11, sh); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const mats: THREE.MeshStandardMaterial[] = [];
/** kind `v`'s material and shapes, made once a page (the warm-up's and the game's are the same) */
function kindOf(v: number): { mat: THREE.MeshStandardMaterial; geoms: THREE.BufferGeometry[] } {
  const chunky = v < CHUNKY, [r, g, b] = COLOUR[v];
  mats[v] ??= new THREE.MeshStandardMaterial({ color: new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(), roughness: ROUGH[v], metalness: METAL[v], vertexColors: chunky });
  const geoms = chunky ? (chunks ??= Array.from({ length: SHAPES }, (_, k) => chunk(0x51ed27 + k * 7919))) : [box ??= new THREE.BoxGeometry(2, 2, 2)];
  return { mat: mats[v], geoms };
}

/** one of no size of each kind, for the programs to be made while the city loads (src/render/warm.ts; their
 *  geometries are the real ones', so `shared`) */
export function rubbleWarm(layer: number): THREE.InstancedMesh[] {
  return COLOUR.map((_, v) => {
    const { mat, geoms } = kindOf(v), w = new THREE.InstancedMesh(geoms[0], mat, 1);
    w.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0));
    w.name = 'debris_rubble';
    w.castShadow = true; w.receiveShadow = true;
    w.layers.set(layer);
    return w;
  });
}

/** up to RUBBLE_CAP pieces of kind `variant` (`cap`: what the caller asked for, the most it gets is RUBBLE_CAP) */
export function rubbleDebris(variant: number, cap: number): THREE.Object3D {
  const v = Math.max(0, Math.min(COLOUR.length - 1, Math.round(variant)));
  const n = Math.max(cap, RUBBLE_CAP);
  const { mat, geoms } = kindOf(v);
  const meshes = geoms.map((geom) => {
    const m = new THREE.InstancedMesh(geom, mat, n);
    m.frustumCulled = false;
    m.count = 0;
    // (a shadow caster in the nearest cascades by its name: src/render/lighting)
    m.name = 'debris_rubble';
    m.castShadow = true; m.receiveShadow = true;
    return m;
  });
  const group = new THREE.Group();
  group.add(...meshes);
  const scale = new THREE.Vector3(), m4 = new THREE.Matrix4(), used = new Int32Array(meshes.length);
  const placer: DebrisPlacer & { cap: number } = {
    cap: n,
    place(_k, at, q, rec, o) {
      const more = rec[o + 11], h0 = rec[o + 8], h1 = Math.floor(more) / 1000, h2 = more - Math.floor(more);
      // (its shape from its size, which it keeps: the same body draws the same chunk every frame)
      const s = meshes.length > 1 ? (Math.imul(Math.round(h0 * 1e4) ^ Math.round(more * 1e3), 0x9e3779b1) >>> 29) % meshes.length : 0;
      const m = meshes[s];
      scale.set(Math.max(0.01, h0), Math.max(0.005, h1), Math.max(0.005, h2));
      m.setMatrixAt(used[s]++, m4.compose(at, q, scale));
    },
    count() {
      for (let s = 0; s < meshes.length; s++) {
        const m = meshes[s], k = used[s];
        m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = k > 0;
        used[s] = 0;
      }
    },
  };
  group.userData = placer;
  return group;
}
