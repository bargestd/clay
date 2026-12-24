// HumanStage: the Adam window's viewport (ui-spec.md §2): the person (HumanFigure, src/human/figure.ts, the
// library's) in a room of its own, drawn with three.js the way Clay draws its editor previews (one renderer per
// window, drawn on demand from the window's loop). The person was this class's own until 6 Dec 2026; it is the
// figure now, and the stage the window round it:
// - Lighting: Studio (key, fill, rim, a room environment) or Game (the sun at an hour of the day over Accra);
//   L + drag turns the key light or the sun about the body.
// - Camera: left-drag orbits, right- or middle-drag pans, the wheel zooms toward the pointer; framings Face, Body,
//   Far, Hands, Feet, eased over 0.35 s; lenses 35, 50, 85 and 100 mm (full-frame equivalents).
// - Tools (Head mode): a tool takes a press on the picture before the camera does, and sees the pointer's ray as it
//   moves; its handles live in `overlay`, drawn over the body.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HumanFigure } from '../../human/figure';
export { EXPR_GLSL, EXPR_MAX, HumanFigure, eyeMatrix, type Look, type PartsShown, type StagePose } from '../../human/figure';

/** a Head-mode tool on the picture: `down` takes the press (the camera doesn't) when it returns true */
export interface StageTool {
  down(e: PointerEvent, ray: THREE.Ray): boolean;
  move(e: PointerEvent, ray: THREE.Ray): void;
  up(): void;
  /** the pointer over the picture with no button down (null: it left) */
  hover?(ray: THREE.Ray | null, e?: PointerEvent): void;
}

/** the view gizmo's keys (Clay's ViewGizmo): along an axis, or home */
export type AxisKey = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home';
export type Framing = 'face' | 'body' | 'far' | 'hands' | 'feet';
export type Lens = 35 | 50 | 85 | 100;
export type Lighting = 'studio' | 'game';
export const FRAMINGS: readonly Framing[] = ['face', 'body', 'far', 'hands', 'feet'];
export const LENSES: readonly Lens[] = [35, 50, 85, 100];

const EASE_S = 0.35;

interface View { target: THREE.Vector3; dist: number; yaw: number; pitch: number }

/** vertical field of view (degrees) of a full-frame lens */
export const lensFov = (mm: number) => (2 * Math.atan(12 / mm) * 180) / Math.PI;

