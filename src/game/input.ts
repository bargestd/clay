// The player's input as the game's actions: keyboard, mouse (pointer lock for looking) and gamepad, written into the
// game's input block once a frame (src/game/shared.ts). Keys as GTA V has them on a PC where the game's own keys allow:
//   W A S D / arrows   move; on the road throttle, brake (and reverse), steer
//   Space              jump (from all fours, stand up); on the road the handbrake
//   Shift              sprint
//   Ctrl               down on all fours to crawl, or back up
//   F                  get in or out of a vehicle
//   E                  horn          H   headlights        C   camera        R   reset (vehicle upright)
//   Q                  road rage: at whoever is in front (a shove when they are close enough); at the wheel, the horn
//                      and an arm out
//   B                  (dev) drop a box and a ball where the camera looks      X   (dev) shove
//   1, 2               (dev) a car, an okada where the camera looks, and you at its wheel
//   3                  (dev) you on foot where the camera looks (then F gets into the nearest vehicle)
// N, P, L, V and T stay the page's (night, perf, labels, drivers, editor).
//
// Cost: event handlers set numbers; per frame a dozen stores and, with a gamepad connected, one getGamepads() read.
import { BTN, IN, IN_LEN } from './shared';

const KEYS: Record<string, number> = {
  Space: BTN.jump, KeyF: BTN.use, KeyE: BTN.horn, KeyH: BTN.lights, KeyC: BTN.camera, KeyR: BTN.reset, KeyQ: BTN.rage,
  ShiftLeft: BTN.sprint, ShiftRight: BTN.sprint, ControlLeft: BTN.crouch, KeyB: BTN.drop, KeyX: BTN.shove,
  Digit1: BTN.spawnCar, Digit2: BTN.spawnBike, Digit3: BTN.spawnFoot,
};

/** gamepad buttons (standard mapping: A, B, X, Y, LB, RB) as actions */
const PAD = [BTN.jump, BTN.use, BTN.rage, BTN.camera, 0, BTN.horn] as const;

export class GameInput {
  /** what the worker reads: axes and buttons as they are now */
  readonly axes = new Float32Array(IN_LEN);
  held = 0;
  /** accumulated since the last take(): presses, look (radians), wheel steps */
  pressed = 0;
  lookX = 0;
  lookY = 0;
  zoom = 0;
  private readonly keys = new Set<string>();
  private pads = 0;
  enabled = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.isContentEditable)) return;
      if (e.repeat) return;
      this.keys.add(e.code);
      const b = KEYS[e.code];
      if (b) { this.held |= b; this.pressed |= b; }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    // (a release is heard first, before the page's own handlers can stop it on the way: a key the game missed letting
    // go of would drive on by itself)
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const b = KEYS[e.code];
      if (b) this.held &= ~b;
    }, true);
    addEventListener('blur', () => { this.keys.clear(); this.held = 0; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys.clear(); this.held = 0; } });
    canvas.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== canvas) return;
      this.lookX += e.movementX * 0.0025;
      this.lookY -= e.movementY * 0.0025;
    });
    canvas.addEventListener('wheel', (e) => { if (this.enabled) this.zoom += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('gamepadconnected', () => this.pads++);
    addEventListener('gamepaddisconnected', () => (this.pads = Math.max(0, this.pads - 1)));
  }

  /** ask for pointer lock (a click on the canvas while playing) */
  lock(): void {
    // (an embedded page may not lock the pointer: the mouse then looks round only while it is locked elsewhere)
    if (document.pointerLockElement !== this.canvas) (this.canvas.requestPointerLock?.() as Promise<void> | undefined)?.catch?.(() => {});
  }

  /** the axes from the keys and the gamepad; call once a frame before the input is handed over */
  poll(dt: number): void {
    const k = this.keys, a = this.axes;
    const fwd = +(k.has('KeyW') || k.has('ArrowUp')), back = +(k.has('KeyS') || k.has('ArrowDown'));
    const left = +(k.has('KeyA') || k.has('ArrowLeft')), right = +(k.has('KeyD') || k.has('ArrowRight'));
    let mx = right - left, my = fwd - back, thr = fwd, brk = back, steer = right - left, hand = +k.has('Space');
    if (this.pads) {
      const p = navigator.getGamepads?.()[0];
      if (p) {
        const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
        const lx = dz(p.axes[0] ?? 0), ly = dz(p.axes[1] ?? 0), rx = dz(p.axes[2] ?? 0), ry = dz(p.axes[3] ?? 0);
        if (lx || ly) { mx = lx; my = -ly; steer = lx; }
        thr = Math.max(thr, p.buttons[7]?.value ?? 0);
        brk = Math.max(brk, p.buttons[6]?.value ?? 0);
        hand = Math.max(hand, +(p.buttons[2]?.pressed ?? 0));
        this.lookX += rx * 2.5 * dt;
        this.lookY -= ry * 2.0 * dt;
        for (let i = 0; i < PAD.length; i++) {
          const b = PAD[i];
          if (!b) continue;
          const on = p.buttons[i]?.pressed ?? false;
          if (on && !(this.padHeld & b)) this.pressed |= b;
          this.padHeld = on ? this.padHeld | b : this.padHeld & ~b;
        }
      }
    }
    a[IN.moveX] = mx; a[IN.moveY] = my;
    a[IN.throttle] = thr; a[IN.brake] = brk; a[IN.steer] = steer; a[IN.handbrake] = hand;
  }
  private padHeld = 0;

  get buttons(): number { return this.held | this.padHeld; }

  /** what accumulated since the last call, and start again */
  take(): void {
    this.pressed = 0; this.lookX = 0; this.lookY = 0; this.zoom = 0;
  }
}
