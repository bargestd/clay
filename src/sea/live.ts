// The beaches' beds, the waves and the tide in the running game (Quality.surf over 0; loaded only then): what is drawn on the
// sea is laid under the water before anything stands on the ground, then handed to all that reads it whenever it changes, and
// each frame the tide goes to the sea, the sheet of Low and Medium, the ground's shader and the rocks. src/main.ts and the sea's
// own test page (src/playground/surf.ts) run this same code.
import * as THREE from 'three';
import type { WorldEditsData } from '../data/worldEdits';
import type { TerrainData, TerrainSampler } from '../gen/terrainSampler';
import type { GpuSea } from '../render/gpuocean';
import type { SharedUniforms } from '../render/materials';
import { place } from '../render/placeWorker';
import type { TerrainRenderer } from '../render/terrain';
import { BED, bedVectors } from '../render/water/beach';
import { PlainSurf, type NearMap } from '../render/water/plainSurf';
import { RockShelves } from '../render/water/rockShelf';
import { makeSeaBed } from '../render/water/seaBed';
import type { TerrainMaps } from '../workers/protocol';
import { SeaShape } from './shape';

export class Shore {
  readonly shape: SeaShape;
  /** the waves on the plain sheet, where that is what is drawn */
  low: PlainSurf | null = null;
  rocks: RockShelves | null = null;
  private near: NearMap | null = null;
  private terrain: TerrainRenderer | null = null;
  private mapMade = 0;
  private constructor(private readonly ground: TerrainSampler, private readonly data: TerrainData, world: Partial<WorldEditsData>) {
    this.shape = new SeaShape(world, (x, y) => ground.k.offshore(x, y));
  }

  /** the beds laid in the heightmaps and in the terrain's maps, before a renderer or a worker takes them. `plain`: the sheet of
   *  Low and Medium is to draw the waves, with its coarse map of the bed */
  static async lay(ground: TerrainSampler, data: TerrainData, maps: TerrainMaps, world: Partial<WorldEditsData>, plain: boolean): Promise<Shore> {
    const s = new Shore(ground, data, world);
    data.beach = s.shape.row;
    ground.k.beach(s.shape.row);
    const a = await makeSeaBed(null, data, plain);
    if (!a) return s;
    ground.reread(a.rowsD, a.rowsR);
    if (a.near) s.near = { data: a.near, w: data.detail.w, h: data.detail.h, bounds: data.detail.bounds };
    maps.slopeDetail = a.slopeDetail; maps.slopeRing = a.slopeRing;
    const b = maps.nodeBounds;
    for (let k = 0; k < b.length; k += 2) { b[k] = Math.min(b[k], a.nodes[k]); b[k + 1] = Math.max(b[k + 1], a.nodes[k + 1]); }
    return s;
  }

  /** the terrain's renderer is there: its shader's beds, the rocks, and, with a plain sheet, its waves */
  async stand(terrain: TerrainRenderer, scene: THREE.Scene, shared: SharedUniforms, level: number, plain: boolean): Promise<void> {
    this.terrain = terrain;
    bedVectors(BED, terrain.u.uBeach.value, 0);
    terrain.u.uBeach.value.copyWithin(12, 0, 12);
    scene.add((this.rocks = new RockShelves(level, terrain.u, shared)).object);
    if (plain && this.near) this.low = await PlainSurf.make(this.near, terrain.u, this.shape.beach, this.data.beach!);
  }

  /** from now on what changes goes out: to the sea there is then, and `shelf` lays the bed again (the page's: it hands it on);
   *  `boats` is handed the boat runs, now and whenever they change (objects.ts boatRunRow) */
  start(sea: () => GpuSea | null, shelf: () => Promise<void>, boats?: (row: Float64Array) => void): void {
    this.shape.start({
      out: (x, y) => this.ground.k.offshore(x, y),
      beach: (b, row) => {
        this.data.beach = row;
        this.ground.k.beach(row);
        sea()?.ocean.setBeach(row); this.low?.setBeach(b, row);
        void place({ type: 'seabeach', row }).catch((e: unknown) => console.warn('sea', e));
      },
      shelf,
      boats,
      rocks: (b) => { void this.rocks?.set(b).catch((e: unknown) => console.warn('rock shelves', e)); },
    });
  }
  /** the coarse map of the bed made again (makeSeaBed `near`) */
  setNear(d: Uint8Array<ArrayBuffer> | undefined): void { if (d) this.low?.setNear(d); }

  /** a frame, before the sea's own: the tide as the hour has it, and the rocks near enough to draw */
  tide(dt: number, hour: number, sea: GpuSea | null, x: number, z: number): void {
    const l = this.shape.step(dt, hour);
    if (sea) sea.ocean.tide = l;
    if (this.low) this.low.tide = l;
    this.rocks?.update(x, z);
  }
  /** how high the still sea stands now (m over the mean sea): the people on the beaches keep out of the deep by it */
  get stands(): number { return this.shape.tide; }
  /** the wash near the camera as numbers (docs/research/sea-shore/CONTRACT.md, "the sea block"), for the sand and whoever wades: of
   *  the last frame drawn, a view to be read at once. Asked for only with sand near; `on` false: no longer wanted. null: none */
  block(sea: GpuSea | null, on: boolean, x: number, z: number): Float32Array | null {
    if (sea) return sea.ocean.block(on);
    return on && this.low && this.data.coast ? this.low.block(this.data.coast, x, z) : null;
  }
  /** the level of the water as it is drawn at (x, z) (three.js), m over the mean sea, out past the wash (there `block` has it): for
   *  a splash to stand on its own wave. Asked once when one is made, never each frame. High and Ultra: the waves, the surf and the
   *  tide; Low and Medium draw a flat sheet with its waves only shaded on it, so that sheet's own height */
  level(sea: GpuSea | null, x: number, z: number): number { return sea ? sea.ocean.levelAt(x, z) : this.low?.level ?? 0; }
  /** a frame, once the waves are (or are about to be) moved: the level and the map of the beds round the camera to the terrain */
  frame(sea: GpuSea | null): void {
    const t = this.terrain, m = sea ? sea.ocean.shoreMap : this.low;
    if (!t) return;
    t.u.uTide.value = sea ? (sea.pass.tide = sea.ocean.tide) : this.low?.tide ?? 0;
    if (m && m.mapMade !== this.mapMade) { this.mapMade = m.mapMade; t.setShore(m.mapBytes(), m.mapSide, m.mapX, m.mapY, m.mapWide, m.ownBed()); }
  }
}
