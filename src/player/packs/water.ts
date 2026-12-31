// The Water pack (src/data/packs.ts) over a project's world, in the editor and in the game exported from it: rivers and water features, the engine's own
// simulated ones on High and Ultra (Quality.fountains: src/render/fountain) and plain still water in their place on Low and Medium; lakes let into the floor
// (src/render/water/lakes.ts) and a sea round it (openSea.ts) on all four. What the world has none of is not fetched, made or drawn.
//
// Cost: by what is in view: a lake is three draws, the sea one, on High and Ultra the simulated sea's own passes; nothing where none of it is seen.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { windVelocity2 } from '../../core/wind';
import { riverWorld } from '../../data/rivers';
import type { WorldEditsData } from '../../data/worldEdits';
import { sceneSpecs, splitOldJets } from '../../data/waterFeatures';
import type { Bounds } from '../../geo/frame';
import type { Floor } from '../../render/floor';
import type { Fountains } from '../../render/fountain';
import type { Rivers } from '../../render/fountain/rivers';
import type { FountainSpec } from '../../render/fountain/vendor/fountain/spec';
import { TINTS, type RiverNode, type RiverSettings } from '../../render/fountain/vendor/river/model';
import { spine } from '../../render/fountain/vendor/river/spine';
import { DAY_GRADE, type Post } from '../../render/lighting/post';
import type { SharedUniforms } from '../../render/materials';
import { layRiverCut } from '../../render/riverCut';
import type { Sky } from '../../render/sky';
import { Lakes, lakesAre } from '../../render/water/lakes';
import { OpenSea, openSeaIs, seaLook } from '../../render/water/openSea';
import { stillFrame } from '../../render/water/still';

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; shared: SharedUniforms; q: Quality; floor: Floor; detail: Bounds; ring: Bounds; ground(x: number, y: number): number; data(): WorldEditsData; /** the picture's own passes, where the Sky pack makes it */ post: Post | null; sun(): THREE.Light }
type RiverSet = Parameters<Rivers['set']>[0];

export async function waterPack({ renderer, scene, camera, sky, shared, q, floor, detail, ring, ground, data, post: theirs, sun }: In) {
  const real = q.fountains > 0;
  // (what reads the frame needs one made in passes: the Sky pack's, or one of its own that leaves the picture as it was)
  const mine = !theirs && real ? await import('../../render/lighting/post').then((m) => new m.Post(renderer, scene, camera, { ao: 0, aoSamples: 16, bloom: false, aa: 'smaa' })) : null, post = theirs ?? mine;
  mine?.setGrade({ ...DAY_GRADE, tone: 3 });
  floor.opens();
  const lakes = new Lakes(scene, 0), sea = new OpenSea({ renderer, scene, camera, sky, shared, q, floor, post, detail, ring, sun: () => sun().position, night: () => sky.night });
  lakesAre(lakes); openSeaIs(sea);

  let f: Fountains | null = null, making: Promise<Fountains | null> | null = null;
  const fountains = (): Promise<Fountains | null> => (making ??= real && post ? import('../../render/fountain').then((m) => (f = m.Fountains.create({ renderer, camera, scene, sky: sky.envScene, composer: post.composer, preset: q.preset, on: q.fountains,
    // (no plants, fish or rubbish in a project's rivers: their models are the city's)
    life: { range: 0, cap: 0, fishCap: 0, pictures: q.fishPictures }, trash: { amount: 0, lod: q.riverTrashLod, jump: 0 }, drains: { far: 0, trash: 0, steps: q.stormTrashSteps, hz: q.stormTrashHz } })))
    // (Low and Medium: the basins full of still water)
    : Promise.resolve({ set: (s: FountainSpec[]) => lakes.plainBasins(s) } as unknown as Fountains));
  const plain = { set: (w: RiverSet) => lakes.rivers(w.rivers.map((r) => ({ id: r.id, pts: line(r.nodes), width: Math.max(...r.nodes.map((n) => n.wl + n.wr)), depth: Math.max(...r.nodes.map((n) => n.depth ?? 1)), ...plainLook(r.settings) }))) } as unknown as Rivers;
  const rivers = async (): Promise<Rivers | null> => (real && post ? (await fountains())?.rivers(ground, layRiverCut, (x, y) => sea.at(x, y)) ?? null : plain);

  const d = data(), light = { sunDir: new THREE.Vector3(0, 1, 0), sunCol: new THREE.Color(), skyCol: new THREE.Color(), groundCol: new THREE.Color(), night: 0, wind: new THREE.Vector2() };
  lakes.set(d.water ?? []); sea.set(seaLook(d.settings.openSea));
  if (d.rivers?.length) (await rivers())?.set(riverWorld(d.rivers));
  if (d.waterFeatures?.length) (await fountains())?.set(sceneSpecs(d.waterFeatures.flatMap(splitOldJets), ground));
  return {
    lakes, sea, fountains, rivers,
    /** the picture is made by this pack's own passes */
    own: mine,
    setSize(): void { mine?.setSize(); renderer.getDrawingBufferSize(size); f?.setSize(size.x, size.y); },
    frame(dt: number): void {
      stillFrame(dt);
      sea.frame(dt);
      if (!f) return;
      const s = sun(), h = sky.hemi;
      light.sunDir.copy(s.position).normalize(); light.sunCol.copy(s.color).multiplyScalar(s.intensity);
      light.skyCol.copy(h.color).multiplyScalar(h.intensity * 0.42); light.groundCol.copy(h.groundColor).multiplyScalar(h.intensity * 0.3);
      light.night = sky.night ? 1 : 0; windVelocity2(light.wind);
      f.update(dt, light);
    },
    draw(dt: number): void { mine!.render(dt); },
  };
}
const size = new THREE.Vector2();
/** a simulated river's water as the plain one's: what it scatters back as its colour, its clarity as how far one sees into it */
const plainLook = (s: RiverSettings) => ({ colour: `#${new THREE.Color(...(TINTS[s.tint] ?? TINTS.murky).scatter).getHexString()}`, clear: s.clarity });
/** a river's line as the simulated one runs, a point every 2 m or so */
const line = (n: RiverNode[]): [number, number][] => { const p = spine(n).pts; return p.filter((_, i) => i % 10 === 0 || i === p.length - 1).map((q) => [q.x, -q.z]); };
export type WaterPack = Awaited<ReturnType<typeof waterPack>>;
