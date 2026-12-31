// The Plants pack (src/data/packs.ts): the city's vegetation (src/render/vegetation.ts) as it is, with a project's own plants and none of the
// city's. What is planted is in the project's blocks (world.json `blocks[..].plants`), dealt to the vegetation's records by a worker
// (src/workers/plants.worker.ts), which also grows the trees somebody made. The near blocks are held, as the city's streamer holds them.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { Container } from '../../data/container';
import type { WorldRead } from '../../data/worldEdits';
import type { BlockPlants } from '../../gen/worldEditsPlants';
import type { Frame } from '../../geo/frame';
import type { SharedUniforms } from '../../render/materials';
import type { Post } from '../../render/lighting/post';
import type { Sky } from '../../render/sky';
import { Vegetation, type OwnModel } from '../../render/vegetation';
import type { Attached, Cell } from '../../stream/streaming';
import type { GenChunkResult } from '../../workers/protocol';
import type { PlantsAsk, PlantsSaid } from '../../workers/plants.worker';
import { vegRadiusAt } from '../../veg/layer';
import { grownAs, type OwnTree } from '../../veg/own';
import { OWN_IMP } from '../../veg/treeimpOwn.gen';

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; shared: SharedUniforms; q: Quality; frame: Frame; level: number; data(): WorldRead;
  /** the picture's own passes, where a pack makes it in passes */ post: Post | null; sun(): THREE.Light;
  /** the sky pack's lighting is on (it picks what casts by itself) */ lit: boolean }

