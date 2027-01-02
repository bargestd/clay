// The picture shaken by what happens: a crash, a blast, a hard landing, an area that is set to shake (Quality.cameraShake; docs/game/kit.md).
// One for a page (`shaking`), whatever camera draws it: whoever has a knock to tell of says how hard (0 .. 1) and, for one that is somewhere,
// how far off; the page calls `frame` once, after its camera is where it is to be. The shake itself is Rust (wasm/clay-camera). The gamepad
// shakes with it (src/core/pad.ts). The player turns it off in Settings; whoever asks their computer for less motion has it off to begin with.
//
// The camera is only turned, after it was set for this frame: every camera here is set anew each frame, so nothing has to be put back.
//
// Cost: 27 KB fetched once. A frame: nothing shakes, one call that returns at once (under 1 us); while it does, that call and a turn. At 0
// it is never fetched.
import { Euler, Quaternion, type PerspectiveCamera } from 'three';
import { quiet, rumble } from '../core/pad';
import { defineSetting, setting } from '../game/kit/settings';
import { packShakes, type ShakeEvent, type ShakesRec } from './shakeKinds';
import type { Shake } from '../wasm/camera/clay_camera.js';

const less = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
defineSetting({ key: 'camera.shake', label: 'Camera shake', doc: 'the picture shakes with crashes, blasts and hard landings', kind: 'switch', def: less ? 0 : 1 });

class Shaking {
  private s: Shake | null = null;
  private memory: WebAssembly.Memory | null = null;
  private out = new Float32Array(0);
  private strength = 0;
  private stood = false;
  /** pictures it was given so far: whoever lends a hand sees whether the page does it itself */
  given = 0;
  private readonly e = new Euler(0, 0, 0, 'YXZ');
  private readonly q = new Quaternion();

  /** Quality.cameraShake: how much of it (1 as designed, 0 none at all). Fetched with the first blow (`kick`), or at once by `start` */
  allow(strength: number): void { this.strength = strength; }
  async start(strength = this.strength): Promise<void> {
    this.strength = strength;
    if (!(strength > 0) || this.s) return;
    await (this.coming ??= import('../wasm/camera/clay_camera.js').then(async (m) => { this.memory = (await m.default()).memory; this.s = new m.Shake(); this.s.kinds(packShakes(this.rec).numbers); }));
  }
  private coming: Promise<void> | null = null;
  private rec: ShakesRec | undefined;
  private at = new Map<string, number>();
  private heldBy = 0;
  /** the kinds the game has (world.json `shakes`), now and whenever they are changed in the editor */
  kinds(r: ShakesRec | undefined): void { this.rec = r; const p = packShakes(r); this.at = p.at; this.s?.hold(this.heldBy, 0); this.s?.kinds(p.numbers); }
  /** a kind by its id or its name; 0: the plain one */
  private of(kind?: string): number { return kind ? this.at.get(kind) ?? this.at.get(Object.entries(this.rec?.kinds ?? {}).find(([, k]) => k.name === kind)?.[0] ?? '') ?? 0 : 0; }
  /** what an event sets off: a kind's number, or -1: the game has it do nothing */
  private on(e: ShakeEvent): number { const k = this.rec?.on?.[e]; return k === 'none' ? -1 : this.of(k); }

  /** a blow from a script, a graph or a button, whether or not anything shook before; `kind`: which of the game's, by its id or name */
  kick(strength: number, kind?: string): void { if (!Number.isFinite(strength)) throw new Error(`how hard to shake has to be a number from 0 to 1, not ${strength}`); void this.start().then(() => this.s?.add(this.of(kind), Math.min(1, Math.max(0, strength)))); }
  /** a blow (0 .. 1) on top of what shakes already; with `far`, so many metres off: whole beside it, a quarter at `reach` */
  add(strength: number, far = 0, reach = 15, by: ShakeEvent = 'knock'): void { const k = this.on(by); if (k < 0) return; if (far > 0) this.s?.near(k, strength, far, reach); else this.s?.add(k, strength); }
  /** a blow told of for as long as it lasts, which is one blow however often */
  least(strength: number): void { const k = this.on('knock'); if (strength > 0 && k >= 0) this.s?.least(k, strength); }
  /** shaken all the while by this much, until told 0 */
  hold(strength: number): void { const k = this.on('area'); if (this.heldBy !== k) { this.s?.hold(Math.max(0, this.heldBy), 0); this.heldBy = Math.max(0, k); } if (k >= 0) this.s?.hold(k, strength); }
  get level(): number { return this.s?.level() ?? 0; }

  /** once a frame, after the camera is set. `dt` 0: the game stands still, and so does the picture */
  frame(camera: PerspectiveCamera, dt: number): void {
    const s = this.s;
    this.given++;
    if (!s) return;
    if (dt <= 0) { if (!this.stood) { this.stood = true; quiet(); } return; }
    this.stood = false;
    if (!s.step(dt)) return;
    if (this.out.buffer !== this.memory!.buffer) this.out = new Float32Array(this.memory!.buffer, s.out(), 5);
    const o = this.out, k = this.strength;
    if (setting('camera.shake')) {
      camera.quaternion.multiply(this.q.setFromEuler(this.e.set(o[1] * k, o[0] * k, o[2] * k)));
      camera.updateMatrixWorld();
    }
    rumble(o[3], o[4]);
  }
}
export const shaking = new Shaking();
