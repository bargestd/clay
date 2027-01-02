// Objects left out of one part of the frame: the main view (Quality.occlusion, src/render/occlusion.ts) or the sun's
// shadow pass (Quality.shadowCull, src/render/lighting: casters whose shadow cannot fall in the view).
//
// three builds the main pass's list before it draws the shadow maps (WebGLRenderer.render: the scene is projected into
// the lists, then shadowMap.render, then the lists are drawn). So:
// - before the frame's render, the main view's hidden objects are made invisible;
// - as the shadow pass starts (the lighting's cascade hook calls `shadows(true)` as each cascade starts), they are
//   visible again, so they still cast, and the casters the pass can skip are made invisible;
// - when it ends (`shadows(false)`), those casters are visible again and the main view's hidden ones invisible;
// - after the frame everything is as it was, for the reflection probe, the picker and the rest.
// An object something else had hidden is left as it was. Cost: a few hundred flag writes a frame, nothing allocated.
import { Sphere, Vector4 } from 'three';
import type * as THREE from 'three';
import { drawn } from '../core/scene';

/** names of what in the scene is the city's own: left out of a picture taken inside a building of what is inside it */
export const CITY_NAMES = /^(chunk_|roads_|decals_|detail_|landmark|hero|walls_|struct|veg|fallen_|drains_|drainmask_|hedge|cables_|track_|train|rparts_|wire_|debris_|props|trade|sealife_|terrain|sky|sea|surfpatch|signals|power_|masts|aerials|adstands|wastebins|acunits|rooftanks|balconies|gates|wall spikes|shopgates|flags|river|fountains|drawn_|boats|rock shelves|grass|railside|life|river_life)/;

export class MainCull {
  /** what the main view leaves out at the next frame (the occlusion's answer) */
  readonly hidden = new Set<THREE.Object3D>();
  /** what stands in the scene for its shadow alone: never in the main view (src/render/grid) */
  readonly castOnly = new Set<THREE.Object3D>();
  /** what the shadow pass leaves out (casters whose shadow cannot reach the view) */
  readonly shadowSkip = new Set<THREE.Object3D>();
  /** the objects made invisible for the main view this frame, and for the shadow pass, to give back */
  private readonly applied: THREE.Object3D[] = [];
  /** the eye is where nothing of the city can be seen (src/mall/city.ts): the scene's children by these names are left out, and the sun's shadows with them */
  sealed = false;
  /** the eye is in there and the ground outside cannot be seen, though the sky can: what lies on the ground is left out (`ground`), the shadows are drawn as ever */
  indoors = false;
  /** in there with a way out in the picture: where it is (left, foot, right, head, of 1), and whose picture; the terrain is drawn nowhere else in it (`cut`) */
  way: Float32Array | null = null;
  eye: THREE.Camera | null = null;
  /** and what stands no higher than the roofs it is looked out over: left out with it */
  readonly under = new Set<THREE.Object3D>();
  /** where in the picture anything of the open air is (left, foot, right, head, of 1; empty: nowhere): what of the city lies wholly outside it is left out, and the sky there is not
   *  worked out (src/sky/volumetricSky.ts). null: everywhere (30 Dec 2026, High at the mall's main door: the sky alone was 4 ms of 14, none of it on the screen) */
  air: Float32Array | null = null;
  /** and what lies past the building the eye is in: over an open court only above its walls' heads (`air` has the court itself too). null: as `air` */
  past: Float32Array | null = null;
  /** names of what stands in the building's own open air, that `air` is for: all else of the city goes by `past` */
  own: RegExp | null = null;
  /** where in it the sun can fall on anything, the same way: only what casts there is in the shadow maps, and they are not drawn at all where it is empty (src/render/lighting) */
  sunlit: Float32Array | null = null;
  private readonly planes = [new Vector4(), new Vector4(), new Vector4(), new Vector4()];
  private readonly planesPast = [new Vector4(), new Vector4(), new Vector4(), new Vector4()];
  private readonly planesWay = [new Vector4(), new Vector4(), new Vector4(), new Vector4()];
  private readonly ball = new Sphere();
  private drawing = false;
  ground: RegExp | null = null;
  city: RegExp | null = null;
  scene: THREE.Scene | null = null;
  /** 1 of the city, 2 on the ground as well, 4 the building's own */
  private readonly known = new WeakMap<THREE.Object3D, number>();
  private n = 0;
  private readonly skipped: THREE.Object3D[] = [];
  private s = 0;
  private inShadow = false;

