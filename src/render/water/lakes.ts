// Lakes let into a flat floor (the Water pack; saved in the world's `water`, src/data/worldEdits.ts WaterBodyRec `own`), and rivers and basins drawn plainly where
// the preset has no simulated ones. Each lake is a hole marked in the stencil before the floor, a bed that falls away from its bank and a sheet of
// water (wasm/accra-ground pond.rs makes all three from its outline). Made when it is drawn or reshaped; a frame does nothing but draw what is in view.
import * as THREE from 'three';
import type { LakeLook, WaterBodyRec } from '../../data/worldEdits';
import { groundApi } from '../../gen/groundKernel';
import type { FountainSpec } from '../fountain/vendor/fountain/spec';
import { openingMaterial } from '../stencilCut';
import { stillLook, stillWater, type StillLook } from './still';

export const LAKE: LakeLook & { level: number } = { depth: 2.5, slope: 0.45, colour: '#1f4a4c', clear: 2.5, waves: 0.5, bed: '#6f6350', level: -0.25 };
/** a river where it is drawn plainly: its nodes' line, how wide and how deep it is, its water's colour and how far one sees into it (m) */
export interface PlainRiver { id: string; pts: [number, number][]; width: number; depth: number; colour: string; clear: number }

/** a bed: earth, uneven in its colour so that it does not read as plastic (by the pixel: no texture, nothing to repeat) */
function bedMaterial(colour: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: colour, roughness: 1 });
  m.defines = { ...m.defines, CLAY_WATER: '' }; // (it is under water: nothing that falls lies on it)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBed = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBed;
      float bedHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float bedNoise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(bedHash(i), bedHash(i + vec2(1, 0)), u.x), mix(bedHash(i + vec2(0, 1)), bedHash(i + vec2(1, 1)), u.x), u.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float px = max(length(dFdx(vBed.xz)), length(dFdy(vBed.xz)));
        float n = bedNoise(vBed.xz * 0.6) - 0.5 + (bedNoise(vBed.xz * 3.7 + 9.1) - 0.5) * (1.0 - smoothstep(0.1, 0.4, px)) + (bedNoise(vBed.xz * 23.0) - 0.5) * (1.0 - smoothstep(0.02, 0.06, px));
        diffuseColor.rgb *= (1.0 + 0.35 * n) * mix(0.72, 1.0, smoothstep(-0.45, -0.02, vBed.y)); }`);
  };
  m.customProgramCacheKey = () => 'lake-bed';
  return m;
}

interface Made { key: string; at: THREE.Group; water: THREE.MeshStandardMaterial; bed: THREE.MeshStandardMaterial }
export class Lakes {
  private readonly group = new THREE.Group();
  private readonly made = new Map<string, Made>();
  private readonly hole = openingMaterial();
  private basins: THREE.Group | null = null;
  constructor(scene: THREE.Scene, private readonly ground: number) { this.group.name = 'lakes'; scene.add(this.group); }

  /** the lakes there are (another way round: those that are not in it are gone), and the rivers drawn plainly */
  set(list: readonly WaterBodyRec[]): void { this.lay('lake', list.filter((l) => l.own && !l.hidden).map((l) => ({ id: l.id, pts: l.pts, width: 0, level: l.level, look: l.own! }))); }
  rivers(list: readonly PlainRiver[]): void { this.lay('river', list.map((r) => ({ id: r.id, pts: r.pts, width: r.width, level: -0.15, look: { ...LAKE, depth: r.depth, slope: 0.9, colour: r.colour, clear: r.clear, waves: 0.9 } }))); }

  private lay(kind: string, list: { id: string; pts: [number, number][]; width: number; level: number; look: LakeLook }[]): void {
    const seen = new Set<string>();
    for (const l of list) {
      const id = `${kind}:${l.id}`, key = JSON.stringify([l.pts, l.width, l.level, l.look.depth, l.look.slope]); seen.add(id);
      let m = this.made.get(id);
      if (!m || m.key !== key) {
        const at = this.make(l.pts, l.width, l.level, l.look, m); if (m) this.drop(m);
        if (!at) { this.made.delete(id); continue; }
        this.made.set(id, m = { key, ...at }); at.at.name = id; this.group.add(at.at);
      }
      stillLook(m.water, l.look); m.bed.color.set(l.look.bed);
    }
    for (const [id, m] of this.made) if (id.startsWith(`${kind}:`) && !seen.has(id)) { this.drop(m); m.water.dispose(); m.bed.dispose(); this.made.delete(id); }
  }
  private drop(m: Made): void { m.at.removeFromParent(); for (const o of m.at.children as THREE.Mesh[]) o.geometry.dispose(); }

  private make(pts: [number, number][], width: number, level: number, look: LakeLook, was?: Made): Omit<Made, 'key'> | null {
    const p = new (groundApi().Pond)(Float64Array.from(pts.flat()), width, look.depth, look.slope, level, this.ground);
    const at = p.bed(), faces = p.faces(), hole = p.hole(), wet = p.water(), normals = p.normals();
    p.free();
    if (!faces.length || !hole.length) return null;
    const g = new THREE.Group(), geo = (pos: Float32Array): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const add = (b: THREE.BufferGeometry, m: THREE.Material, order: number): void => { b.computeBoundingSphere(); const o = new THREE.Mesh(b, m); o.renderOrder = order; o.receiveShadow = true; o.matrixAutoUpdate = false; g.add(o); };
    const bed = was?.bed ?? bedMaterial(look.bed), water = was?.water ?? stillWater(look);
    add(geo(hole), this.hole, 5);
    add(geo(at).setAttribute('normal', new THREE.BufferAttribute(normals, 3)).setIndex(new THREE.BufferAttribute(faces, 1)), bed, 7);
    if (wet.length) {
      const n = at.length / 3, top = at.slice(), deep = new Float32Array(n), up = new Float32Array(at.length);
      for (let i = 0; i < n; i++) { deep[i] = this.ground + level - at[i * 3 + 1]; top[i * 3 + 1] = this.ground + level; up[i * 3 + 1] = 1; }
      add(geo(top).setAttribute('normal', new THREE.BufferAttribute(up, 3)).setAttribute('aDepth', new THREE.BufferAttribute(deep, 1)).setIndex(new THREE.BufferAttribute(wet, 1)), water, 12);
    }
    return { at: g, water, bed };
  }

  /** the water features' basins full of still water, where their jets are not drawn (Low and Medium): one stone and one water for all */
  plainBasins(specs: readonly FountainSpec[]): void {
    this.basins?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.basins?.removeFromParent(); this.basins = null;
    const own = specs.filter((s) => s.basin.style !== 'none' && s.basin.style !== 'natural' && s.basin.rimHeight > 0.05);
    if (!own.length) return;
    const g = this.basins = new THREE.Group(); g.name = 'basins'; const stone = STONE, water = (BASIN ??= stillWater({ colour: '#2a7681', clear: 0.35, waves: 0.35 }, 0.5));
    for (const s of own) {
      const b = s.basin, at = new THREE.Group(), top = b.rimHeight, w = b.rimWidth, foot = -(b.plinth ?? 0) - 0.02;
      const stand = (geo: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; at.add(o); return o; };
      if (b.shape === 'round') {
        const r = b.radius!;
        stand(new THREE.LatheGeometry([[r, foot], [r, top], [r + w, top], [r + w, foot]].flatMap(([x, y], i, l) => (i && i < l.length - 1 ? [new THREE.Vector2(x, y), new THREE.Vector2(x, y)] : [new THREE.Vector2(x, y)])), 48), stone);
        stand(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), water).position.y = Math.max(0.03, b.waterY);
      } else {
        const x = b.halfX!, z = b.halfZ!, h = top - foot;
        for (const [sx, sz, px, pz] of [[x * 2 + w * 2, w, 0, z + w / 2], [x * 2 + w * 2, w, 0, -z - w / 2], [w, z * 2, x + w / 2, 0], [w, z * 2, -x - w / 2, 0]]) stand(new THREE.BoxGeometry(sx, h, sz), stone).position.set(px, foot + h / 2, pz);
        stand(new THREE.PlaneGeometry(x * 2, z * 2).rotateX(-Math.PI / 2), water).position.y = Math.max(0.03, b.waterY);
      }
      at.position.set(s.at[0], s.ground ?? 0, s.at[1]); at.rotation.y = s.yaw ?? 0;
      g.add(at);
    }
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { (m.geometry.getAttribute('normal') ?? m.geometry.computeVertexNormals()); if (m.material === stone && m.geometry.type !== 'BoxGeometry') m.geometry.computeVertexNormals(); } });
    this.group.add(g);
  }
}
const STONE = new THREE.MeshStandardMaterial({ color: '#a39d92', roughness: 0.85, side: THREE.DoubleSide });
let BASIN: THREE.MeshStandardMaterial | null = null;

/** the page's lakes, for the editor's rows (src/editor/modules/lakes.tsx): there where the Water pack is on */
let here: Lakes | null = null;
export const lakesNow = (): Lakes | null => here;
export const lakesAre = (l: Lakes): void => { here = l; };
