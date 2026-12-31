// Orbital mouse / touch navigation (works alongside the keyboard flying in FreeCamera).
//   left drag              orbit around the 3D point under the cursor (yaw + tilt)
//   right drag, Shift+drag pan: grab the ground and drag it
//   wheel / trackpad       zoom towards the point under the cursor
//   Alt+drag, middle drag  look around in place
//   double-click           fly to the clicked point
//   touch: one finger pans, two fingers pinch-zoom, twist to rotate, drag up/down together to tilt
// The editor's camera tools (src/editor: orbit, pan, fly, zoom) change what a plain left drag does: `leftDrag`. Its
// Pan tool pans in the plane of the screen (the camera moves right, left, up and down, never nearer: up into the sky
// as well), keeping the point pressed under the pointer; its Zoom tool is Clay's scrubby zoom (zoomGesture.ts): the
// distance to the point pressed divided by e^((right - up) pixels x speed / 200), from where the press began.
import * as THREE from 'three';
import { viewRect } from '../ui/viewport';
import type { Picker } from '../render/picker';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { FreeCamera } from './freecam';

type Mode = 'none' | 'orbit' | 'pan' | 'screen' | 'look' | 'zoom';
/** what a plain left drag does */
export type LeftDrag = 'orbit' | 'pan' | 'look' | 'zoom';

const ORBIT_SPEED = 0.005;   // rad per pixel
const LOOK_SPEED = 0.0032, TOUCH_LOOK = 1.7;   // (a phone is narrow: across it is a good third of a turn)
export const MIN_PITCH = -1.55, MAX_PITCH = 0.3;
const MIN_CLEARANCE = 1.7;   // metres above ground we never go below (standing eye level)

