// The street lights on High and Ultra (Quality.streetPoles; Kobina, 21 Oct 2026): the city's (the road chunks' street
// furniture, types single, double and solar, src/render/props.ts hands them over) and the ones placed in the editor
// (world.json `poles`, a chunk of their own: src/traffic/placedPoles.ts), drawn as the kit's models (src/render/kit/poles.ts): two styles of bracket, one or two arms,
// with or without a solar panel, sodium orange or LED white at night. Low and Medium keep the props' own lamps.
//
// Cost (perf-gate): one instanced draw per archetype and level in use (8 archetypes, 2 levels: a street has one or two),
// in one program (streetMaterial.ts, the kit's with the lenses). The lamps of the loaded detail chunks (the props'
// range, Quality.lod0Radius) are sorted into the levels when the chunks change and when the camera has moved REFRESH m:
// a pass over those lamps (hundreds) writing their matrices, nothing a frame otherwise. Near: the full model
// (550 to 1,300 triangles) within Quality.streetPoles m, casting shadows in the first two cascades with the props; far:
// its outline (120 to 300) to the range, no shadow. Buffers grow by half when full and are kept.
import * as THREE from 'three';
import type { Kit } from './kit/build';
import { kitMeans } from './kit/material';
import { streetLight, type LightSpec, type LightStyle } from './kit/poles';
import { LAMP, streetMaterial } from './kit/streetMaterial';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { PROP } from './props';
import { warmPrograms } from './warm';
import { broken } from '../game/broken';
import { viewCull } from './viewCull';

/** an archetype: style (0 curved, 1 angled) * 4 + (arms - 1) * 2 + solar */
export const archOf = (style: LightStyle, heads: number, solar: boolean): number => (style === 'angled' ? 4 : 0) + (heads === 2 ? 2 : 0) + (solar ? 1 : 0);
const specOf = (a: number): LightSpec => ({ style: a & 4 ? 'angled' : 'curved', heads: a & 2 ? 2 : 1, solar: (a & 1) === 1 });

/** the street furniture's variant bits for a lamp (src/gen/roads.ts lampLook writes the first two, a placed one all
 *  three: src/traffic/placedPoles.ts): angled bracket, white LED, a solar panel (a double's; a single's is its type) */
export const LAMP_ANGLED = 2, LAMP_WHITE = 4, LAMP_SOLAR = 8;

/** floats a lamp record: x, y, z, heading, archetype, white */
const REC = 6;
/** the camera moves this far (m) before the lamps are sorted into the levels again */
const REFRESH = 25;
/** lamps of an archetype at a level the buffers hold from the start (the busiest pose seen: 21 near, 166 far in all) */
const NEAR_CAP = 48, FAR_CAP = 192;

/** a geometry over the same vertex buffers (so a mesh can carry an instance attribute of its own) */
export function shareGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [k, v] of Object.entries(geom.attributes)) g.setAttribute(k, v);
  g.boundingSphere = geom.boundingSphere;
  g.boundingBox = geom.boundingBox;
  return g;
}

const geoms = new Map<string, THREE.BufferGeometry>();
/** a kit model's geometry, made once a session */
export function kitGeometry(key: string, make: () => Kit): THREE.BufferGeometry {
  let g = geoms.get(key);
  if (!g) {
    const d = make().done();
    g = d.single ?? new THREE.BufferGeometry();
    geoms.set(key, g);
    memory.add('poles', (g.getAttribute('position')?.count ?? 0) * 36);
  }
  return g;
}

export class StreetLights {
  readonly material: THREE.MeshStandardMaterial;
  /** lamps in the instance buffers now, by level */
  shown = [0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  /** [level][archetype] */
  private readonly meshes: (THREE.InstancedMesh | null)[][] = [[], []];
  private readonly fill = [new Uint32Array(8), new Uint32Array(8)];
  private dirty = false;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the levels were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private visible = true;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1); private readonly up = new THREE.Vector3(0, 1, 0);

