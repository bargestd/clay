// What lives in the rivers, drawn (the layout: riverLife.ts, in the river's worker). Sea Life's own materials
// (src/render/seaLife: the plants' sway and colour a placement, the fish swimming round their group's path from the
// clock) on its models (tape grass; the fish at their second level) and the rivers' own
// (reeds, papyrus, water lilies: wasm/accra-sea/src/seamodels.rs). In the game's scene, before the water: what is under the surface is seen through it.
// - Plants: a draw a kind a cell (riverLife.ts CELL), culled by the view and by range (Quality.riverLife); one
//   program for every kind. Their sway is the plant material's surge, slowed for a river.
// - Fish: a draw a species, all its fish (they move: never culled by a box), each faded out past the range.
// Nothing is made with nothing laid out; nothing is drawn out of range.
import * as THREE from 'three';
import { geometryOf, plantMaterial } from '../seaLife';
import { LEAPS } from '../seaLife/fishGlsl';
import { dropKitGeometry, kitFishMaterial, loadKitFish } from '../seaLife/kitFish';
import type { RiverModels } from '../seaLife/models';
import { FISH, FISH_INST, SEA_INST } from '../seaLife/species';
import { place } from '../placeWorker';
import { memory } from '../../stream/memory';
import { CELL, LIFE_FISH, LIFE_PLANTS, type RiverLife } from './riverLife';

interface CellDraw { mesh: THREE.Mesh; centre: THREE.Vector3; geo: THREE.InstancedBufferGeometry }

export class RiverLifeDraw {
  readonly group = new THREE.Group();
  private readonly u = {
    uSeaLod: { value: new THREE.Vector4() }, uFishLod: { value: new THREE.Vector2() },
    // (a slow sway for a river: the plant material's surge, along x, small and slow)
    uSurge: { value: new THREE.Vector4(1, 0, 0.05, 0.6) },
    uSeaT: { value: 0 },
    // (no darkening by depth from one surface: the river's water does that, seen through it)
    uWaterY: { value: -1e4 },
    uCaust: { value: new THREE.Vector2(0, 0) },
    // (one level at any distance to the range's end: the kit's middle one from 0 to further than there is; no surface to keep under)
    uFishPx: { value: new THREE.Vector4(0, 1e6, 1e6, 0) }, uFishTop: { value: 1e5 }, uLeaps: { value: new Float32Array(LEAPS * 3).fill(-1) }, uFishClear: { value: 0 },
  };
  private bases: THREE.InstancedBufferGeometry[] = [];
  private fishBases: THREE.InstancedBufferGeometry[] = [];
  private plantMat: THREE.MeshStandardMaterial | null = null;
  private fishMat: THREE.MeshStandardMaterial | null = null;
  private cells: CellDraw[] = [];
  private fish: THREE.Mesh[] = [];
  private made: Promise<void> | null = null;
  private bytes = 0;
  private warmed = false;
  /** plants and fish drawn now (for the readout) */
  drawn = 0;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.PerspectiveCamera, private readonly range: number, private readonly pictures: number) {
    this.group.name = 'river_life';
    this.group.matrixAutoUpdate = false;
    this.u.uSeaLod.value.set(range * 4, range * 4, range, range * 0.08);
    this.u.uFishLod.value.set(range * 4, range * 0.08);
    scene.add(this.group);
  }

  /** the models (once), from the place worker */
  private make(): Promise<void> {
    return (this.made ??= (async () => {
      // (in riverLife.ts LIFE_PLANTS' and LIFE_FISH's order)
      const models = await place<RiverModels>({ type: 'riverModels', plants: LIFE_PLANTS });
      this.bases = models.plants.map((g) => geometryOf(g));
      const kit = await loadKitFish(this.renderer, this.pictures);
      this.fishBases = LIFE_FISH.map((id) => kit.geometry(id, 1)!);
      this.fishMat = kitFishMaterial(this.u, kit.uniforms, 1);
      this.plantMat = plantMaterial(this.u, THREE.DoubleSide);
    })());
  }

  /** what a build laid out (replaces what was drawn) */
  async set(life: RiverLife | undefined): Promise<void> {
    this.clear();
    if (!life || (!life.cells.length && !life.fish.length)) return;
    await this.make();
    let bytes = 0;
    for (const c of life.cells) {
      const geo = this.instanced(this.bases[c.kind], c.inst, SEA_INST, [['aSeaA', 0], ['aSeaB', 4]]);
      let y = 0;
      for (let k = 0; k < c.inst.length; k += SEA_INST) y += c.inst[k + 1];
      const centre = new THREE.Vector3(c.x, y / (c.inst.length / SEA_INST), c.z);
      geo.boundingSphere = new THREE.Sphere(centre.clone(), CELL * 0.75 + 6);
      const mesh = new THREE.Mesh(geo, this.plantMat!);
      Object.assign(mesh, { matrixAutoUpdate: false, name: `river_plants_${c.kind}` });
      this.group.add(mesh);
      this.cells.push({ mesh, centre, geo });
      bytes += c.inst.byteLength;
    }
    for (const f of life.fish) {
      const li = LIFE_FISH.findIndex((id) => FISH[f.sp].id === id);
      const geo = this.instanced(this.fishBases[li], f.inst, FISH_INST, [['aFA', 0], ['aFB', 4], ['aFC', 8], ['aFD', 12]]);
      const mesh = new THREE.Mesh(geo, this.fishMat!);
      Object.assign(mesh, { matrixAutoUpdate: false, frustumCulled: false, name: `river_fish_${FISH[f.sp].id}` });
      this.group.add(mesh);
      this.fish.push(mesh);
      bytes += f.inst.byteLength;
    }
    this.bytes = bytes;
    memory.add('riverLife', bytes);
    // (their programs used before they are seen: the first set compiles them in the background)
    if (!this.warmed) { this.warmed = true; void this.renderer.compileAsync(this.group, this.camera, this.scene).catch(() => {}); }
  }

  /** a base model's geometry with its own placements (shares the model's arrays) */
  private instanced(base: THREE.InstancedBufferGeometry, inst: Float32Array, stride: number, attrs: [string, number][]): THREE.InstancedBufferGeometry {
    const geo = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
    geo.setIndex(base.getIndex());
    geo.setDrawRange(base.drawRange.start, base.drawRange.count);
    const buf = new THREE.InstancedInterleavedBuffer(inst, stride);
    for (const [name, off] of attrs) geo.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, off));
    geo.instanceCount = inst.length / stride;
    return geo;
  }

  /** a frame: the clock; each cell of plants drawn only within range (the view culls the rest) */
  update(time: number, hide: boolean): void {
    this.u.uSeaT.value = time;
    const c = this.camera.position, reach = this.range + CELL * 0.75;
    let n = 0;
    for (const d of this.cells) {
      d.mesh.visible = !hide && d.centre.distanceToSquared(c) < reach * reach;
      if (d.mesh.visible) n += d.geo.instanceCount;
    }
    for (const f of this.fish) { f.visible = !hide; if (!hide) n += (f.geometry as THREE.InstancedBufferGeometry).instanceCount; }
    this.drawn = n;
  }

  private clear(): void {
    for (const d of [...this.cells.map((c) => c.mesh), ...this.fish]) { d.removeFromParent(); dropKitGeometry(d.geometry); }
    this.cells = []; this.fish = [];
    if (this.bytes) memory.remove('riverLife', this.bytes);
    this.bytes = 0;
  }

  dispose(): void { this.clear(); this.group.removeFromParent(); this.plantMat?.dispose(); this.fishMat?.dispose(); }
}
