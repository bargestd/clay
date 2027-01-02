// A fuel station on a page of its own, laid and drawn by what the game lays and draws it with: the faces of wasm/accra-gen fuelfaces.rs in the authored buildings' materials, its pumps and
// small things through src/fuel/forecourt.ts. The page's ground is flat where a station stands, so each is laid on level ground at nothing and its group set down where it goes.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { Forecourts } from '../fuel/forecourt';
import { stationFaces, stationThings } from '../gen/fuel/faces';
import { useGround } from '../gen/groundKernel';
import { Stream } from '../gen/hero/out';
import { TerrainSampler, type HeightGrid } from '../gen/terrainSampler';
import type { StationRow } from '../fuel/types';
import { createHeroMaterials, heroGeometry, loadFuelSigns, type HeroMaterials } from '../render/heroMaterial';
import { kitTextures } from '../render/kit/material';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import { shopLight } from '../render/shopLight';
import { loadShopStock } from '../render/shopStock';
import * as kernel from '../wasm/pkg/accra_gen.js';
import wasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';

/** a station's row with every place in it moved by (dx, dy) */
export function movedTo(s: StationRow, x: number, y: number): StationRow {
  const dx = x - s.x, dy = y - s.y, at = <T extends number[]>(p: T): T => [p[0] + dx, p[1] + dy, ...p.slice(2)] as T;
  return { ...s, x, y, ...(s.t ? { t: at(s.t as number[]) as StationRow['t'] } : {}), ...(s.e ? { e: s.e.map(at) } : {}), ...(s.k ? { k: s.k.map(at) } : {}),
    ...(s.s ? { s: [s.s[0], s.s[1] + dx, s.s[2] + dy, s.s[3], s.s[4], s.s[5]] as StationRow['s'] } : {}), ...(s.g ? { g: { ...s.g, ring: s.g.ring.map(at) } } : {}) };
}

/** level ground at nothing, `half` m each way */
const level = (half: number, res: number): HeightGrid => { const w = (2 * half) / res; return { data: new Uint16Array(w * w), w, h: w, bounds: [-half, -half, half, half], res }; };

/** stations as High and Ultra draw them, on every preset (the plain ones of Low and Medium are part of a chunk's buildings, src/gen/opens.ts: looked at in the city, tools/fuel/shoot.mjs --q=low) */
export class StationSet {
  readonly group = new THREE.Group();
  readonly forecourts: Forecourts;
  private readonly laid = new Map<number, THREE.Group>();
  private constructor(private readonly terrain: TerrainSampler, private readonly mats: HeroMaterials, shared: SharedUniforms, q: Quality, lights: LocalLights | null, renderer: THREE.WebGLRenderer) {
    this.forecourts = new Forecourts({ shared, far: q.forecourt, sheet: mats.logos, inside: { renderer, full: [q.forecourt[0] >= 20, q.forecourt[0] >= 30], side: q.mallGoods, near: mats.fuelIn }, lights }); this.group.add(this.forecourts.group);
  }
  static async make(renderer: THREE.WebGLRenderer, shared: SharedUniforms, q: Quality, lights: LocalLights | null = null): Promise<StationSet> {
    await kernel.default({ module_or_path: wasmUrl }); useGround(kernel, kernel.wasm_memory() as WebAssembly.Memory);
    const mats = createHeroMaterials(shared, 1e5, false, q.facadeRelief, q.grassCanopy, q.groundDetail, undefined, { level: Math.max(q.shopRoom, 1), u: shopLight.u });
    loadFuelSigns(mats, renderer); shopLight.on = true; void loadShopStock(renderer, shopLight.u, `${import.meta.env.BASE_URL}textures/`);
    const set = new StationSet(new TerrainSampler({ detail: level(4000, 250), ring: level(20000, 2000), hOffset: 0, hStep: 0.1 }), mats, shared, q, lights, renderer);
    await Promise.all([kitTextures(renderer, q.kitTex), set.forecourts.load()]); return set;
  }
  /** station `key` laid as its row says, its ground at height `up`; none: taken away */
  lay(key: number, s: StationRow | null, up = 0): { triangles: number; near: number } {
    const was = this.laid.get(key); if (was) { for (const o of was.children) (o as THREE.Mesh).geometry.dispose(); was.removeFromParent(); this.laid.delete(key); }
    if (!s) { this.forecourts.set(key, null); return { triangles: 0, near: 0 }; }
    const g = new THREE.Group(), three = [0, 1, 2].map(() => new Stream(s.x, -s.y)), box = new Float32Array([s.x - 90, -2, -s.y - 90, s.x + 90, 20, -s.y + 90]), n = [0, 0, 0];
    stationFaces([s], this.terrain, s.x, s.y, three[0], three[1], three[2]);
    [this.mats.opaque, this.mats.detail, this.mats.glass].forEach((m, k) => {
      const part = three[k].part(k === 2); if (!part) return; n[k] = part.indices.length / 3;
      const o = new THREE.Mesh(heroGeometry(part, k === 2, box), m); o.castShadow = k < 2; o.receiveShadow = true; g.add(o);
    });
    const recs = stationThings([s], this.terrain)!; for (let i = 1; i < recs.length; i += 12) recs[i] += up;
    g.position.y = up; this.group.add(g); this.laid.set(key, g); this.forecourts.set(key, recs); return { triangles: n[0] + n[2], near: n[1] };
  }
}
