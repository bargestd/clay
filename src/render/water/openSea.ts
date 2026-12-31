// The sea round a project's floor (the Water pack; saved in the world's `settings.openSea`): the floor's outer edges go down into it as a quay's do, and it
// is there to the horizon. On High and Ultra it is the engine's simulated sea (src/render/gpuocean) where the browser has WebGPU; elsewhere, and until that
// is made, one flat sheet of still.ts's water. There is no beach: where the floor ends, the water is deep.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { TerrainSampler, type HeightGrid, type TerrainData } from '../../gen/terrainSampler';
import type { Bounds } from '../../geo/frame';
import type { Floor } from '../floor';
import type { GpuSea } from '../gpuocean';
import type { Post } from '../lighting/post';
import type { SharedUniforms } from '../materials';
import type { Sky } from '../sky';
import { placePlainSea, plainSea } from './plainSea';
import { stencilCut } from '../stencilCut';
import { stillLook, stillWater } from './still';

export interface SeaLook { on: boolean; /** the water's height from the floor (m, under it) */ level: number; /** 0 calm to 1 high */ waves: number; colour: string }
export const SEA: SeaLook = { on: false, level: -1.2, waves: 0.35, colour: '#12414f' };
export const seaLook = (d: Record<string, unknown> | undefined): SeaLook => ({ on: d?.on === true, level: Number(d?.level ?? SEA.level), waves: Number(d?.waves ?? SEA.waves), colour: String(d?.colour ?? SEA.colour) });
/** how far down the quay's walls go, and how deep the sea is */
const WALL = 14, DEEP = 24;

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; shared: SharedUniforms; q: Quality; floor: Floor; post: Post | null; detail: Bounds; ring: Bounds; sun(): THREE.Vector3; night(): boolean }
export class OpenSea {
  readonly look: SeaLook = { ...SEA };
  gpu: GpuSea | null = null;
  private readonly sheet: THREE.Mesh;
  private readonly walls: THREE.InstancedMesh;
  private readonly water = stillWater({ colour: SEA.colour, clear: 5, waves: SEA.waves }, DEEP);
  private readonly stone: THREE.MeshStandardMaterial;
  private making: Promise<void> | null = null;
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly size = new THREE.Vector2();
  private readonly way = new THREE.Vector3();
  private laid = '';