  /** before the frame's render, `camera` its eye. With the core's list on (Quality.seen) the scene's places are worked out here, once, so every box is where its thing is drawn */
  begin(scene?: THREE.Scene, camera?: THREE.Camera): void {
    this.n = 0;
    this.s = 0;
    this.inShadow = false;
    this.drawing = true;
    if (drawn.on && scene && camera) {
      if (scene.matrixWorldAutoUpdate) { scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; this.placed = scene; }
      camera.updateMatrixWorld(); drawn.keep(); drawn.look(camera, this.leave);
    }
    for (const o of this.hidden) {
      if (!o.visible) continue;
      o.visible = false;
      this.applied[this.n++] = o;
    }
    const air = this.sealed ? null : this.air, none = air !== null && air.length === 0;
    const past = this.past ?? air, gone = past !== null && past.length === 0, way = this.way;
    if (air && !none && this.eye) { this.window(air, this.eye); if (past && !gone) this.window(past, this.eye, this.planesPast); if (way) this.window(way, this.eye, this.planesWay); }
    if (this.indoors) for (const o of this.under) { if (!o.visible) continue; o.visible = false; this.applied[this.n++] = o; }
    if ((this.sealed || this.indoors || air) && this.scene && this.city) for (const o of this.scene.children) {
      if (!o.visible) continue;
      let k = this.known.get(o);
      // (a group with no name of its own goes by what is in it: the terrain's; one still empty is asked again)
      if (k === undefined) { const name = o.name || o.children.find((c) => c.name)?.name; if (!name) continue; k = (this.city.test(name) ? 1 : 0) | (this.ground?.test(name) ? 2 : 0) | (this.own?.test(name) ? 4 : 0); this.known.set(o, k); }
      if (k & (this.sealed || none ? 1 : this.indoors ? 2 : 0) || (gone && k & 1 && !(k & 4))) { o.visible = false; this.applied[this.n++] = o; }
      else if (air && k & 1) this.outside(o, k & 4 ? this.planes : k & 2 && way ? this.planesWay : this.planesPast);
    }
    for (const o of this.castOnly) {
      if (!o.visible) continue;
      o.visible = false;
      this.applied[this.n++] = o;
    }
  }

  private readonly leave = (o: THREE.Object3D): void => { o.visible = false; this.applied[this.n++] = o; };
  private placed: THREE.Scene | null = null;

