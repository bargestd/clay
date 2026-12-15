// The model editor's window: a studio of its own (a renderer on the window's canvas, a camera that turns about the
// model, a floor grid a metre and ten metres to the square), where a model is seen alone in its own coordinates.
// Materials here show a finish's colour, how rough and how metallic it is, glass as glass; what the finishes look like
// in the game (render, tile, brick drawn by the game's materials on the game's light) is seen by editing in the game
// (src/editor/model/world.ts), which draws the same objects with the game's materials.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CarMesh } from '../carMesh';
import type { Doc, Obj } from './doc';
import type { Placer, StageView } from './stage';

/** a material whose colour, roughness and metal come from the vertices' aCol and aPbr (the game's attributes) */
function studioMaterial(kind: 0 | 1 | 2): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, metalness: 0, envMapIntensity: 0.9 });
  if (kind === 1) { m.transparent = true; m.opacity = 0.86; }
  if (kind === 2) { m.transparent = true; m.opacity = 0.32; m.depthWrite = false; }
  m.customProgramCacheKey = () => `model-studio-${kind}`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol; attribute vec4 aPbr; varying vec3 vACol; varying vec3 vAPbr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvACol = aCol.rgb; vAPbr = vec3(aPbr.xy, aCol.a * 255.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vACol; varying vec3 vAPbr;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = pow(vACol, vec3(2.2));')
      .replace('#include <roughnessmap_fragment>', kind === 0 ? '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vAPbr.x, 0.05, 1.0);' : '#include <roughnessmap_fragment>\nroughnessFactor = 0.07;')
      .replace('#include <metalnessmap_fragment>', kind === 0 ? '#include <metalnessmap_fragment>\nmetalnessFactor = vAPbr.y;' : `#include <metalnessmap_fragment>\nmetalnessFactor = ${kind === 1 ? '0.85' : '0.1'};`)
      // (a lamp's finish, 48: lit)
      .replace('#include <emissivemap_fragment>', kind === 0 ? '#include <emissivemap_fragment>\nif (abs(vAPbr.z - 48.0) < 0.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;' : '#include <emissivemap_fragment>');
  };
  return m;
}

const compose = (t: ArrayLike<number> | null, r: ArrayLike<number> | null, s: ArrayLike<number> | null, i: number, out: THREE.Matrix4): THREE.Matrix4 =>
  out.compose(
    t ? _p.set(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]) : _p.set(0, 0, 0),
    r ? _q.set(r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]) : _q.identity(),
    s ? _s.set(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]) : _s.set(1, 1, 1));
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4();

/** an instanced object's matrices in the model's frame: its node's place times each instance's */
export function instanceMatrices(o: Obj): Float32Array {
  const n = o.inst?.count ?? 0, out = new Float32Array(n * 16);
  _a.fromArray(o.world as number[]);
  for (let i = 0; i < n; i++) _b.multiplyMatrices(_a, compose(o.inst!.t, o.inst!.r, o.inst!.s, i, _b)).toArray(out, i * 16);
  return out;
}

/** the model in its own coordinates */
export const studioPlacer: Placer = {
  moved: new THREE.Matrix4(),
  begin(_doc: Doc) { /* nothing the whole model decides */ },
  place(_o: Obj, m: CarMesh) { return { pos: m.pos, uv: null }; },
  frame(_o: Obj, out: THREE.Matrix4) { return out.identity(); },
  instances(o: Obj) { return o.inst ? { matrices: instanceMatrices(o), count: o.inst.count, at: new THREE.Vector3() } : null; },
};

export type LookKey = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home';