  constructor(private readonly o: In) {
    const { floor, scene, shared } = o;
    this.sheet = plainSea(shared, { value: 0 }, 11);
    (this.sheet.material as THREE.Material).dispose(); this.sheet.material = this.water; stencilCut(this.water); this.sheet.name = 'opensea'; this.sheet.receiveShadow = true;
    this.stone = new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.95 });
    this.walls = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.stone, Math.max(4, floor.most * 4));
    this.walls.name = 'quay'; this.walls.receiveShadow = true;
    this.sheet.visible = this.walls.visible = false;
    const n = 2 * Math.ceil(Math.max(o.ring[2], o.ring[3], -o.ring[0], -o.ring[1]) / floor.side) + 1;
    this.map = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat); this.map.unpackAlignment = 1;
    scene.add(this.sheet, this.walls);
    floor.onSet.add(() => this.edges());
  }
  /** the sea's height at a place (map x, y), null where there is none */
  at(x: number, y: number): number | null { return this.look.on && !this.o.floor.at(x, y) ? this.look.level : null; }

  set(l: SeaLook): void {
    Object.assign(this.look, l);
    stillLook(this.water, { colour: l.colour, clear: 5, waves: 0.35 + l.waves });
    this.walls.visible = l.on; this.sheet.visible = l.on && !this.gpu;
    this.sheet.position.y = l.level; this.sheet.updateMatrix();
    if (!l.on) { if (this.gpu) this.gpu.pass.enabled = false; return; }
    this.edges();
    if (this.o.post && this.o.q.ocean >= 2) this.making ??= this.make().catch((e: unknown) => console.error('the simulated sea', e));
    this.swell();
  }
  private swell(): void { const p = this.gpu?.ocean.params; if (!p) return; p.amplitude = 0.04 + this.look.waves * 0.75; p.wavelength = 12 + this.look.waves * 30; }

  /** a wall down from each edge of the floor that has no block beyond it */
  private edges(): void {
    if (!this.look.on) return;
    const { floor } = this.o, s = floor.side, has = new Set(floor.blocks.map((b) => b.join())), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), by = new THREE.Vector3(s, WALL, 1);
    let n = 0;
    for (const [i, j] of floor.blocks) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (has.has(`${i + a},${j + b}`)) continue;
      this.walls.setMatrixAt(n++, m.compose(at.set((i + a / 2) * s, -WALL / 2, -(j + b / 2) * s), q.setFromAxisAngle(up, Math.atan2(a, -b)), by));
    }
    this.walls.count = n; this.walls.instanceMatrix.needsUpdate = true; this.walls.computeBoundingSphere(); this.walls.computeBoundingBox();
    this.dry();
    const key = `${[...has].sort().join(' ')}|${this.look.level}`;
    if (this.gpu && this.laid !== key) void this.bed().then((d) => this.shape(d));
    this.laid = key;
  }

  /** which blocks there are, for the sea's last pass: it is not drawn in what is let into them */
  private readonly map: THREE.DataTexture;
  private dry(): void {
    const n = this.map.image.width, d = this.map.image.data as Uint8Array, c = (n - 1) / 2, { floor } = this.o; if (!this.gpu) return;
    d.fill(0); for (const [i, j] of floor.blocks) if (Math.abs(i) <= c && Math.abs(j) <= c) d[(c - j) * n + c + i] = 255;
    this.map.needsUpdate = true; this.gpu.pass.floorIn(this.map, floor.side, -this.look.level);
  }

  /** the ground as the simulated sea knows it, from the water's own height: the floor where there are blocks (drawn in a little, so that its slope down is under the floor), deep everywhere else */
  private async bed(): Promise<TerrainData> {
    const { floor, detail, ring } = this.o, OFF = -40, grid = (b: Bounds, most: number): HeightGrid => {
      const res = Math.max(4, (b[2] - b[0]) / most, (b[3] - b[1]) / most), w = Math.ceil((b[2] - b[0]) / res), h = Math.ceil((b[3] - b[1]) / res), data = new Uint16Array(w * h), high = Math.round((-this.look.level - OFF) * 10), low = Math.round((-DEEP - OFF) * 10), k = res * 1.01;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = b[0] + (i + 0.5) * res, y = b[3] - (j + 0.5) * res;
        data[j * w + i] = floor.at(x, y) && floor.at(x - k, y) && floor.at(x + k, y) && floor.at(x, y - k) && floor.at(x, y + k) ? high : low;
      }
      return { data, w, h, bounds: b, res };
    };
    return { detail: grid(detail, 512), ring: grid(ring, 512), hOffset: OFF, hStep: 0.1 };
  }
  private data: TerrainData | null = null;
  private ground: TerrainSampler | null = null;
  private async shape(d: TerrainData): Promise<void> { this.data!.detail.data.set(d.detail.data); this.data!.ring.data.set(d.ring.data); this.ground!.reread([0, d.detail.h], [0, d.ring.h]);
    const { setSeaRing } = await import('./seaExtent'); await setSeaRing(this.round(), this.data!, true); }
  private round(): [number, number][] { const r = this.o.ring; return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; }
  private async make(): Promise<void> {
    const { q, post, sky, shared } = this.o;
    const [{ createGpuSea }, { setSeaRing }] = await Promise.all([import('../gpuocean'), import('./seaExtent')]);
    this.data = await this.bed(); this.ground = new TerrainSampler(this.data);
    void setSeaRing(this.round(), this.data, false);
    // (`surf`, the breakers and the wash on a beach, is 0 whatever the preset: there is no beach here, and it is about half of what the sea costs)
    const gpu = await createGpuSea({ data: this.data, ground: () => this.ground!.k, camera: this.eye, composer: post!.composer, ao: post!.ao, fog: sky.fog, haze: shared.uHaze, quality: q.preset, scale: q.oceanScale, samples: 1,
      refraction: q.preset === 'ultra' ? 0.75 : 0.5, dive: false, envSteps: q.waterEnv, envOn: q.waterEnvOn, surf: 0, lod: q.seaLod, plain: q.seaPlain, apart: false, plates: 'water/own/' });
    if (!gpu) return;
    gpu.env = gpu.pass.envSteps > 0; this.gpu = gpu; this.swell();
    this.set(this.look);
  }

  /** a frame, before the picture */
  frame(dt: number): void {
    if (!this.look.on) return;
    const { camera, renderer, sky, night } = this.o, p = camera.position, g = this.gpu;
    if (!g) { placePlainSea(this.sheet, p.x, p.z); return; }
    // (the water is at 0 to it: seen from a camera as much higher as the sea is lower than the floor)
    const e = this.eye; camera.updateMatrixWorld();
    e.fov = camera.fov; e.aspect = camera.aspect; e.near = camera.near; e.far = camera.far;
    e.projectionMatrix.copy(camera.projectionMatrix); e.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    e.position.copy(p); e.position.y -= this.look.level; e.quaternion.copy(camera.quaternion); e.updateMatrixWorld();
    const dark = night(), sd = this.way.copy(this.o.sun()).normalize(); if (dark) sd.negate();
    renderer.getDrawingBufferSize(this.size);
    const u = (sky.mesh.material as THREE.ShaderMaterial).uniforms, day = dark ? 0 : Math.min(1, Math.max(0, (sd.y + 0.07) / 0.21));
    SKY.top = u.uTop.value as THREE.Color; SKY.horizon = u.uHorizon.value as THREE.Color; SKY.glow = dark ? 0 : 0.18;
    g.ocean.gain = g.pass.gain = g.gain * (g.nightGain + (1 - g.nightGain) * day * day * (3 - 2 * day));
    g.ocean.env = g.env && p.y < 400;
    g.weather(1, 0);
    g.ocean.render(dt, e, sd, SKY, this.size.x, this.size.y);
    g.pass.enabled = g.on && g.ocean.visible;
    g.pass.look = g.ocean.lookIn; g.pass.bed = DEEP;
    g.pass.env(g.ocean.envDrawn); g.shallows();
    g.pass.seaOn = g.on && g.ocean.visible;
    this.sheet.visible = !g.ocean.texture;
  }
}
const SKY = { top: new THREE.Color(), horizon: new THREE.Color(), glow: 0.18 };

let here: OpenSea | null = null;
/** the page's sea, for the editor's row: there where the Water pack is on */
export const openSeaNow = (): OpenSea | null => here;
export const openSeaIs = (s: OpenSea): void => { here = s; };