export class MouseNav {
  private mode: Mode = 'none';
  private pointerId = -1;
  private last = { x: 0, y: 0 };
  private readonly pivot = new THREE.Vector3();
  private readonly grab = new THREE.Vector3();
  private panY = 0;
  private readonly touches = new Map<number, { x: number; y: number }>();
  private gesture: { d: number; a: number; my: number } | null = null;
  private zoomCache: { x: number; y: number; t: number; p: THREE.Vector3 } | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndc = new THREE.Vector2();
  enabled = true;
  /** a plain left drag: orbit (the default), or the editor's pan, look (its fly camera) or zoom tool */
  leftDrag: LeftDrag = 'orbit';
  /** one finger: pans, or looks round where a stick does the moving (an exported game: src/player/shell.ts) */
  touchDrag: 'pan' | 'look' = 'pan';
  /** whether a drag shows its own cursor (move, grabbing…); the editor turns it off while a tool is armed, which keeps
   *  the tool's cursor through a press and a drag */
  cursors = true;
  /** the zoom tool's speed (Clay's, 0.25 to 4) */
  zoomSpeed = 1;
  /** a screen pan or a scrub in progress: where it began */
  private readonly from = { x: 0, y: 0, C: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), k: 0 };

  constructor(private readonly cam: FreeCamera, private readonly canvas: HTMLCanvasElement, private readonly picker: Picker,
    private readonly terrain: TerrainSampler) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    canvas.addEventListener('dblclick', (e) => this.flyToPoint(e.clientX, e.clientY));
  }

  private get camera(): THREE.PerspectiveCamera { return this.cam.camera; }

  // ------------------------------------------------------------------ pointer
  private down(e: PointerEvent): void {
    if (!this.enabled) return;
    this.cam.cancelFlight();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic / already-released pointers */ }
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.startTouch();
      return;
    }
    if (this.mode !== 'none') return;
    this.pointerId = e.pointerId;
    this.last = { x: e.clientX, y: e.clientY };
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) this.startPan(e.clientX, e.clientY);
    else if (e.button === 1 || (e.button === 0 && (e.altKey || e.metaKey || e.ctrlKey))) this.mode = 'look';
    else if (e.button === 0 && this.leftDrag === 'pan') this.startScreenPan(e.clientX, e.clientY);
    else if (e.button === 0 && this.leftDrag === 'look') this.mode = 'look';
    else if (e.button === 0 && this.leftDrag === 'zoom') this.startScrub(e.clientX, e.clientY);
    else if (e.button === 0) this.startOrbit(e.clientX, e.clientY);
    const m = this.mode as Mode;   // set inside startPan/startOrbit, which TS narrowing can't see
    if (this.cursors) this.canvas.style.cursor = m === 'pan' || m === 'screen' ? 'grabbing' : m === 'orbit' ? 'move' : m === 'zoom' ? 'zoom-in' : 'crosshair';
  }

  private move(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      if (!this.touches.has(e.pointerId)) return;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.moveTouch();
      return;
    }
    if (e.pointerId !== this.pointerId || this.mode === 'none') return;
    const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
    this.last = { x: e.clientX, y: e.clientY };
    if (this.mode === 'orbit') this.orbit(dx, dy);
    else if (this.mode === 'pan') this.movePan(e.clientX, e.clientY);
    else if (this.mode === 'screen') this.moveScreenPan(e.clientX, e.clientY);
    // the zoom tool: drag up or right to go in, down or left to come out, towards the point first pressed
    else if (this.mode === 'zoom') this.moveScrub(e.clientX, e.clientY);
    else if (this.mode === 'look') this.look(dx, dy);
  }
  private look(dx: number, dy: number): void {
    this.cam.yaw -= dx * LOOK_SPEED;
    this.cam.pitch = Math.max(MIN_PITCH, Math.min(1.2, this.cam.pitch - dy * LOOK_SPEED));
    this.cam.applyRotation();
  }

  private up(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      this.touches.delete(e.pointerId);
      this.gesture = null;
      this.startTouch();
      return;
    }
    if (e.pointerId !== this.pointerId) return;
    this.mode = 'none';
    this.pointerId = -1;
    this.canvas.style.cursor = '';
  }

  // ------------------------------------------------------------------ orbit
  private startOrbit(x: number, y: number): void {
    this.pivot.copy(this.pick(x, y));
    this.mode = 'orbit';
  }

  /** the orbit drag's turn about `pivot` by a drag of (dx, dy) pixels, for the editor's view gizmo
   *  (src/editor/ui/ViewGizmo.tsx) */
  orbitAbout(pivot: THREE.Vector3, dx: number, dy: number): void {
    this.pivot.copy(pivot);
    this.orbit(dx, dy);
  }

  /** Rigidly rotate the camera about the pivot: yaw about the vertical axis, tilt about the camera's right axis. */
  private orbit(dx: number, dy: number): void {
    const C = this.camera.position, P = this.pivot;
    const a = -dx * ORBIT_SPEED;
    if (a) {
      const ox = C.x - P.x, oz = C.z - P.z, c = Math.cos(a), s = Math.sin(a);
      C.x = P.x + ox * c + oz * s;
      C.z = P.z - ox * s + oz * c;
      this.cam.yaw += a;
    }
    const target = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.cam.pitch - dy * ORBIT_SPEED));
    const b = target - this.cam.pitch;
    if (b) {
      const right = new THREE.Vector3(Math.cos(this.cam.yaw), 0, -Math.sin(this.cam.yaw));
      const cand = C.clone().sub(P).applyAxisAngle(right, b).add(P);
      if (cand.y >= this.terrain.heightAt(cand.x, -cand.z) + MIN_CLEARANCE) {
        C.copy(cand);
        this.cam.pitch = target;
      }
    }
    this.cam.applyRotation();
  }

  // ------------------------------------------------------------------ pan (grab the ground)
  private startPan(x: number, y: number): void {
    this.grab.copy(this.pick(x, y));
    this.panY = this.grab.y;
    this.mode = 'pan';
  }

  private movePan(x: number, y: number): void {
    const hit = this.rayPlane(x, y, this.panY);
    if (!hit) return;
    const C = this.camera.position;
    const d = this.grab.clone().sub(hit);
    d.y = 0;
    const lim = C.distanceTo(this.grab) * 0.5 + 50;      // rays near the horizon hit very far away
    if (d.length() > lim) d.setLength(lim);
    C.add(d);
    this.clamp();
    this.cam.applyRotation();
  }

  /** the Pan tool: the point pressed, its depth in the view, and how far a pixel is there */
  private startScreenPan(x: number, y: number): void {
    const C = this.camera.position, P = this.pick(x, y), f = this.from;
    const fwd = this.camera.getWorldDirection(f.a);
    const depth = Math.max(5, P.clone().sub(C).dot(fwd));
    f.x = x; f.y = y; f.C.copy(C);
    f.k = (2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, viewRect.h);
    f.a.setFromMatrixColumn(this.camera.matrixWorld, 0);      // the view's right
    f.b.setFromMatrixColumn(this.camera.matrixWorld, 1);      // and its up
    this.mode = 'screen';
  }

  /** the camera moved in the plane of the screen by the drag since the press (the city follows the pointer) */
  private moveScreenPan(x: number, y: number): void {
    const f = this.from, C = this.camera.position;
    C.copy(f.C).addScaledVector(f.a, -(x - f.x) * f.k).addScaledVector(f.b, (y - f.y) * f.k);
    this.clamp();
    this.cam.applyRotation();
  }

  // ------------------------------------------------------------------ zoom
  /** the Zoom tool's press: the point it zooms to, and the distance from it then */
  private startScrub(x: number, y: number): void {
    const f = this.from, C = this.camera.position;
    this.pivot.copy(this.pick(x, y));
    f.x = x; f.y = y; f.C.copy(C);
    f.a.copy(C).sub(this.pivot);
    f.k = f.a.length();
    f.a.multiplyScalar(1 / Math.max(1e-3, f.k));
    this.mode = 'zoom';
  }

  /** Clay's scrub (zoomGesture.ts scrubZoomFactor): absolute from the press, so dragging back returns exactly; still
   *  inside 4 px it is a click (the editor's step), not a scrub */
  private moveScrub(x: number, y: number): void {
    const f = this.from, dx = x - f.x, dy = y - f.y;
    if (Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
    const speed = Math.min(4, Math.max(0.25, this.zoomSpeed));
    const d = Math.max(4, Math.min(30000, f.k / Math.exp(((dx - dy) * speed) / 200)));
    const C = this.camera.position;
    C.copy(this.pivot).addScaledVector(f.a, d);
    if (C.y > 9000) C.y = 9000;
    this.clamp();
    this.cam.applyRotation();
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (!this.enabled) return;
    this.cam.cancelFlight();
    let delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1);
    if (e.ctrlKey) delta *= 4;                           // trackpad pinch arrives as ctrl + small wheel deltas
    const now = performance.now();
    const zc = this.zoomCache;
    let P: THREE.Vector3;
    if (zc && Math.abs(zc.x - e.clientX) < 3 && Math.abs(zc.y - e.clientY) < 3 && now - zc.t < 600) {
      P = zc.p;
    } else {
      P = this.pick(e.clientX, e.clientY);
    }
    this.zoomCache = { x: e.clientX, y: e.clientY, t: now, p: P };
    this.zoomAround(P, Math.exp(delta * 0.0012));
  }

  /** Move the camera along the line to P: factor < 1 zooms in. P stays under the same pixel. */
  zoomAround(P: THREE.Vector3, factor: number): void {
    const C = this.camera.position;
    const off = C.clone().sub(P);
    const dist = off.length();
    if (dist < 1e-3) return;
    const nd = Math.max(4, Math.min(30000, dist * factor));
    C.copy(P).addScaledVector(off, nd / dist);
    if (C.y > 9000) C.y = 9000;
    this.clamp();
    this.cam.applyRotation();
  }

  // ------------------------------------------------------------------ double-click
  private flyToPoint(x: number, y: number): void {
    if (!this.enabled) return;
    const p = this.picker.pick(this.camera, x, y);
    if (!p) return;
    const dist = this.camera.position.distanceTo(p);
    const heading = (-this.cam.yaw * 180) / Math.PI;
    this.cam.flyTo(this.cam.viewOf(p.x, -p.z, heading, Math.min(Math.max(dist * 0.3, 40), 600), Math.min(Math.max(dist * 0.45, 60), 900)));
  }

  // ------------------------------------------------------------------ touch
  private startTouch(): void {
    const t = [...this.touches.values()];
    this.gesture = null;
    if (t.length === 1 && this.touchDrag === 'look') { this.mode = 'look'; this.last = { ...t[0] }; } else if (t.length === 1) {
      this.mode = 'pan';
      this.startPan(t[0].x, t[0].y);
    } else if (t.length >= 2) {
      const [a, b] = t;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.pivot.copy(this.pick(mx, my));
      this.gesture = { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), my };
      this.mode = 'orbit';
    } else {
      this.mode = 'none';
    }
  }

  private moveTouch(): void {
    const t = [...this.touches.values()];
    if (t.length === 1 && this.mode === 'pan') {
      this.movePan(t[0].x, t[0].y);
    } else if (t.length === 1 && this.mode === 'look') {
      this.look((t[0].x - this.last.x) * TOUCH_LOOK, (t[0].y - this.last.y) * TOUCH_LOOK); this.last = { ...t[0] };
    } else if (t.length >= 2 && this.gesture) {
      const [a, b] = t;
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
      const g = this.gesture;
      if (d > 10 && g.d > 10) this.zoomAround(this.pivot, g.d / d);
      let da = ang - g.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const dmy = my - g.my;
      // twist rotates; a parallel vertical drag tilts (only when the fingers aren't pinching or twisting much)
      this.orbit(-da / ORBIT_SPEED, Math.abs(d - g.d) < 6 && Math.abs(da) < 0.03 ? dmy : 0);
      this.gesture = { d, a: ang, my };
    }
  }

  // ------------------------------------------------------------------ helpers
  /** Point under the cursor: GPU depth pick, else the ground plane, else a point 500 m along the ray. */
  private pick(x: number, y: number): THREE.Vector3 {
    const p = this.picker.pick(this.camera, x, y);
    if (p) return p;
    const C = this.camera.position;
    const g = Math.max(this.terrain.heightAt(C.x, -C.z), 0);
    return this.rayPlane(x, y, g) ?? this.rayAt(x, y, 500);
  }

  private setRay(x: number, y: number): void {
    this.ndc.set(((x - viewRect.x) / viewRect.w) * 2 - 1, -((y - viewRect.y) / viewRect.h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
  }

  private rayPlane(x: number, y: number, h: number): THREE.Vector3 | null {
    this.setRay(x, y);
    this.plane.constant = -h;
    const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!hit || hit.distanceTo(this.camera.position) > 60000) return null;
    return hit;
  }

  private rayAt(x: number, y: number, dist: number): THREE.Vector3 {
    this.setRay(x, y);
    return this.ray.ray.at(dist, new THREE.Vector3());
  }

  private clamp(): void {
    const C = this.camera.position;
    C.y = Math.max(C.y, this.terrain.heightAt(C.x, -C.z) + MIN_CLEARANCE);
  }
}