  /** `near`: Quality.streetPoles (m of full detail). The kit's textures are main.ts's to load, once the city is
   *  flyable (1.6 MB and the KTX2 transcoder are not on the way to it); each layer's mean colour until then */
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private readonly near: number) {
    void kitMeans();
    this.material = streetMaterial(shared);
    // every archetype's geometry and buffers now, while the city loads (16 ms on the development machine for all of
    // them), not when a street first shows one in flight; they grow by half only past these
    for (let a = 0; a < 8; a++) { this.mesh(0, a, NEAR_CAP); this.mesh(1, a, FAR_CAP); }
    // and drawn while it loads, one of no size each, so the program (and its shadow's) is used and every vertex buffer
    // is on the GPU before flight (src/render/warm.ts), not with the first lamp of a kind
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, this.meshes.flat().map((m) => {
      const w = new THREE.InstancedMesh(shareGeometry(m!.geometry), this.material, 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, none);
      w.name = m!.name;
      return w;
    }), true);                                                 // (shared: their vertex buffers are the lamps')
    // (what the game knocks loose is left out where it stood: src/game/broken.ts)
    broken.onChange(() => { this.dirty = true; });
  }

  /** a mesh of one lamp's model (the near one), for the game's loose furniture (src/game/draw.ts): its geometry and
   *  material shared; `type` and `variant` as the street furniture has them */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh {
    const arch = archOf(variant & LAMP_ANGLED ? 'angled' : 'curved', type === PROP.streetlightDouble ? 2 : 1, type === PROP.streetlightSolar || (variant & LAMP_SOLAR) !== 0);
    const g = shareGeometry(kitGeometry(`lamp${arch}:0`, () => streetLight(specOf(arch), true)));
    const c = variant & LAMP_WHITE ? LAMP.white : LAMP.orange, inst = new Float32Array(cap * 4);
    for (let k = 0; k < cap; k++) inst.set([c[0], c[1], c[2], 0], k * 4);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }
  private warmed: (() => boolean) | null;

  /** the lamps among a chunk's street furniture (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] <= PROP.streetlightSolar) n++;
    if (!n) {
      if (this.chunks.delete(chunkKey)) this.dirty = true;
      return;
    }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      const t = props![i];
      if (t > PROP.streetlightSolar) continue;
      const v = props![i + 5];
      out.set([props![i + 1], props![i + 2], props![i + 3], props![i + 4],
        archOf(v & LAMP_ANGLED ? 'angled' : 'curved', t === PROP.streetlightDouble ? 2 : 1, t === PROP.streetlightSolar || (v & LAMP_SOLAR) !== 0), v & LAMP_WHITE ? 1 : 0], k * REC);
      k++;
    }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  /** shown or hidden with the street's props (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const l of this.meshes) for (const m of l) if (m) m.visible = on && m.count > 0;
  }

  private mesh(level: number, arch: number, need: number): THREE.InstancedMesh {
    let m = this.meshes[level][arch];
    if (m && m.instanceMatrix.count >= need) return m;
    const cap = m ? Math.ceil(need * 1.5) : need;
    const geom = kitGeometry(`lamp${arch}:${level}`, () => streetLight(specOf(arch), level === 0));
    if (m) { this.scene.remove(m); m.dispose(); memory.remove('poles', m.instanceMatrix.count * 80); }
    const g = shareGeometry(geom);
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    inst.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    m = new THREE.InstancedMesh(g, this.material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;        // instances span the detail disc
    m.matrixAutoUpdate = false;
    // near: a small shadow caster with the props, out of the reflection probes; far: neither (src/render/lighting)
    m.name = level === 0 ? 'props' : 'detail_streetlights';
    m.visible = false;
    memory.add('poles', cap * 80);
    this.meshes[level][arch] = m;
    this.scene.add(m);
    return m;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.near * this.near;
    // (the view's choice, Quality.viewCull: a lamp's sphere about its pole, 8 m round a point 5 m up; the near level
    // casts, so its shadow's reach counts too)
    const kept = (a: Float32Array, i: number, l: number) => viewCull.keeps(a[i], a[i + 2] + 5, -a[i + 1], 8, l === 0 ? 10 : 0);
    // count, so each buffer is big enough before any is written
    const f0 = this.fill[0].fill(0), f1 = this.fill[1].fill(0);
    const count = (a: Float32Array) => {
      for (let i = 0; i < a.length; i += REC) {
        if (broken.near(a[i], a[i + 1])) continue;
        const dx = a[i] - x, dy = a[i + 1] - y, l = dx * dx + dy * dy < near2 ? 0 : 1;
        if (!kept(a, i, l)) continue;
        (l === 0 ? f0 : f1)[a[i + 4]]++;
      }
    };
    for (const a of this.chunks.values()) count(a);
    for (let l = 0; l < 2; l++) for (let a = 0; a < 8; a++) if (this.fill[l][a]) this.mesh(l, a, this.fill[l][a]);
    f0.fill(0); f1.fill(0);
    const write = (a: Float32Array) => {
      for (let i = 0; i < a.length; i += REC) {
        if (broken.near(a[i], a[i + 1])) continue;
        const dx = a[i] - x, dy = a[i + 1] - y, l = dx * dx + dy * dy < near2 ? 0 : 1, arch = a[i + 4];
        if (!kept(a, i, l)) continue;
        const m = this.meshes[l][arch]!, n = this.fill[l][arch]++;
        this.q.setFromAxisAngle(this.up, -a[i + 3]);
        this.p.set(a[i], a[i + 2], -a[i + 1]);
        this.m4.compose(this.p, this.q, this.one).toArray(m.instanceMatrix.array, n * 16);
        const c = a[i + 5] ? LAMP.white : LAMP.orange, inst = m.geometry.getAttribute('aInst').array as Float32Array;
        inst[n * 4] = c[0]; inst[n * 4 + 1] = c[1]; inst[n * 4 + 2] = c[2];
      }
    };
    for (const a of this.chunks.values()) write(a);
    this.shown[0] = this.shown[1] = 0;
    for (let l = 0; l < 2; l++) {
      for (let a = 0; a < 8; a++) {
        const m = this.meshes[l][a];
        if (!m) continue;
        m.count = this.fill[l][a];
        m.visible = this.visible && m.count > 0;
        if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aInst').needsUpdate = true; }
        this.shown[l] += m.count;
      }
    }
  }

  get drawCalls(): number { let n = 0; for (const l of this.meshes) for (const m of l) if (m?.visible) n++; return n; }
}
