// Keyboard flying (WASD/arrows, E/Q or Space/C up/down, Shift boost, +/- speed), on-screen touch buttons, bookmark views
// and the fly-to tween. Mouse and touch navigation (orbit, pan, zoom, look) lives in MouseNav. M1 adds the aircraft
// cameras (chase, cockpit, flyby) and walk mode.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { Bounds } from '../geo/frame';
import { padInHand } from '../core/pad';
import { boundPad, defineKeys, isDown, isKey } from '../game/kit/keys';

const FLY = 'Free camera', free = (id: string, label: string, pad: number, ...keys: string[]) => ({ id: `free.${id}`, label, group: FLY, where: 'free', keys, pad });
defineKeys([free('forward', 'Forward', -1, 'KeyW', 'ArrowUp'), free('back', 'Back', -1, 'KeyS', 'ArrowDown'), free('left', 'Left', -1, 'KeyA', 'ArrowLeft'), free('right', 'Right', -1, 'KeyD', 'ArrowRight'),
  free('up', 'Up', 7, 'KeyE', 'Space'), free('down', 'Down', 6, 'KeyQ', 'KeyC'), free('fast', 'Faster while held', 10, 'ShiftLeft', 'ShiftRight'), free('quicker', 'Speed up', -1, 'Equal', 'NumpadAdd'), free('slower', 'Speed down', -1, 'Minus', 'NumpadSubtract')], true);
/** the buttons on the screen by the key each is named after in the page */
const TOUCH: Record<string, string> = { KeyW: 'free.forward', KeyS: 'free.back', KeyA: 'free.left', KeyD: 'free.right', KeyE: 'free.up', Space: 'free.up', KeyQ: 'free.down', KeyC: 'free.down' };

export interface View { x: number; y: number; z: number; yaw: number; pitch: number }

/** lowest camera height above the ground: standing eye level */
export const EYE = 1.7;
/** and for a picture: a camera held near the ground */
const LOW = 0.3;

export class FreeCamera {
  yaw = 0;
  pitch = -0.2;
  /** user multiplier on the altitude-scaled fly speed (+/- keys) */
  speedScale = 1;
  boost = false;
  slow = false;
  enabled = true;
  /** a stick under a thumb (src/player/shell.ts): to the right and forward, -1 to 1 */
  readonly stick = { x: 0, y: 0 };
  readonly velocity = new THREE.Vector3();
  private readonly keys = new Set<string>();
  /** what the buttons on the screen do, held: the actions, whatever keys those have */
  private readonly touched = new Set<string>();
  private drag: { id: number; x: number; y: number } | null = null;
  private flight: { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; pitch0: number; pitch1: number; t: number; dur: number } | null = null;
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  onKey: (code: string, shift: boolean, again: boolean) => void = () => {};
  /** the editor is open: S and E are its tools (scale, smooth), so the camera flies back on X and up on Space only */
  editorKeys = false;

  constructor(readonly camera: THREE.PerspectiveCamera, private readonly terrain: TerrainSampler, private readonly limits: Bounds) {
    camera.rotation.order = 'YXZ';
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      this.keys.add(e.code);
      if (isKey(e.code, 'free.quicker')) this.speedScale = Math.min(8, this.speedScale * 1.25);
      if (isKey(e.code, 'free.slower')) this.speedScale = Math.max(0.125, this.speedScale / 1.25);
      this.onKey(e.code, e.shiftKey, e.repeat);
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    // (no gamepad is asked after until the browser says there is one)
    addEventListener('gamepadconnected', () => { this.pads = true; });
  }
  private pads = false;
  /** tilted to one side (rad): photo mode's (./photo.ts) */
  roll = 0;
  /** no farther than r from here, and slowly, whatever the height: photo mode's */
  leash: { x: number; y: number; z: number; r: number } | null = null;
  /** a key that somebody heard before the camera did, for it; its release it hears itself */
  press(code: string): void { this.keys.add(code); }
  /** nothing is held any more */
  letGo(): void { this.keys.clear(); this.touched.clear(); }
  /** the gamepad's sticks: the left one moves, the right one looks; up, down and faster are its buttons (`free.*`) */
  private gamepad(s: number, dt: number): void {
    const p = this.pads && !this.editorKeys ? padInHand() : null;
    if (!p) return;
    const ax = (i: number): number => { const v = p.axes[i] ?? 0; return Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85; }, b = (id: string): number => p.buttons[boundPad(id)]?.value ?? 0;
    const q = this.camera.position, m = b('free.fast') > 0.5 ? s * 5 : s;
    q.addScaledVector(this.fwd, -ax(1) * m).addScaledVector(this.right, ax(0) * m); q.y += (b('free.up') - b('free.down')) * m;
    this.yaw -= ax(2) * 2 * dt; this.pitch = Math.max(-1.55, Math.min(1.2, this.pitch - ax(3) * 1.5 * dt));
  }