export class Studio implements StageView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.05, 4000);
  readonly scene = new THREE.Scene();
  readonly overlay: THREE.Object3D = this.scene;
  readonly dom: HTMLElement;
  readonly occlude = false;
  readonly names: [string, string, string] = ['m_solid_', 'm_glass_', 'm_clear_'];
  private readonly mats: [THREE.Material, THREE.Material, THREE.Material] = [studioMaterial(0), studioMaterial(1), studioMaterial(2)];
  private readonly env: THREE.WebGLRenderTarget;
  private grid: THREE.Object3D | null = null;
  private dirty = true;
  private raf = 0;
  private w = 1; private h = 1;
  /** the camera: round `target`, `dist` away, turned `yaw` (0: from the south, looking north) and tilted `pitch` */
  yaw = 0.7; pitch = 0.42; dist = 60;
  readonly target = new THREE.Vector3();
  /** how much of the picture the floating panels cover at the left and the right (px): the model is framed between */
  inset = { l: 0, r: 0 };
  /** called after each frame is drawn (the window's marks follow the camera) */
  onDraw: (() => void) | null = null;
  private home0 = { yaw: 0.7, pitch: 0.42, dist: 60, target: new THREE.Vector3() };

  readonly canvas: HTMLCanvasElement;

  /** a canvas of its own in `box` (taken out again, its context let go, when the studio is done with: a window opened
   *  and shut many times holds no contexts) */
  constructor(box: HTMLElement) {
    const canvas = this.canvas = document.createElement('canvas');
    box.prepend(canvas);
    this.dom = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.03);
    pm.dispose();
    this.scene.environment = this.env.texture;
    this.scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x6b6257, 0.55));
    const sun = new THREE.DirectionalLight(0xfff3e0, 2.1);
    sun.position.set(0.5, 0.9, 0.35);
    this.scene.add(sun);
    const tick = () => { this.raf = requestAnimationFrame(tick); if (this.dirty) this.draw(); };
    this.raf = requestAnimationFrame(tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.mats.forEach((m) => m.dispose());
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  size(): { w: number; h: number } { return { w: this.w, h: this.h }; }
  materials(): [THREE.Material, THREE.Material, THREE.Material] { return this.mats; }
  redraw(): void { this.dirty = true; }

  /** the floor grid for a model `r` metres across: a metre to the square close in, ten further out */
  setGrid(r: number, y = 0): void {
    if (this.grid) { this.scene.remove(this.grid); this.grid.traverse((o) => { const l = o as THREE.LineSegments; l.geometry?.dispose(); (l.material as THREE.Material | undefined)?.dispose(); }); }
    const g = new THREE.Group(), big = Math.max(20, Math.ceil((r * 1.15) / 10) * 10);
    const ten = new THREE.GridHelper(big * 2, (big * 2) / 10, 0x8a8f98, 0x6c7079);
    for (const m of [ten.material].flat()) { m.transparent = true; m.opacity = 0.42; m.depthWrite = false; }
    g.add(ten);
    if (big <= 80) {
      const one = new THREE.GridHelper(big * 2, big * 2, 0x6c7079, 0x565a62);
      for (const m of [one.material].flat()) { m.transparent = true; m.opacity = 0.2; m.depthWrite = false; }
      g.add(one);
    }
    g.position.y = y - 0.002;
    g.renderOrder = -5;
    this.grid = g;
    this.scene.add(g);
    this.redraw();
  }

  /** the camera set to see box `b` whole, from where it stands (or from its first place) */
  frame(b: THREE.Box3, home = false): void {
    if (b.isEmpty()) return;
    const sph = b.getBoundingSphere(new THREE.Sphere());
    this.target.copy(sph.center);
    const room = Math.max(120, this.w - this.inset.l - this.inset.r), fovY = THREE.MathUtils.degToRad(this.camera.fov);
    const fovX = 2 * Math.atan(Math.tan(fovY / 2) * (room / Math.max(1, this.h)));
    // (a box's sphere is wider than the box is seen: a model fills the room at three quarters of it)
    this.dist = Math.max(0.5, (sph.radius * 0.74) / Math.sin(Math.min(fovX, fovY) / 2));
    if (home) { this.yaw = 0.7; this.pitch = 0.42; }
    // (and back until the box's corners are inside the room: a box seen from its corner, a cube most, fills more than
    // its sphere's three quarters; a new model's first box opened in the studio overran the view, 15 Dec 2026)
    const p = new THREE.Vector3(), xs = [b.min.x, b.max.x], ys = [b.min.y, b.max.y], zs = [b.min.z, b.max.z];
    const lim = 0.9 * Math.min(1, room / Math.max(1, this.w));
    for (let i = 0; i < 6; i++) {
      this.place();
      let m = 0;
      for (const x of xs) for (const y of ys) for (const z of zs) {
        p.set(x, y, z).project(this.camera);
        m = Math.max(m, Math.abs(p.x) / lim, Math.abs(p.y) / 0.9);
      }
      if (m <= 1.01) break;
      this.dist *= Math.min(3, m);
    }
    if (home) this.home0 = { yaw: this.yaw, pitch: this.pitch, dist: this.dist, target: this.target.clone() };
    this.redraw();
  }
  home(): void { this.yaw = this.home0.yaw; this.pitch = this.home0.pitch; this.dist = this.home0.dist; this.target.copy(this.home0.target); this.redraw(); }

  orbit(dx: number, dy: number): void {
    this.yaw -= dx * 0.006;
    this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch + dy * 0.006));
    this.redraw();
  }
  /** the picture slid by (`dx`, `dy`) px: what was under the pointer stays under it */
  pan(dx: number, dy: number): void {
    const k = (2 * this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.max(1, this.h);
    this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    this.redraw();
  }
  /** nearer (`f` < 1) or further, towards the point of the scene `at` where one is given */
  zoom(f: number, at?: THREE.Vector3 | null): void {
    const d = Math.max(0.15, Math.min(6000, this.dist * f));
    if (at) this.target.lerp(at, 1 - d / this.dist);
    this.dist = d;
    this.redraw();
  }
  /** looking along an axis (the view gizmo's ends), or home */
  look(key: LookKey): void {
    if (key === 'home') { this.home(); return; }
    const to: Record<Exclude<LookKey, 'home'>, [number, number]> = { 'x+': [Math.PI / 2, 0], 'x-': [-Math.PI / 2, 0], 'y+': [this.yaw, 1.52], 'y-': [this.yaw, -1.52], 'z+': [0, 0], 'z-': [Math.PI, 0] };
    [this.yaw, this.pitch] = to[key];
    this.redraw();
  }

  private place(): void {
    const cp = Math.cos(this.pitch);
    this.camera.position.set(this.target.x + this.dist * cp * Math.sin(this.yaw), this.target.y + this.dist * Math.sin(this.pitch), this.target.z + this.dist * cp * Math.cos(this.yaw));
    this.camera.lookAt(this.target);
    this.camera.near = Math.max(0.02, this.dist / 400);
    this.camera.far = Math.max(500, this.dist * 30);
    this.camera.aspect = this.w / Math.max(1, this.h);
    const shift = (this.inset.l - this.inset.r) / 2;
    if (Math.abs(shift) > 0.5) this.camera.setViewOffset(this.w, this.h, -shift, 0, this.w, this.h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
  }

  /** the camera where its numbers have it now (what is asked of the picture between frames sees it there) */
  settle(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(r.width)); this.h = Math.max(1, Math.round(r.height));
    this.place();
  }

  draw(): void {
    this.dirty = false;
    const r = this.canvas.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w !== this.w || h !== this.h || this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); }
    this.place();
    this.renderer.render(this.scene, this.camera);
    this.onDraw?.();
  }
}
