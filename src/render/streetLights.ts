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
import { CopyStore } from '../core/scene/copies';

/** an archetype: style (0 curved, 1 angled) * 4 + (arms - 1) * 2 + solar */
export const archOf = (style: LightStyle, heads: number, solar: boolean): number => (style === 'angled' ? 4 : 0) + (heads === 2 ? 2 : 0) + (solar ? 1 : 0);
const specOf = (a: number): LightSpec => ({ style: a & 4 ? 'angled' : 'curved', heads: a & 2 ? 2 : 1, solar: (a & 1) === 1 });

/** the street furniture's variant bits for a lamp (src/gen/roads.ts lampLook writes the first two, a placed one all
 *  three: src/traffic/placedPoles.ts): angled bracket, white LED, a solar panel (a double's; a single's is its type), one
 *  that does not work (its road's share: src/roads/look.ts `lamps`) */
export const LAMP_ANGLED = 2, LAMP_WHITE = 4, LAMP_SOLAR = 8, LAMP_DEAD = 16;
const DARK = [0, 0, 0] as const;

/** the camera moves this far (m) before the lamps are sorted into the levels again */
const REFRESH = 25;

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
  private readonly store = new CopyStore('streetlights', { own: 4, step: REFRESH, breaks: true });
  private readonly near8: number[] = [];
  private readonly far8: number[] = [];

  /** `near`: Quality.streetPoles (m of full detail). The kit's textures are main.ts's to load, once the city is
   *  flyable (1.6 MB and the KTX2 transcoder are not on the way to it); each layer's mean colour until then */
  constructor(scene: THREE.Scene, shared: SharedUniforms, near: number) {
    void kitMeans();
    this.material = streetMaterial(shared);
    const s = this.store, own = { aInst: [0, 4] as [number, number] }, model = (a: number, l: number) => () => kitGeometry(`lamp${a}:${l}`, () => streetLight(specOf(a), l === 0));
    for (let a = 0; a < 8; a++) {
      // (near: a small shadow caster with the props, out of the reflection probes; far: neither: src/render/lighting. The first of each now, for the programs)
      const g = [model(a, 0), model(a, 1)].map((f) => (a === 0 ? f() : f));
      this.near8.push(s.mesh({ geometry: g[0], material: this.material, name: 'props', casts: true, own })); this.far8.push(s.mesh({ geometry: g[1], material: this.material, name: 'detail_streetlights', own }));
      // (a lamp's ball about its pole, 8 m round a point 5 m up)
      s.kind(a, { levels: [[this.near8[a], near], [this.far8[a], Infinity]], lift: 5, ball: 8, high: 10 });
    }
    scene.add(s.group);
  }

  /** a mesh of one lamp's model (the near one), for the game's loose furniture (src/game/draw.ts): its geometry and
   *  material shared; `type` and `variant` as the street furniture has them */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh {
    const arch = archOf(variant & LAMP_ANGLED ? 'angled' : 'curved', type === PROP.streetlightDouble ? 2 : 1, type === PROP.streetlightSolar || (variant & LAMP_SOLAR) !== 0);
    const g = shareGeometry(kitGeometry(`lamp${arch}:0`, () => streetLight(specOf(arch), true)));
    const c = variant & LAMP_DEAD ? DARK : variant & LAMP_WHITE ? LAMP.white : LAMP.orange, inst = new Float32Array(cap * 4);
    for (let k = 0; k < cap; k++) inst.set([c[0], c[1], c[2], 0], k * 4);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  /** the lamps among a chunk's street furniture (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    if (props) for (let i = 0; i < props.length; i += 6) {
      const t = props[i], v = props[i + 5]; if (t > PROP.streetlightSolar) continue;
      const c = v & LAMP_DEAD ? DARK : v & LAMP_WHITE ? LAMP.white : LAMP.orange;
      this.store.put(props[i + 1], props[i + 2], props[i + 3], props[i + 4], 1, 1, 1, archOf(v & LAMP_ANGLED ? 'angled' : 'curved', t === PROP.streetlightDouble ? 2 : 1, t === PROP.streetlightSolar || (v & LAMP_SOLAR) !== 0), c[0], c[1], c[2]);
    }
    this.store.end(chunkKey);
  }

  /** shown or hidden with the street's props (the editor's Layers eye) */
  setShown(on: boolean): void { this.store.setShown(on); }
  /** lamps in the lists now, near and far */
  get shown(): [number, number] { return [this.store.counts(this.near8), this.store.counts(this.far8)]; }
  get drawCalls(): number { return this.store.draws; }
}
