// Hand-built landmark models (blender/landmarks/*.py -> public/data/v1/landmarks/*.glb; registry src/hero/landmarks.gen.ts),
// placed at their anchors on High and Ultra and drawn with the authored-building materials: each glTF material's name
// carries its look (blender/lib/accra.py), which becomes the per-vertex attributes of src/render/heroMaterial.ts.
// On Low and Medium only the models with a low-poly version load (`low` in the registry: places the building data
// misses altogether), from that file.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DATA_ROOT } from '../data/manifest';
import type { TerrainSampler } from '../gen/terrainSampler';
import { LANDMARKS, type LandmarkEntry } from '../hero/landmarks.gen';
import { memory } from '../stream/memory';
import type { HeroMaterials } from './heroMaterial';

const FIN: Record<string, number> = { render: 0, concrete: 1, acp: 2, stone: 3, tile: 4, brick: 5, metal: 6, precast: 7, louvre: 8, glassy: 9, ribbed: 10 };
const ROUGH: Record<string, [number, number]> = {
  render: [0.88, 0], concrete: [0.92, 0], acp: [0.32, 0.55], stone: [0.55, 0], tile: [0.45, 0], brick: [0.85, 0], metal: [0.38, 0.85],
  precast: [0.8, 0], louvre: [0.5, 0.6], ribbed: [0.45, 0.7],
};

interface Look { glass: boolean; rgb: [number, number, number]; a: number; e: [number, number, number, number] }

/** op_<finish>_<rrggbb>[_r..][_m..][_w..] or gl_<rrggbb>_<refl>[_rooms] (blender/lib/accra.py). */
function parseLook(name: string): Look {
  const p = name.split('_');
  const hex = (h: string): [number, number, number] => { const v = parseInt(h, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  if (p[0] === 'gl') {
    const rooms = p.includes('rooms');
    return { glass: true, rgb: hex(p[1] ?? '445566'), a: Math.round((Number(p[2] ?? 45) / 100) * 255),
      e: [30, 70, 0, (rooms ? 1 : 0) | (2 << 1)] };
  }
  const finish = p[1] in FIN ? p[1] : 'render';
  let [r, m] = ROUGH[finish];
  let w = 0.3;
  for (const t of p.slice(3)) {
    const v = Number(t.slice(1)) / 100;
    if (t[0] === 'r') r = v; else if (t[0] === 'm') m = v; else if (t[0] === 'w') w = v;
  }
  return { glass: false, rgb: hex(p[2] ?? 'cccccc'), a: FIN[finish], e: [Math.round(r * 255), Math.round(m * 255), 255, Math.round(w * 255)] };
}

/** One glTF primitive -> non-indexed world-space geometry with the hero attributes. */
function convert(src: THREE.BufferGeometry, look: Look, ox: number, oy: number, oz: number, drape: TerrainSampler | null): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  const n = pos.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2);
  const C = new Uint8Array(n * 4), E = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i) + ox, z = pos.getZ(i) + oz;
    // draped parts (pools, paving, kerbs) follow the terrain instead of the anchor's ground level
    const y = pos.getY(i) + (drape ? drape.heightAt(x, -z) : oy);
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
    // facade uv: metres along the wall and above the anchor's ground; horizontals use world metres in the shader
    const hl = Math.hypot(nx, nz) || 1;
    UV[i * 2] = Math.abs(ny) < 0.7 ? x * (-nz / hl) + z * (nx / hl) : x;
    UV[i * 2 + 1] = Math.abs(ny) < 0.7 ? y - oy : -z;
    C[i * 4] = look.rgb[0]; C[i * 4 + 1] = look.rgb[1]; C[i * 4 + 2] = look.rgb[2]; C[i * 4 + 3] = look.a;
    E[i * 4] = look.e[0]; E[i * 4 + 1] = look.e[1]; E[i * 4 + 2] = look.e[2]; E[i * 4 + 3] = look.e[3];
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  out.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true));
  out.setAttribute(look.glass ? 'aRoom' : 'aPbr', new THREE.BufferAttribute(E, 4, true));
  if (look.glass) out.setAttribute('aFrame', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
  g.dispose();
  return out;
}

interface Slot { entry: LandmarkEntry; state: 'idle' | 'loading' | 'ready'; objects: THREE.Object3D[] }