  /** Bind the on-screen touch buttons (data-k = key code, or Boost / Slow toggles). */
  bindTouch(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      const k = btn.dataset.k ?? '';
      if (k === 'Boost' || k === 'Slow') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (k === 'Boost') { this.boost = !this.boost; this.slow = false; } else { this.slow = !this.slow; this.boost = false; }
          root.querySelector('[data-k=Boost]')?.classList.toggle('on', this.boost);
          root.querySelector('[data-k=Slow]')?.classList.toggle('on', this.slow);
        });
        return;
      }
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touched.add(TOUCH[k] ?? k); btn.setPointerCapture(e.pointerId); this.flight = null; });
      const up = () => this.touched.delete(TOUCH[k] ?? k);
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
    });
  }

  /** Camera that looks at local (x, y) along `heading` (deg, clockwise from north) from `back` metres, `agl` up. */
  viewOf(x: number, y: number, heading: number, agl: number, back: number): View {
    const h = (heading * Math.PI) / 180;
    const dx = Math.sin(h), dy = Math.cos(h);            // look direction in local x/y
    const cx = x - dx * back, cy = y - dy * back;
    const g = Math.max(this.terrain.heightAt(x, y), 0);
    const cz = Math.max(this.terrain.heightAt(cx, cy), g) + agl;
    const pitch = Math.atan2(g + Math.min(agl * 0.05, 20) - cz, back);
    return { x: cx, y: cz, z: -cy, yaw: -h, pitch };
  }

  set(v: View): void {
    this.flight = null;
    this.camera.position.set(v.x, v.y, v.z);
    this.yaw = v.yaw; this.pitch = v.pitch;
    this.apply();
  }

  flyTo(v: View): void {
    const to = new THREE.Vector3(v.x, v.y, v.z);
    let dyaw = v.yaw - this.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.flight = { from: this.camera.position.clone(), to, yaw0: this.yaw, yaw1: this.yaw + dyaw, pitch0: this.pitch, pitch1: v.pitch,
      t: 0, dur: Math.min(6, 1.5 + this.camera.position.distanceTo(to) / 2500) };
  }

  get flying(): boolean { return this.flight !== null; }

  cancelFlight(): void { this.flight = null; }

  /** Fly speed (m/s): scales with height above ground like a map, times the +/- scale and Shift/slow. */
  get flySpeed(): number {
    if (this.leash) return 4 * this.speedMult;
    const p = this.camera.position;
    const agl = p.y - this.terrain.heightAt(p.x, -p.z);
    return Math.min(Math.max(agl * 0.7, 3.5), 1400) * this.speedScale * this.speedMult;
  }

  update(dt: number): void {
    this.prev.copy(this.camera.position);
    const p = this.camera.position;
    if (this.flight) {
      const f = this.flight;
      f.t += dt / f.dur;
      const k = ease(Math.min(f.t, 1));
      p.lerpVectors(f.from, f.to, k);
      p.y += Math.sin(Math.PI * k) * Math.min(1200, f.from.distanceTo(f.to) * 0.15);
      this.yaw = f.yaw0 + (f.yaw1 - f.yaw0) * k;
      this.pitch = f.pitch0 + (f.pitch1 - f.pitch0) * k;
      if (f.t >= 1) this.flight = null;
    } else if (this.enabled) {
      this.apply();
      this.camera.getWorldDirection(this.fwd);
      this.right.crossVectors(this.fwd, THREE.Object3D.DEFAULT_UP).normalize();
      const s = this.flySpeed * dt;
      // (in the editor they are the editor's: as they came, but for the two it needs itself)
      const E = this.editorKeys, k = this.keys, on = (id: string, a: string, b: string): boolean => this.touched.has(id) || (E ? k.has(a) || k.has(b) : isDown(k, id));
      if (on('free.forward', 'KeyW', 'ArrowUp')) p.addScaledVector(this.fwd, s);
      if (on('free.back', 'KeyX', 'ArrowDown')) p.addScaledVector(this.fwd, -s);
      if (on('free.right', 'KeyD', 'ArrowRight')) p.addScaledVector(this.right, s);
      if (on('free.left', 'KeyA', 'ArrowLeft')) p.addScaledVector(this.right, -s);
      if (this.stick.x || this.stick.y) p.addScaledVector(this.fwd, s * this.stick.y).addScaledVector(this.right, s * this.stick.x);
      if (on('free.up', 'Space', 'Space')) p.y += s;
      if (on('free.down', 'KeyQ', 'KeyC')) p.y -= s;
      this.gamepad(s, dt);
    }
    const L = this.limits;
    p.x = Math.max(L[0], Math.min(L[2], p.x));
    p.z = Math.max(-L[3], Math.min(-L[1], p.z));
    if (this.leash) { const l = this.leash, x = p.x - l.x, y = p.y - l.y, z = p.z - l.z, d = Math.hypot(x, y, z); if (d > l.r) p.set(l.x + x * l.r / d, l.y + y * l.r / d, l.z + z * l.r / d); }
    p.y = Math.max(this.groundAt(p.x, -p.z) + (this.leash ? LOW : EYE), Math.min(9000, p.y));
    this.apply();
    if (dt > 0) this.velocity.subVectors(p, this.prev).divideScalar(dt);
  }

  /** whether the camera may go under the sea (main.ts: Quality.underwater, while gpuocean is the sea) */
  dive = false;

  /** the terrain surface (the rendered mesh is the same bicubic within centimetres near the camera): the camera's
   *  floor; over the sea the sea's surface, or with `dive` its bed, so it can go under the water (Kobina, 15 Oct 2026:
   *  the only place it goes below the ground's level); it never goes into the ground */
  groundAt(x: number, y: number): number {
    const f = this.indoorFloor?.(x, y) ?? NaN; if (f === f) return f;
    const h = this.terrain.heightAt(x, y), w = this.waterFloor?.(x, y) ?? NaN;
    // (inland water's surface is a floor too: there is no view from under it yet)
    return Math.max(this.dive ? h : Math.max(h, 0), w === w ? w : -Infinity);
  }

  /** the floor of a building one is in, whose floors are its own and not the ground's (src/mall/city.ts), NaN outside */
  indoorFloor: ((x: number, y: number) => number) | null = null;

  /** the surface of inland water at (x, y north), NaN where there is none (main.ts: gpuocean's inland water) */
  waterFloor: ((x: number, y: number) => number) | null = null;

  get speedMult(): number {
    const shift = (this.editorKeys ? this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') : isDown(this.keys, 'free.fast')) || this.boost;
    return (shift ? 5 : 1) * (this.slow ? 0.25 : 1);
  }

  applyRotation(): void {
    this.apply();
  }

  private apply(): void {
    this.camera.rotation.set(this.pitch, this.yaw, this.roll);
    this.camera.updateMatrixWorld();
  }
}

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
