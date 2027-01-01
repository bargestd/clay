// The Cars pack (src/data/packs.ts): the city's street life (src/npc/life.ts, its simulation in wasm/accra-sim) as it is, with a project's own
// cars and roads and none of the city's: no people, animals or goods. The models are the engine's own (public/cars/own, made by
// tools/cars/ownpack.py), and the lane graph it starts from is an empty one. Nothing is fetched and nothing runs until a car is placed or a road
// is drawn, and nothing again once there is none. The roads' surface, kerbs and lines: src/roads/own, fetched with the first of them.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { CARS, carKind, carsSeen, roadsOpen, trafficOf, type PlacedCar, type TrafficLook } from '../../data/cars';
import type { WorldRead } from '../../data/worldEdits';
import type { TerrainData } from '../../gen/terrainSampler';
import { N_ROLE } from '../../npc/layout';
import { StreetLife } from '../../npc/life';
import type { Post } from '../../render/lighting/post';
import type { SharedUniforms } from '../../render/materials';
import type { OwnRoads } from '../../roads/own';
import { simPaths } from '../../traffic/simPaths';

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; shared: SharedUniforms; q: Quality; terrain: TerrainData; level: number; data(): WorldRead;
  /** the picture's own passes, where a pack makes it in passes */ post: Post | null; /** the way to the sun */ sun(): THREE.Vector3; night(): boolean;
  /** the sky pack's lighting is on */ lit: boolean }

/** what of the street this project has none of: its people, what they sell and carry, animals, the railway, the far traffic of a whole city, and the
 *  cars made outside the engine */
const NONE = { people: 0, birds: 0, trade: 0, hawkers: 0, tradePeople: 0, hairCards: 0, beachRides: 0, railCrossings: 0, flowRadius: 0, lifeCars: 0, lifeCarOuter: 0, lifePolice: false, lifeMotos: false, lifeDriver: 0 } as const;

const REC = 7;
/** the placed ones as the simulation reads them (wasm/accra-sim own.rs) */
function records(list: readonly PlacedCar[]): Float32Array {
  const out = new Float32Array(list.length * REC), c = new THREE.Color();
  list.forEach((p, i) => out.set([p.x, p.y, 0, ((p.rot ?? 0) * Math.PI) / 180, carKind(p.kind).model, c.set(p.colour ?? '#e8e8e4').getHex(), p.lamps ? 1 : 0], i * REC));
  return out;
}
function shares(t: TrafficLook): { perKm: number; mix: Float32Array } {
  const mix = new Float32Array(N_ROLE);
  for (const k of CARS) if (k.share) mix[k.model] = Math.max(0, Number(t[k.id]) || 0);
  return { perKm: Math.max(0, Number(t.perKm) || 0), mix };
}

export function carsPack({ renderer, scene, camera, shared, q, terrain, level, data, post, sun, night, lit }: In) {
  const life = new StreetLife({ scene, renderer, camera, q: { ...q, ...NONE }, shared, dataRoot: new URL(`${import.meta.env.BASE_URL}cars/own/`, location.href).href, terrain, layer: lit ? 2 : 0, sun,
    sceneTarget: () => post?.composer.inputBuffer ?? null });
  let begun: Promise<void> | null = null, clock = 0;
  const was = new THREE.Vector3().copy(camera.position), vel = new THREE.Vector3();
  const any = (): boolean => carsSeen(data()).length > 0 || roadsOpen(data()).length > 0;
  const roads = (): void => simPaths.set({ added: roadsOpen(data()) });
  /** on once there is anything, off when there is nothing */
  const look = (): void => {
    const on = q.traffic > 0 && any();
    if (begun) { life.setEnabled(on); return; }
    if (!on) return;
    life.setOwn({ cars: records(carsSeen(data())), ...shares(trafficOf(data())) });
    roads();
    begun = life.start().then(() => { if (life.note) console.error(life.note); }, (e: unknown) => console.error('cars', e));
  };
  let surface: OwnRoads | null = null, laying: Promise<void> | null = null;
  /** the roads as they are seen (Quality.drawnRoads 0: not at all) */
  const lay = (): void => {
    if (surface) { surface.set(roadsOpen(data())); return; }
    if (laying || q.drawnRoads === 0 || !roadsOpen(data()).length) return;
    laying = import('../../roads/own').then((m) => { surface = m.ownRoads({ renderer, scene, camera, shared, q, level }); surface.set(roadsOpen(data())); }).catch((e: unknown) => console.error('roads', e));
  };
  look(); lay();
  return {
    life,
    /** the roads' surface, once there is a road */
    get surface(): OwnRoads | null { return surface; },
    get loaded(): Promise<void> { return Promise.all([begun, laying?.then(() => surface?.settled())]).then(() => undefined); },
    /** the placed ones changed; `list`: as one is held while it is dragged, not written yet */
    cars(list?: readonly PlacedCar[]): void { if (begun) life.setOwn({ cars: records(list ?? carsSeen(data())) }); look(); },
    /** the roads changed */
    roads(): void { if (begun) roads(); look(); lay(); },
    /** how the roads fill changed: they are filled again */
    traffic(t: TrafficLook = trafficOf(data())): void { if (begun) life.setOwn(shares(t)); },
    frame(dt: number): void {
      clock += dt;
      surface?.frame(clock);
      if (!begun) return;
      if (dt > 0) vel.copy(camera.position).sub(was).divideScalar(dt);
      was.copy(camera.position);
      life.update(dt, clock, camera.position.y - level, vel, night());
    },
  };
}
export type CarsPack = ReturnType<typeof carsPack>;