  /** the four sides of the part of the picture the open air is in, in the world, facing in */
  window(r: Float32Array, eye: THREE.Camera, planes = this.planes, wider = 0): void {
    const e = eye.projectionMatrix.elements, w = eye.matrixWorld.elements, P = planes;
    // (a side through the eye: x_ndc >= l is e0 x + e8 z >= -l z in the eye's axes)
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1, at = r[i] * 2 - 1 - s * wider, x = i & 1 ? 0 : s * e[0], y = i & 1 ? s * e[5] : 0, z = s * ((i & 1 ? e[9] : e[8]) + at), l = Math.hypot(x, y, z) || 1;
      const nx = (w[0] * x + w[4] * y + w[8] * z) / l, ny = (w[1] * x + w[5] * y + w[9] * z) / l, nz = (w[2] * x + w[6] * y + w[10] * z) / l;
      P[i].set(nx, ny, nz, -(nx * w[12] + ny * w[13] + nz * w[14]));
    }
  }
  /** the eye is indoors and nothing of the open air is in the picture */
  get blind(): boolean { return this.sealed || this.air?.length === 0; }
  /** where in the picture (-1 to 1: left, foot, right, head) the open air is (or what lies past the building, or the ground there), `pad` wider all round, into `into`; false where that is all of it, or nowhere (what is drawn is told by
   *  `begin`). For the systems that choose what they draw themselves from the camera's own view: grass, trees, terrain. It is the last frame's: `pad` covers the turn since */
  outlook(pad: number, into: Float32Array, of: 'air' | 'past' | 'ground' = 'air'): boolean {
    const a = this.sealed || !this.air ? null : of === 'ground' && this.way ? this.way : of === 'air' ? this.air : this.past ?? this.air; if (!a || a.length < 4) return false;
    for (let i = 0; i < 4; i++) into[i] = a[i] * 2 - 1 + (i < 2 ? -pad : pad);
    return into[0] > -1 || into[1] > -1 || into[2] < 1 || into[3] < 1;
  }
  /** a projection (`wide`: the camera's own or a wider one with the same eye) narrowed to that part of the picture of `own`; sides that lie past the picture's edge are left as they are */
  narrow(wide: THREE.Matrix4, own: THREE.Matrix4, r: Float32Array): void {
    const e = wide.elements, kx = e[0] / own.elements[0], ky = e[5] / own.elements[5];
    const l = r[0] > -1 ? Math.max(-1, r[0] * kx) : -1, b = r[1] > -1 ? Math.max(-1, r[1] * ky) : -1, t = r[2] < 1 ? Math.min(1, r[2] * kx) : 1, h = r[3] < 1 ? Math.min(1, r[3] * ky) : 1;
    const w = Math.max(1e-3, (t - l) / 2), v = Math.max(1e-3, (h - b) / 2), x = (l + t) / 2, y = (b + h) / 2;
    for (let i = 0; i < 16; i += 4) { e[i] = (e[i] - x * e[i + 3]) / w; e[i + 1] = (e[i + 1] - y * e[i + 3]) / v; }
  }
  /** a thing of the city, or what is in it, that lies wholly outside that part: left out. One that keeps no bounds is drawn as ever */
  private outside(o: THREE.Object3D, planes: readonly Vector4[]): void {
    if (!o.visible) return;
    const m = o as THREE.InstancedMesh; let b: THREE.Sphere | null = null;
    if (m.isMesh && m.frustumCulled) b = m.isInstancedMesh || (m as unknown as { boundingSphere?: THREE.Sphere }).boundingSphere ? m.boundingSphere : m.geometry.boundingSphere;
    if (b && b.radius >= 0) {
      const s = this.ball.copy(b).applyMatrix4(m.matrixWorld), c = s.center;
      for (const p of planes) if (p.x * c.x + p.y * c.y + p.z * c.z + p.w < -s.radius) { if (!o.children.length) { o.visible = false; this.applied[this.n++] = o; return; } break; }
    }
    const l = o.children; for (let i = 0; i < l.length; i++) this.outside(l[i], planes);
  }

  /** the casters left out of each cascade besides (whose shadow there nobody sees: src/core/scene shade), as the frame has them; null: none */
  unshaded: readonly THREE.Object3D[][] | null = null;
  /** small casters: under a texel past the second cascade, so in no farther one (src/render/lighting) */
  readonly small = new Set<THREE.Object3D>();
  private readonly off: THREE.Object3D[] = [];
  private o = 0;
  private back(): void { for (let i = 0; i < this.o; i++) this.off[i].visible = true; this.o = 0; }

  /** the shadow pass starts a cascade (its number), or has ended (-1) */
  shadows(cascade: number): void {
    const on = cascade >= 0; this.back();
    if (on !== this.inShadow) this.turn(on);
    if (cascade > 1) for (const o of this.small) { if (!o.visible || o.children.length) continue; o.visible = false; this.off[this.o++] = o; }
    if (on && this.unshaded) for (const o of this.unshaded[cascade] ?? []) { if (!o.visible) continue; o.visible = false; this.off[this.o++] = o; }
  }
  private turn(on: boolean): void {
    this.inShadow = on;
    if (on) {
      for (let i = 0; i < this.n; i++) this.applied[i].visible = true;
      for (const o of this.shadowSkip) {
        if (!o.visible) continue;
        o.visible = false;
        this.skipped[this.s++] = o;
      }
    } else {
      for (let i = 0; i < this.s; i++) this.skipped[i].visible = true;
      this.s = 0;
      for (let i = 0; i < this.n; i++) this.applied[i].visible = false;
    }
  }

  /** a mesh of the ground is about to be drawn, or has been (its onBeforeRender, onAfterRender): kept to the way out */
  cut(renderer: THREE.WebGLRenderer, camera: THREE.Camera, on: boolean): void {
    const w = this.way; if (!w || !this.drawing || camera !== this.eye) return;
    if (!on) { renderer.state.setScissorTest(false); return; }
    const v = renderer.getCurrentViewport(this.port), x = Math.floor(v.x + w[0] * v.z) - 1, y = Math.floor(v.y + w[1] * v.w) - 1;
    renderer.state.scissor(this.box.set(x, y, Math.ceil(v.x + w[2] * v.z) + 1 - x, Math.ceil(v.y + w[3] * v.w) + 1 - y)); renderer.state.setScissorTest(true);
  }
  private readonly port = new Vector4();
  private readonly box = new Vector4();

  /** after the frame's render: everything as it was */
  end(): void {
    this.drawing = false; this.back(); this.unshaded = null;
    if (this.placed) { this.placed.matrixWorldAutoUpdate = true; this.placed = null; }
    for (let i = 0; i < this.s; i++) this.skipped[i].visible = true;
    for (let i = 0; i < this.n; i++) this.applied[i].visible = true;
    this.n = 0;
    this.s = 0;
    this.inShadow = false;
  }

  /** objects left out of the main view at the last frame */
  get count(): number { return drawn.on ? drawn.last.out : this.hidden.size; }
}

/** the one the frame uses: the occlusion fills `hidden`, the lighting `shadowSkip`; main.ts and the lighting call the rest */
export const mainCull = new MainCull();