type Ask = PlantsAsk extends infer A ? (A extends { id: number } ? Omit<A, 'id'> : never) : never;
export async function plantsPack({ renderer, scene, camera, sky, shared, q, frame, level, data, post, sun, lit }: In) {
  const dome = (sky.mesh.material as THREE.ShaderMaterial).uniforms;
  const veg = new Vegetation({ renderer, scene, camera, q, shared, sun, hemi: sky.hemi, top: dome.uTop as { value: THREE.Color }, horizon: dome.uHorizon as { value: THREE.Color },
    env: () => scene.environmentIntensity, sceneTarget: () => post?.composer.inputBuffer ?? null, season: 0.4, layer: lit ? 2 : 0,
    art: { url: new URL(`${import.meta.env.BASE_URL}veg/own/`, location.href).href, imps: OWN_IMP } });
  const worker = new Worker(new URL('../../workers/plants.worker.ts', import.meta.url), { type: 'module', name: 'plants' });
  let n = 0; const waits = new Map<number, (m: PlantsSaid) => void>();
  worker.onmessage = (e: MessageEvent<PlantsSaid>) => { const m = e.data; if (m.type === 'failed') console.error('plants:', m.what); waits.get(m.id)?.(m); waits.delete(m.id); };
  worker.onerror = (e) => console.error('plants worker', e.message);
  const ask = (m: Ask): Promise<PlantsSaid> => new Promise((ok) => { waits.set(++n, ok); worker.postMessage({ ...m, id: n } as PlantsAsk); });

  // ---- the blocks: those with plants, held while they are within the vegetation's reach
  interface Block { cell: Cell; held: Attached | null; asked: number; want: boolean }
  const blocks = new Map<string, Block>();
  const plantsOf = (key: string): BlockPlants | undefined => data().blocks[key]?.plants as BlockPlants | undefined;
  const drop = (b: Block): void => { b.asked++; if (b.held) { veg.detach(b.cell, b.held); b.held = null; } };
  const make = async (key: string, b: Block): Promise<void> => {
    const at = ++b.asked, [ci, cj] = key.split(',').map(Number), p = plantsOf(key);
    const m = p && await ask({ type: 'block', key: b.cell.key, centre: frame.chunkCentre(ci, cj) as [number, number], size: frame.chunk, level, plants: p });
    // (the old is shown until the new is here; what was asked again, or let go, meanwhile is not wanted)
    if (at !== b.asked) return;
    if (b.held) { veg.detach(b.cell, b.held); b.held = null; }
    if (m && m.type === 'block' && m.chunk) b.held = veg.attach(b.cell, { veg: m.chunk } as unknown as GenChunkResult);
  };
  /** the blocks as the world now has them; `again`: those whose plants are made again ('all': every one) */
  const look = (again: 'all' | ReadonlySet<string>): void => {
    const now = data().blocks;
    for (const [key, b] of blocks) if (!now[key]?.plants) { drop(b); blocks.delete(key); }
    for (const key in now) {
      if (!now[key].plants) continue;
      let b = blocks.get(key);
      if (!b) {
        const [ci, cj] = key.split(',').map(Number), r = frame.chunkBounds(ci, cj);
        blocks.set(key, b = { cell: { ci, cj, key: (ci << 12) | cj, x0: r[0], y0: r[1], x1: r[2], y1: r[3], file: '', roadFile: null, wallFile: null, affinity: 0, dist: Infinity }, held: null, asked: 0, want: false });
      } else if (b.want && (again === 'all' || again.has(key))) void make(key, b);
    }
    from.x = Infinity;
  };
  const from = new THREE.Vector3(Infinity, 0, 0);
  /** which are within reach: looked at when the camera has gone a tenth of a block, over the blocks that have plants */
  const reach = (agl: number): void => {
    if (!veg.ready || Math.hypot(camera.position.x - from.x, camera.position.y - from.y, camera.position.z - from.z) < frame.chunk / 10) return;
    from.copy(camera.position);
    const r = vegRadiusAt(q, agl), x = from.x, y = -from.z;
    for (const [key, b] of blocks) {
      const c = b.cell, d = Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1)), want = r > 1 && d < r + (b.want ? frame.chunk / 5 : 0);
      if (want !== b.want) { b.want = want; if (want) void make(key, b); else drop(b); }
    }
  };

  // ---- the trees of somebody's own: grown again when one changed, a change made while they grow taken with the next
  let growing = false, due = false, tris: Record<string, { tris: number; ms: number }> = {};
  const own = async (): Promise<void> => {
    if (growing) { due = true; return; }
    growing = true;
    do {
      due = false;
      const trees = (data().trees ?? []) as OwnTree[], { OWN_KINDS } = trees.length ? await import('../../veg/ownKinds.gen') : { OWN_KINDS: {} as never }, m = await ask({ type: 'own', trees: JSON.parse(JSON.stringify(trees)) as OwnTree[], at: veg.partVerts });
      if (m.type !== 'own') break;
      const c = (h: string | undefined): number[] => new THREE.Color(h ?? '#ffffff').toArray();
      grownAs.clear(); tris = {};
      for (const g of m.grown) { grownAs.set(g.id, g); tris[g.id] = { tris: g.tris, ms: g.ms }; }
      veg.setOwn(m.grown.map((g, i): OwnModel => ({ ...g, like: OWN_KINDS[trees[i].like]?.model ?? 3, leaf: c(trees[i].leaf), bark: c(trees[i].bark), parts: new Container(g.parts) })));
      look('all');
    } while (due);
    growing = false;
  };

  const loaded = veg.load().then(async () => {
    if (!veg.ready) return;
    // (without the Sky pack's lighting there is nothing that finds the casters by their names)
    if (!lit) for (const o of veg.roots[0].children) if (o.name.startsWith('vegshadow_')) o.castShadow = true; // core: the project's plain sun has no caster list; these are the trees near the camera only (Quality.vegShadowMax)
    if (data().trees?.length) await own();
    look('all');
  }).catch((e: unknown) => console.error('plants', e));
  return {
    veg, loaded, own,
    /** what an own tree came to, near: its triangles, and how long it took to grow */
    came: (id: string) => tris[id] ?? null,
    /** the plants of some blocks changed (area in metres), or were moved about */
    changed(x0: number, y0: number, x1: number, y1: number): void {
      const s = new Set<string>(), i = (v: number, o: number): number => Math.floor((v - o) / frame.chunk);
      for (let cx = i(x0, frame.detail[0]); cx <= i(x1, frame.detail[0]); cx++) for (let cy = i(y0, frame.detail[1]); cy <= i(y1, frame.detail[1]); cy++) s.add(`${cx},${cy}`);
      look(s);
    },
    frame(dt: number): void { const agl = camera.position.y - level; reach(agl); if (veg.ready && blocks.size) veg.update(camera, agl, dt); },
  };
}
export type PlantsPack = Awaited<ReturnType<typeof plantsPack>>;