export class HumanStage extends HumanFigure {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(lensFov(50), 1, 0.02, 100);
  /** Head mode's tool, and its handles (drawn over the body) */
  tool: StageTool | null = null;
  /** a panel's tool over the mode's while it is set (the Hair panel's hairline points, hair/hairlineNodes.ts): the
   *  picture's pointer goes to it first */
  get panelTool(): StageTool | null { return this._panelTool; }
  set panelTool(t: StageTool | null) {
    const was = !!this._panelTool;
    this._panelTool = t;
    if (was !== !!t) this.onPanelTool?.(!!t);
  }
  private _panelTool: StageTool | null = null;
  /** told when a panel's tool comes or goes (the window puts the age slider away meanwhile: AgeSlider.tsx) */
  onPanelTool: ((on: boolean) => void) | null = null;
  private get pointerTool(): StageTool | null { return this._panelTool ?? this.tool; }
  private toolDrag = false;
  readonly overlay = new THREE.Group();
  /** where the hand is while the body is posed (Rig, Pose, Anim: the poser's), for the Hands framing; null: the
   *  mesh's own hand, as it stands unposed */
  handAt: (() => THREE.Vector3 | null) | null = null;
  /** the camera's distance from what it looks at (m) */
  get viewDist(): number { return this.view.dist; }
  private readonly key = new THREE.DirectionalLight(0xfff1e0, 2.4);
  private readonly fill = new THREE.DirectionalLight(0xdfe8ff, 0.7);
  private readonly rim = new THREE.DirectionalLight(0xffffff, 1.4);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.6);
  private readonly sky = new THREE.HemisphereLight(0xcfe0ff, 0x8a7a66, 0.6);
  private readonly floor: THREE.Mesh;
  private studioEnv: THREE.Texture;
  private _lighting: Lighting = 'studio';
  private _hour = 14;
  private _lens: Lens = 50;
  /** the key light's (or sun's) turn about the body, radians */
  lightTurn = 0.6;
  private view: View = { target: new THREE.Vector3(0, 0.9, 0), dist: 4, yaw: 0, pitch: 0.05 };
  private from: View | null = null;
  private to: View | null = null;
  private easeT = 0;
  /** the framing kept through the panels' changes (Eyes mode's close framing is the stage's own) */
  private framing: Framing | 'eyes' = 'body';
  /** the room the window's panels and bars leave over the picture (px from the stage's edges): the framings fit it and
   *  the camera's view is offset to centre it (as the People window's stage does) */
  private inset = { l: 0, r: 0, t: 0, b: 0 };
  private size = { w: 1, h: 1 };

  constructor(readonly canvas: HTMLCanvasElement) {
    super();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = true;
    // (PCF: three 0.186 has dropped PCFSoftShadowMap, and warned at every stage it was asked for)
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.studioEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environment = this.studioEnv;
    this.scene.environmentIntensity = 0.35;

    this.overlay.renderOrder = 10;
    this.scene.add(this.root, this.overlay);


    for (const l of [this.key, this.sun]) {
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.02;
      l.shadow.camera.near = 0.5;
      l.shadow.camera.far = 20;
    }
    this.fitShadows();
    this.scene.add(this.key, this.fill, this.rim, this.sun, this.sky);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.95 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.floor.name = 'floor';
    this.scene.add(this.floor);
    this.applyLighting();
  }


  /** the floor at 0 posed (the shoes stand on it) or under the shoes at rest, a millimetre lower: their soles on it,
   *  not through it */
  protected override placeFloor(): void {
    const y = this.posedNow ? 0 : Math.min(0, (this.outfitLow ?? 0) - 0.001);
    if (this.floor.position.y === y) return;
    this.floor.position.y = y;
    this.fitShadows();
    this.needsDraw = true;
  }

  /** The shadow's box about the body (each shadow-casting light's orthographic camera is centred on its target, the
   *  body's middle). It reached 0.3 m below the middle: the legs' shadow was cut off at the knees whenever the light
   *  stood higher than the body (Kobina, 28 Nov 2026: "a part of the leg shadow is cut off"). Now half the body's
   *  height each way and room for the arms raised or out, a hat, a heel and the floor under the shoes: 2048 texels over
   *  about 3.2 m, 1.6 mm a texel */
  private fitShadows(): void {
    const h = this.bounds.height, up = h * 0.5 + 0.75, down = h * 0.5 + 0.3 - Math.min(0, this.floor?.position.y ?? 0), side = Math.max(1.2, h * 0.5 + 0.45);
    for (const l of [this.key, this.sun]) {
      const c = l.shadow.camera;
      if (c.top === up && c.bottom === -down && c.right === side) continue;
      Object.assign(c, { left: -side, right: side, top: up, bottom: -down });
      c.updateProjectionMatrix();
    }
  }

  /** the ray under a pointer event */
  rayAt(e: { clientX: number; clientY: number }): THREE.Ray {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(ndc, this.camera);
    return ray.ray;
  }

  /** a point's place on the canvas (css px from its top left), for the tools' screen-space handles */
  toScreen(p: THREE.Vector3): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight };
  }

  protected override newTopology(): void { this.setHighlight(null); }

  /** Blend's hover: a face region's triangles over the skin */
  private highlight: THREE.Mesh | null = null;
  /** Blend's hover: these body triangles (an index into the body's vertices) drawn tinted over the skin; null: none */
  override setHighlight(index: Uint32Array | null): void {
    if (this.highlight) { this.overlay.remove(this.highlight); this.highlight.geometry.dispose(); (this.highlight.material as THREE.Material).dispose(); this.highlight = null; }
    if (index && this.geo) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', this.geo.attributes.position);
      g.setIndex(new THREE.BufferAttribute(index, 1));
      const m = new THREE.MeshBasicMaterial({ color: 0xff7a2f, transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.highlight = new THREE.Mesh(g, m);
      this.highlight.frustumCulled = false;
      this.highlight.renderOrder = 9;
      this.overlay.add(this.highlight);
    }
    this.needsDraw = true;
  }

  /** the section view: the skin's left half cut away (x > 0), the inside drawn, to show the teeth and tongue */
  get section(): boolean { return this._section; }
  set section(on: boolean) {
    if (on === this._section) return;
    this._section = on;
    this.renderer.localClippingEnabled = on;
    this.applyMaterials();
  }

  /** the panels' and bars' cover over the picture (px), and the framing again */
  setInset(i: { l: number; r: number; t: number; b: number }): void {
    if (i.l === this.inset.l && i.r === this.inset.r && i.t === this.inset.t && i.b === this.inset.b) return;
    this.inset = { ...i };
    this.applyOffset();
    this.frame();
  }

  private applyOffset(): void {
    const { w, h } = this.size, i = this.inset;
    if (i.l || i.r || i.t || i.b) this.camera.setViewOffset(w, h, (i.r - i.l) / 2, (i.b - i.t) / 2, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.needsDraw = true;
  }

  /** the view a framing asks for: the box to fit in the room between the panels and where to look from */
  /** the distance at which h (m) high and w wide fill the room the panels leave (rh / ch of the picture's height,
   *  at its aspect) */
  private fit(h: number, w: number): number {
    const half = (lensFov(this._lens) * Math.PI) / 360;
    const { w: cw, h: ch } = this.size, i = this.inset;
    const rw = Math.max(60, cw - i.l - i.r), rh = Math.max(60, ch - i.t - i.b);
    return (Math.max(h, w / Math.max(rw / rh, 0.2)) / 2 / Math.tan(half) / (rh / ch)) * 1.08;
  }

  private viewFor(f: Framing | 'eyes', yaw = this.view.yaw, pitch = 0.05): View {
    const { height: H, neckY, hand, feetW } = this.bounds;
    const fit = (h: number, w: number) => this.fit(h, w);
    switch (f) {
      case 'eyes': return { target: this.eyesMiddle() ?? new THREE.Vector3(0, H - 0.06 * H, 0.06), dist: fit(0.05, 0.1), yaw: 0, pitch: 0.02 };
      case 'face': {
        const h = (H - neckY) * 1.25;
        return { target: new THREE.Vector3(0, (H + neckY) / 2 - 0.02 * H, 0.02 * H), dist: fit(h, h * 0.8), yaw, pitch };
      }
      case 'hands':
        return { target: this.handAt?.() ?? hand.clone(), dist: fit(0.16 * H, 0.16 * H), yaw, pitch };
      case 'feet':
        return { target: new THREE.Vector3(0, 0.05 * H, 0.03 * H), dist: fit(0.16 * H, feetW * 1.3), yaw, pitch: 0.25 };
      case 'far':
        return { target: new THREE.Vector3(0, 0.5 * H, 0), dist: fit(2.4 * H, 2.4 * H), yaw, pitch };
      default:
        return { target: new THREE.Vector3(0, 0.5 * H, 0), dist: fit(1.12 * H, 0.6 * H), yaw, pitch };
    }
  }

  /** frame `f`, eased (0.35 s); `now` jumps */
  frame(f: Framing | 'eyes' = this.framing, now = false): void {
    this.framing = f;
    this.easeTo(this.viewFor(f), now);
  }

  /** the body `px` pixels tall on the screen, from the front: where the game draws a level (Levels' "At its size") */
  frameAt(px: number): void {
    const H = this.bounds.height, half = (lensFov(this._lens) * Math.PI) / 360;
    this.easeTo({ ...this.viewFor('body'), dist: (H / (2 * Math.tan(half))) * (this.canvas.height / Math.max(1, px)) }, false);
  }

  /** Eyes mode: the eyes framed close, from the front (10 cm across), kept through the panels' changes */
  frameEyes(): void { this.frame('eyes'); }

  /** the view gizmo's drag: round the body, as a left drag in the view */
  orbitBy(dx: number, dy: number): void {
    const h = Math.max(1, this.canvas.clientHeight);
    this.from = this.to = null;
    this.view.yaw -= (dx / h) * 3;
    this.view.pitch = Math.max(-1.5, Math.min(1.5, this.view.pitch + (dy / h) * 3));
    this.needsDraw = true;
  }

  /** the view gizmo's click: look along an axis (the body faces +z, its left hand is +x), eased; home frames the body */
  lookFrom(key: AxisKey): void {
    if (key === 'home') { this.reset(); return; }
    // (from where a framing under way is going, so a click during its ease keeps the framing)
    const v = this.to ?? this.view;
    const want = key === 'x+' ? Math.PI / 2 : key === 'x-' ? -Math.PI / 2 : key === 'z-' ? Math.PI : key === 'z+' ? 0 : v.yaw;
    const yaw = v.yaw + Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw));
    const pitch = key === 'y+' ? 1.5 : key === 'y-' ? -1.5 : 0.05;
    this.easeTo({ ...v, target: v.target.clone(), yaw, pitch }, false);
  }

  /** Home: the body from the front */
  reset(): void {
    this.framing = 'body';
    this.easeTo(this.viewFor('body', 0, 0.05), false);
  }

  private easeTo(v: View, now: boolean): void {
    if (now) { this.view = v; this.from = this.to = null; this.needsDraw = true; return; }
    this.from = { ...this.view, target: this.view.target.clone() };
    this.to = v;
    this.easeT = 0;
    this.needsDraw = true;
  }

  get lighting(): Lighting { return this._lighting; }
  set lighting(l: Lighting) { this._lighting = l; this.applyLighting(); }
  get hour(): number { return this._hour; }
  set hour(h: number) { this._hour = h; this.applyLighting(); }
  get lens(): Lens { return this._lens; }
  set lens(mm: Lens) {
    // keep what fills the frame: the distance scales with the focal length
    const k = mm / this._lens;
    this._lens = mm;
    this.camera.fov = lensFov(mm);
    this.camera.updateProjectionMatrix();
    this.view.dist *= k;
    if (this.to) this.to.dist *= k;
    this.needsDraw = true;
  }
  /** the last frame's triangles and draw calls: the body, its parts, the outfit, the hair and the floor, the shadow
   *  pass's with them (Kobina, 28 Nov 2026: the status bar's count was the body's alone) */
  frameDrawn = { triangles: 0, calls: 0 };
  private applyLighting(): void {
    const studio = this._lighting === 'studio';
    for (const l of [this.key, this.fill, this.rim]) l.visible = studio;
    this.sun.visible = this.sky.visible = !studio;
    // (in the game's light the room's environment stands in for the sky's bounce, dimmer: a front under a high sun is
    // lit by the sky as on the street, not black)
    this.scene.environment = this.studioEnv;
    this.scene.environmentIntensity = studio ? 0.35 : 0.22;
    this.scene.background = new THREE.Color(studio ? 0x2b2926 : this.skyColour());
    this.placeLights();
    this.needsDraw = true;
  }

  /** the sky's colour at the hour: night blue, dawn and dusk amber, day pale blue */
  private skyColour(): number {
    const e = this.sunElevation();
    if (e < -0.1) return 0x0e1424;
    if (e < 0.2) return 0xd9a173;
    return 0xa9c4e2;
  }

  /** the sun's elevation (radians) at the hour, Accra: rises at 6, sets at 18, nearly overhead at noon */
  private sunElevation(): number {
    return Math.sin(((this._hour - 6) / 12) * Math.PI) * 1.35;
  }

  protected override placeLights(): void {
    const t = this.lightTurn;
    const around = (r: number, y: number, a: number) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    this.key.position.copy(around(4, 3.2, t));
    this.fill.position.copy(around(4, 1.6, t - 1.9));
    this.rim.position.copy(around(4, 2.6, t + Math.PI));
    const e = this.sunElevation();
    this.sun.position.copy(around(6 * Math.cos(Math.max(e, 0.05)), 6 * Math.sin(Math.max(e, 0.05)), t));
    this.sun.intensity = e > 0 ? 2.6 * Math.min(1, e * 2.5) : 0.05;
    this.sun.color.set(e < 0.25 ? 0xffb37a : 0xfff4e6);
    this.sky.intensity = e > 0 ? 1.1 : 0.15;
    for (const l of [this.key, this.fill, this.rim, this.sun]) l.target.position.set(0, this.bounds.height * 0.5, 0);
    for (const l of [this.key, this.fill, this.rim, this.sun]) l.target.updateMatrixWorld();
    this.fitShadows();
    // his hair shading's three lights (toward each, linear colour × intensity) and its ambient: the studio's key, fill and
    // rim under the room's light (his own defaults' ambient), or the sun under the sky
    const studio = this._lighting === 'studio';
    const lit = (studio ? [this.key, this.fill, this.rim] : [this.sun]);
    const amb = studio ? 0.6 : this.sky.intensity * 0.55;
    this.lightHair(lit,
      studio ? new THREE.Color(0.42, 0.425, 0.435).multiplyScalar(amb) : this.sky.color.clone().multiplyScalar(amb),
      studio ? new THREE.Color(0.12, 0.11, 0.1).multiplyScalar(amb) : this.sky.groundColor.clone().multiplyScalar(amb));
  }

  // ---- the pointer
  private drag0: { x: number; y: number; button: number; light: boolean; view: View; turn: number } | null = null;
  /** L held (the window tracks the key): a drag turns the light */
  lightKey = false;
  /** the Pan tool: the left button pans too */
  leftPans = false;

  pointerDown(e: PointerEvent): void {
    const tool = this.pointerTool;
    if (tool && e.button === 0 && !this.lightKey && !this.leftPans && tool.down(e, this.rayAt(e))) {
      this.toolDrag = true;
      this.needsDraw = true;
      return;
    }
    this.drag0 = { x: e.clientX, y: e.clientY, button: this.leftPans && e.button === 0 ? 2 : e.button, light: this.lightKey, view: { ...this.view, target: this.view.target.clone() }, turn: this.lightTurn };
    this.from = this.to = null;
  }

  pointerMove(e: PointerEvent): boolean {
    if (this.toolDrag) { this.pointerTool?.move(e, this.rayAt(e)); this.needsDraw = true; return true; }
    const d = this.drag0;
    if (!d) { this.pointerTool?.hover?.(this.rayAt(e), e); return false; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    const h = Math.max(1, this.canvas.clientHeight);
    if (d.light) {
      this.lightTurn = d.turn + (dx / h) * 3;
      this.placeLights();
    } else if (d.button === 0) {
      this.view.yaw = d.view.yaw - (dx / h) * 3;
      this.view.pitch = Math.max(-1.2, Math.min(1.2, d.view.pitch + (dy / h) * 3));
    } else {
      // pan in the view plane, at the target's depth
      const s = (2 * d.view.dist * Math.tan((this.camera.fov * Math.PI) / 360)) / h;
      const right = new THREE.Vector3(Math.cos(this.view.yaw), 0, -Math.sin(this.view.yaw));
      const up = new THREE.Vector3(0, 1, 0);
      this.view.target.copy(d.view.target).addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
    }
    this.needsDraw = true;
    return true;
  }

  pointerUp(): boolean {
    if (this.toolDrag) { this.toolDrag = false; this.pointerTool?.up(); this.needsDraw = true; return true; }
    const moved = this.drag0 !== null;
    this.drag0 = null;
    return moved;
  }

  /** the wheel: toward the point under the pointer */
  wheel(e: WheelEvent): void {
    const k = Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0016);
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), this.view.target);
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
    const dist = Math.max(0.08, Math.min(30, this.view.dist * k));
    if (hit) this.view.target.lerp(hit, 1 - dist / this.view.dist);
    this.view.dist = dist;
    this.from = this.to = null;
    this.needsDraw = true;
  }

  /** draw on the next call even if nothing moved */
  invalidate(): void { this.needsDraw = true; }

  /** draw if anything moved; `dt` in seconds. True when it drew */
  draw(w: number, h: number, dt: number): boolean {
    const pr = Math.min(2, window.devicePixelRatio || 1);
    if (this.renderer.getPixelRatio() !== pr) { this.renderer.setPixelRatio(pr); this.needsDraw = true; }
    // (the stage's own size, not the renderer's: a canvas made at its size, as the presets' is, has the renderer's
    // already, and the framing would never be fitted to it)
    if (this.size.w !== w || this.size.h !== h) {
      const first = this.size.w <= 1;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.size = { w, h };
      this.applyOffset();
      // (the first size the picture has: the framing fitted to it)
      if (first && !this.drag0) this.frame(this.framing, true);
    }
    if (this.from && this.to) {
      this.easeT = Math.min(1, this.easeT + dt / EASE_S);
      const t = this.easeT * this.easeT * (3 - 2 * this.easeT);
      this.view = {
        target: this.from.target.clone().lerp(this.to.target, t),
        dist: this.from.dist + (this.to.dist - this.from.dist) * t,
        yaw: this.from.yaw + (this.to.yaw - this.from.yaw) * t,
        pitch: this.from.pitch + (this.to.pitch - this.from.pitch) * t,
      };
      if (this.easeT >= 1) this.from = this.to = null;
      this.needsDraw = true;
    }
    if (this.update(dt)) this.needsDraw = true;
    if (!this.needsDraw) return false;
    const v = this.view;
    this.camera.position.set(
      v.target.x + Math.sin(v.yaw) * Math.cos(v.pitch) * v.dist,
      v.target.y + Math.sin(v.pitch) * v.dist,
      v.target.z + Math.cos(v.yaw) * Math.cos(v.pitch) * v.dist,
    );
    this.camera.lookAt(v.target);
    this.beforeRender(this.camera);
    this.renderer.render(this.scene, this.camera);
    // (what the frame drew: every mesh, the shadow pass's with them, as the GPU was given them)
    const inf = this.renderer.info.render;
    this.frameDrawn = { triangles: inf.triangles, calls: inf.calls };
    this.afterRender();
    if (this.setAt) {
      this.latencyMs.push(performance.now() - this.setAt);
      if (this.latencyMs.length > 600) this.latencyMs.shift();
      this.setAt = 0;
    }
    this.needsDraw = false;
    return true;
  }

  override dispose(): void {
    this.setHighlight(null);
    super.dispose();
    this.studioEnv.dispose();
    this.renderer.dispose();
  }
}
