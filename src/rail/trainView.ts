// A train from outside, for its driver and its passengers: from behind, or the cinematic camera (wasm/accra-cine through accra-train's TrainView; what is here hands over places and hands).
// The camera key goes round as it does in everything that is driven: one's own eyes, from behind, cinematic.
import * as THREE from 'three';
import * as K from '../wasm/train/accra_train.js';
import { floats } from './pesaDesk';

export const SEEN = ['', 'From behind', 'Cinematic view'] as const;
/** the two cars coupled, nose to nose (m), and how far over the rails their middle is */
const LONG = 42, MIDDLE = 2.0;

export class TrainOutside {
  /** 0 one's own eyes, 1 from behind, 2 cinematic */ mode: 0 | 1 | 2 = 0;
  private core: K.TrainView | null = null; private round = 0; private up = 0; private idle = 9; private zoom = 0; private held = false; private readonly lands: { at(x: number, y: number): number };
  /** `ground`: how high it is at a place, as far as the page knows */
  constructor(private readonly canvas: HTMLCanvasElement, ground: (x: number, y: number) => number) {
    this.lands = { at: ground };
    canvas.addEventListener('pointerdown', this.down); addEventListener('pointerup', this.let); addEventListener('blur', this.let); addEventListener('pointermove', this.move); canvas.addEventListener('wheel', this.wheel, { passive: false });
  }
  private readonly down = (): void => { this.held = this.mode > 0; };
  private readonly let = (): void => { this.held = false; };
  private readonly move = (e: PointerEvent): void => { if (this.mode !== 1 || (!this.held && document.pointerLockElement !== this.canvas)) return; this.round += e.movementX * 0.0045; this.up = Math.max(-1.1, Math.min(0.33, this.up - e.movementY * 0.0035)); this.idle = 0; };
  private readonly wheel = (e: WheelEvent): void => { if (!this.mode) return; e.preventDefault(); this.zoom += Math.sign(e.deltaY); };
  /** to the next view */
  next(): void { this.to(((this.mode + 1) % 3) as 0 | 1 | 2); }
  to(mode: 0 | 1 | 2): void { if (mode === this.mode) return; this.mode = mode; this.round = this.up = 0; this.held = false; this.core?.reset(); }
  /** once a frame: the camera put there. `nose`: the matrix of the car that goes first (x to its nose); `speed`: m/s, that way */
  step(dt: number, cam: THREE.PerspectiveCamera, nose: THREE.Matrix4, speed: number): void {
    const c = (this.core ??= new K.TrainView()), m = nose.elements; this.idle += dt; if (this.idle > 2.5 && Math.abs(speed) > 1) { const e = Math.exp(-dt * 2); this.round *= e; this.up *= e; }
    c.step(this.mode === 2, this.lands as never, m[12], m[13] + MIDDLE, m[14], m[0], m[1], m[2], speed, LONG, this.round, this.up, this.zoom, Math.min(dt, 0.1)); this.zoom = 0;
    const v = floats(c.view_ptr(), 17); cam.matrix.fromArray(v); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); if (Math.abs(cam.fov - v[16]) > 0.01) { cam.fov = v[16]; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  dispose(): void { const c = this.canvas; c.removeEventListener('pointerdown', this.down); removeEventListener('pointerup', this.let); removeEventListener('blur', this.let); removeEventListener('pointermove', this.move); c.removeEventListener('wheel', this.wheel); this.core?.free(); this.core = null; }
}