/** Bytes a geometry holds on the GPU (its vertex attributes and index), for the memory estimate. */
function geometryBytes(g: THREE.BufferGeometry): number {
  let n = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) n += (a as THREE.BufferAttribute).array.byteLength;
  return n;
}

export class Landmarks {
  private readonly slots: Slot[];
  private readonly loader = new GLTFLoader();
  triangles = 0;

  /** `lowOnly` (Low and Medium): only the models that have a low-poly file, drawn from it. */
  constructor(private readonly scene: THREE.Scene, private readonly terrain: TerrainSampler, private readonly mats: HeroMaterials,
    private readonly radius: () => number, private readonly lowOnly = false) {
    this.slots = LANDMARKS.filter((l) => !lowOnly || l.low).map((entry) => ({ entry, state: 'idle', objects: [] }));
  }

  /** Load models within the building radius, drop them beyond 1.2x (call at ~4 Hz). */
  update(camera: THREE.Camera): void {
    const R = this.radius();
    for (const s of this.slots) {
      const [x0, y0, x1, y1] = s.entry.bounds;
      const dx = Math.max(x0 - camera.position.x, 0, camera.position.x - x1), dy = Math.max(y0 + camera.position.z, 0, -camera.position.z - y1);
      const d = Math.hypot(dx, dy);
      if (d < R && s.state === 'idle') this.load(s);
      else if (d > R * 1.2 && s.state === 'ready') this.unload(s);
    }
  }

  private load(s: Slot): void {
    s.state = 'loading';
    const [ax, ay] = s.entry.anchor;
    const [gx, gy] = s.entry.ground ?? [0, 0];
    const g0 = this.terrain.heightAt(ax + gx, ay + gy);
    this.loader.loadAsync(DATA_ROOT + (this.lowOnly ? s.entry.low! : s.entry.file)).then((gltf) => {
      if (s.state !== 'loading') return;
      const opaque: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
      gltf.scene.updateMatrixWorld(true);
      // objects named drape_* in Blender (glTF node names; three appends _1, _2 to split primitives) hug the terrain;
      // objects named ground-<group>-* stay rigid but stand on the lowest ground under their group (a landmark spread
      // over a sloping site: the stands round a square), instead of the anchor's ground level
      const parts: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; drape: boolean; group: string | null }[] = [];
      // parts repeated many times (EXT_mesh_gpu_instancing: a market's screen blocks) stay instanced
      const instanced: THREE.InstancedMesh[] = [];
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        if ((o as THREE.InstancedMesh).isInstancedMesh) { instanced.push(o as THREE.InstancedMesh); return; }
        let drape = false, group: string | null = null;
        for (let q: THREE.Object3D | null = mesh; q; q = q.parent) {
          if (q.name.startsWith('drape')) drape = true;
          const m = /^ground-([A-Za-z0-9]+)/.exec(q.name);
          if (m && !group) group = m[1];
        }
        parts.push({ mesh, geo: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), drape, group });
      });
      const boxes = new Map<string, THREE.Box3>();
      for (const p of parts) {
        if (!p.group) continue;
        p.geo.computeBoundingBox();
        const b = boxes.get(p.group) ?? new THREE.Box3();
        boxes.set(p.group, b.union(p.geo.boundingBox!));
      }
      const bases = new Map<string, number>();
      for (const [k, b] of boxes) {
        // three.js x east, z = -north, relative to the anchor. A group named mid* (a building on a steep slope, its walls
        // run deep) stands on the mean ground under it instead of the lowest, so its uphill side is not buried
        let lo = Infinity, sum = 0;
        for (const [fx, fz] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
          const x = ax + b.min.x + (b.max.x - b.min.x) * fx, z = b.min.z + (b.max.z - b.min.z) * fz;
          const h = this.terrain.heightAt(x, ay - z);
          lo = Math.min(lo, h);
          sum += h;
        }
        bases.set(k, k.startsWith('mid') ? sum / 5 : lo);
      }
      for (const { mesh, geo, drape, group } of parts) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.getAttribute('position').count, materialIndex: 0 }];
        const base = group ? bases.get(group)! : g0;
        for (const gr of groups) {
          const look = parseLook(mats[gr.materialIndex ?? 0]?.name ?? '');
          const part = groups.length > 1 ? subGeometry(geo, gr.start, gr.count) : geo;
          (look.glass ? glass : opaque).push(convert(part, look, ax, base, -ay, drape ? this.terrain : null));
        }
        geo.dispose();
      }
      for (const [list, mat, tag] of [[opaque, this.mats.landmark, 'landmark_'], [glass, this.mats.landmarkGlass, 'landmarkglass_']] as const) {
        if (!list.length) continue;
        const merged = mergeGeometries(list, false);
        list.forEach((g) => g.dispose());
        if (!merged) continue;
        merged.computeBoundingSphere();
        const m = new THREE.Mesh(merged, mat);
        m.name = tag + s.entry.id;
        m.matrixAutoUpdate = false;
        this.scene.add(m);
        s.objects.push(m);
        m.userData.tris = merged.getAttribute('position').count / 3;
        m.userData.bytes = geometryBytes(merged);
        this.triangles += m.userData.tris as number;
        memory.add('landmarks', m.userData.bytes as number);
      }
      // instanced parts: the shape converted once, each instance placed through the model's frame at the anchor's
      // ground level (heroMaterial.ts reads the instance matrix for the haze, the normal and the facade uv). Under an
      // Empty named perch_* (a campus spread over sloping ground) each instance stands on the base of the ground group
      // whose box holds it (a building's windows), or else on the terrain under it (its trees); under perchT_* always on
      // the terrain (tiles on a draped wall beside a building).
      const im = new THREE.Matrix4(), lift = new THREE.Matrix4(), at = new THREE.Vector3();
      const groupAt = (x: number, z: number): number | null => {
        let best: string | null = null, bd = Infinity;
        for (const [k, b] of boxes) {
          if (x < b.min.x - 0.5 || x > b.max.x + 0.5 || z < b.min.z - 0.5 || z > b.max.z + 0.5) continue;
          const d = Math.hypot(x - (b.min.x + b.max.x) / 2, z - (b.min.z + b.max.z) / 2);
          if (d < bd) { bd = d; best = k; }
        }
        return best === null ? null : bases.get(best)!;
      };
      for (const src of instanced) {
        const mats = Array.isArray(src.material) ? src.material : [src.material];
        const look = parseLook(mats[0]?.name ?? '');
        const geo = convert(src.geometry, look, 0, 0, 0, null);
        geo.computeBoundingSphere();
        let perch = false, onTerrain = false;
        for (let q: THREE.Object3D | null = src; q; q = q.parent) {
          if (q.name.startsWith('perch')) perch = true;
          if (q.name.startsWith('perchT')) onTerrain = true;
        }
        const m = new THREE.InstancedMesh(geo, look.glass ? this.mats.landmarkGlass : this.mats.landmark, src.count);
        for (let i = 0; i < src.count; i++) {
          src.getMatrixAt(i, im);
          im.premultiply(src.matrixWorld);
          if (perch) {
            at.setFromMatrixPosition(im);
            const base = (onTerrain ? null : groupAt(at.x, at.z)) ?? this.terrain.heightAt(ax + at.x, ay - at.z);
            im.premultiply(lift.makeTranslation(0, base - g0, 0));
          }
          m.setMatrixAt(i, im);
        }
        m.position.set(ax, g0, -ay);
        m.updateMatrix();
        m.matrixAutoUpdate = false;
        m.computeBoundingSphere();
        m.name = (look.glass ? 'landmarkglass_' : 'landmark_') + s.entry.id + '_inst';
        m.userData.tris = (geo.getAttribute('position').count / 3) * src.count;
        m.userData.bytes = geometryBytes(geo) + m.instanceMatrix.array.byteLength;
        this.scene.add(m);
        s.objects.push(m);
        this.triangles += m.userData.tris as number;
        memory.add('landmarks', m.userData.bytes as number);
        src.geometry.dispose();
      }
      s.state = 'ready';
    }).catch((e: unknown) => { console.error(`landmark ${s.entry.id}:`, e); s.state = 'idle'; });
  }

  private unload(s: Slot): void {
    for (const o of s.objects) {
      this.scene.remove(o);
      const m = o as THREE.Mesh;
      this.triangles -= m.userData.tris as number;
      memory.remove('landmarks', m.userData.bytes as number);
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    }
    s.objects = [];
    s.state = 'idle';
  }
}

function subGeometry(g: THREE.BufferGeometry, start: number, count: number): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a);
  if (g.index) out.setIndex(new THREE.BufferAttribute((g.index.array as Uint32Array).slice(start, start + count), 1));
  else out.setDrawRange(start, count);
  return out;
}
