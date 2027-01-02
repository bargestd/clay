// The player's input as the game's actions: keyboard, mouse (pointer lock for looking) and gamepad, written into the
// game's input block once a frame (src/game/shared.ts). Keys as GTA V has them on a PC where the game's own keys allow:
//   W A S D / arrows   move (on foot a jog); on the road throttle, brake (and reverse), steer
//   Space              jump (from all fours, stand up); on the road the handbrake
//   Shift              run
//   Ctrl or ⌘          walk while held (Kobina, 18 Nov 2026: "moving should be jogging now, walking when ctrl/cmd is
//                      held and running when shift is held")
//   Z                  crouch (again: up); with Shift, down on all fours to crawl or back up; standing still and held, a squat (src/game/moves.ts)
//   F                  get in or out of a vehicle
//   E                  horn; on foot, the bonnet or the boot one stands before, opened or shut (pad Y)
//   H                  headlights    C   camera: the driver's own eyes, from behind, cinematic (pad Y)       R   reset (vehicle upright)
//   Tab, Shift+Tab     the next thing in the hands, the one before (nothing, the phone, a length of wood, a baton, a handgun, a rifle: wasm/accra-phys hands.rs)
//   left mouse         a punch (a row of them, pressed again), a swing, a shot (held: the rifle goes on), a press of the phone's glass
//   right mouse        guard, held: covering up, and Space with a direction dodges; with a gun, aim; with the phone, to the ear and back
//   R                  on foot a kick; with a gun, load it          I   the phone out, only held, away          O   in which hand, or both
//   Q                  road rage: at whoever is in front (a shove when they are close enough); at the wheel, the horn
//                      and an arm out
//   B                  (dev) drop a box and a ball where the camera looks      X   dive and roll
//   1, 2               (dev) a car, an okada where the camera looks, and you at its wheel
//   3                  (dev) you on foot where the camera looks (then F gets into the nearest vehicle)
//   Y                  the fishing rod out, or away; with it the left mouse button: held it winds up, let go it casts;
//                      with the line out held it reels, and pressed as the float goes under it strikes (wasm/accra-phys rod.rs)
//   4 .. 8             (dev) a quad, a jet ski, a canoe with a paddle, one with an outboard, the fishing boat there, and you on it
// On a craft (wasm/accra-phys craft_ride.rs): W and S drive, or paddle ahead and astern; A and D steer, or sweep on that side;
// Space holds the blade in the water (a jet ski: the brake); Shift paddles harder; F lets go of the fishing boat's wheel, takes
// it again, or gets off by her side. A gamepad drives them as it does a car.
// N, P, L, V and T stay the page's (night, perf, labels, drivers, editor).
//
// ⌘ held is second best in a browser, and Ctrl is the key to walk with on a Mac:
//   - macOS does not tell a page that another key was let go while ⌘ is down. So every direction key counts as let
//     go when ⌘ is, and while ⌘ stays down a direction once pressed stays pressed.
//   - ⌘W closes the tab and a page cannot stop it. While ⌘ is down with a direction, the page asks before it is left
//     (the browser's own "Leave site?"), so walking forward does not lose the game. ⌘A, ⌘S and ⌘D are stopped here.
//   - (Ctrl with the arrow keys is macOS's Mission Control; with W A S D it is free. On Windows and Linux Ctrl+W closes
//     the tab as ⌘W does here, and is asked about the same way.)
//
// Cost: event handlers set numbers; per frame a dozen stores and, with a gamepad connected, one getGamepads() read.
import { onSetting } from './kit/settings';
import { BTN, HAND, IN, IN_LEN } from './shared';

const KEYS: Record<string, number> = {
  Space: BTN.jump, KeyF: BTN.use, KeyE: BTN.horn | BTN.lid, KeyH: BTN.lights, KeyC: BTN.camera, KeyR: BTN.reset, KeyQ: BTN.rage,
  ShiftLeft: BTN.sprint, ShiftRight: BTN.sprint, KeyZ: BTN.crouch, KeyB: BTN.drop, KeyX: BTN.shove,
  ControlLeft: BTN.walk, ControlRight: BTN.walk, MetaLeft: BTN.walk, MetaRight: BTN.walk,
  Digit1: BTN.spawnCar, Digit2: BTN.spawnBike, Digit3: BTN.spawnFoot,
  Digit4: BTN.spawnQuad, Digit5: BTN.spawnSki, Digit6: BTN.spawnPaddle, Digit7: BTN.spawnCanoe, Digit8: BTN.spawnBoat,
  KeyY: BTN.rod,
};
/** the hands' own (Tab is with Shift the one before) */
const HANDS: Record<string, number> = { KeyR: HAND.kick, KeyI: HAND.phone, KeyO: HAND.side, Tab: HAND.next };

/** the direction keys: what ⌘ or Ctrl held with them must not do in the browser, and what ⌘ let go lets go of */
const MOVES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const isMeta = (code: string) => code === 'MetaLeft' || code === 'MetaRight';

/** gamepad buttons (standard mapping: A, B, X, Y, LB, RB, then up on the pad's cross, the thirteenth) as actions: the rod out or away by the cross, cast and reeled by LB */
const PAD = [BTN.jump, BTN.use, BTN.rage, BTN.camera | BTN.lid, BTN.cast, BTN.horn, 0, 0, 0, 0, 0, 0, BTN.rod] as const;
/** and as the hands': RB strikes or fires, LB guards or aims, the right stick pressed kicks or loads, the cross's sides change what is held, its foot the phone */
const PAD_HANDS = [0, 0, 0, 0, HAND.guard, HAND.hit, 0, 0, 0, 0, 0, HAND.kick, 0, HAND.phone, HAND.back, HAND.next] as const;

export class GameInput {
  /** what the worker reads: axes and buttons as they are now */
  readonly axes = new Float32Array(IN_LEN);
  held = 0;
  /** the hands' buttons (HAND), held and pressed */
  hands = 0;
  handsPressed = 0;
  /** accumulated since the last take(): presses, look (radians), wheel steps */
  pressed = 0;
  lookX = 0;
  lookY = 0;
  zoom = 0;
  /** (the test pages hold one too) */
  readonly keys = new Set<string>();
  private pads = 0;
  enabled = false;
  /** the player's settings: how fast the view turns, and 1 or -1 up and down (src/game/kit/settings.ts) */
  private look = 1;
  private flip = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.isContentEditable)) return;
      // (a direction with ⌘ or Ctrl held is the walk, not the browser's Save, Select all or Bookmark; a repeat too)
      const combo = (e.metaKey || e.ctrlKey) && MOVES.has(e.code);
      if (combo) { e.preventDefault(); this.guard = true; }
      if (e.repeat) return;
      this.keys.add(e.code);
      const b = KEYS[e.code];
      if (b) { this.held |= b; this.pressed |= b; }
      const h = e.code === 'Tab' && e.shiftKey ? HAND.back : HANDS[e.code];
      if (h && !e.metaKey && !e.ctrlKey) { this.hands |= h; this.handsPressed |= h; }
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    // (walking with ⌘ or Ctrl and a direction: W with it closes the tab, which no page can stop, so the browser asks)
    addEventListener('beforeunload', (e) => {
      if (this.enabled && this.guard && this.held & BTN.walk) { e.preventDefault(); e.returnValue = ''; }
    });
    // (a release is heard first, before the page's own handlers can stop it on the way: a key the game missed letting
    // go of would drive on by itself)
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const b = KEYS[e.code];
      // (a button two keys hold, Ctrl and ⌘ or the two Shifts, stays held while the other is down)
      if (b && !this.other(e.code, b)) this.held &= ~b;
      this.hands &= ~(e.code === 'Tab' ? HAND.next | HAND.back : HANDS[e.code] ?? 0);
      // (macOS never said which keys were let go while ⌘ was down: the directions are let go with it)
      if (isMeta(e.code)) for (const k of MOVES) this.keys.delete(k);
      if (b === BTN.walk && !(this.held & BTN.walk)) this.guard = false;
    }, true);
    addEventListener('blur', () => { this.keys.clear(); this.held = this.hands = 0; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys.clear(); this.held = this.hands = 0; } });
    canvas.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== canvas) return;
      this.lookX += e.movementX * 0.0025 * this.look;
      this.lookY -= e.movementY * 0.0025 * this.look * this.flip;
    });
    // (the button with which the rod is cast and reeled: only while the pointer is the game's, whose first click takes it)
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || (e.button !== 0 && e.button !== 2) || document.pointerLockElement !== canvas) return;
      if (e.button === 0) { this.held |= BTN.cast; this.pressed |= BTN.cast; }
      const h = e.button === 0 ? HAND.hit : HAND.guard;
      this.hands |= h; this.handsPressed |= h;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.held &= ~BTN.cast; this.hands &= ~(e.button === 0 ? HAND.hit : e.button === 2 ? HAND.guard : 0); }, true);
    canvas.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    canvas.addEventListener('wheel', (e) => { if (this.enabled) this.zoom += Math.sign(e.deltaY); }, { passive: true });
    onSetting('look.speed', (v) => { this.look = v; });
    onSetting('look.flip', (v) => { this.flip = v ? -1 : 1; });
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
        this.lookX += rx * 2.5 * dt * this.look;
        this.lookY -= ry * 2.0 * dt * this.look * this.flip;
        for (let i = 0; i < PAD.length; i++) {
          const b = PAD[i];
          if (!b) continue;
          const on = p.buttons[i]?.pressed ?? false;
          if (on && !(this.padHeld & b)) this.pressed |= b;
          this.padHeld = on ? this.padHeld | b : this.padHeld & ~b;
        }
        for (let i = 0; i < PAD_HANDS.length; i++) {
          const b = PAD_HANDS[i];
          if (!b) continue;
          const on = p.buttons[i]?.pressed ?? false;
          if (on && !(this.padHands & b)) this.handsPressed |= b;
          this.padHands = on ? this.padHands | b : this.padHands & ~b;
        }
      }
    }
    a[IN.moveX] = mx; a[IN.moveY] = my;
    a[IN.throttle] = thr; a[IN.brake] = brk; a[IN.steer] = steer; a[IN.handbrake] = hand;
  }
  private padHeld = 0;
  private padHands = 0;
  /** a direction was pressed with ⌘ or Ctrl down since they went down: leaving the page is asked about */
  private guard = false;

  /** another key of button `b` than `code` is still down */
  private other(code: string, b: number): boolean {
    for (const k of this.keys) if (k !== code && KEYS[k] === b) return true;
    return false;
  }

  get buttons(): number { return this.held | this.padHeld; }
  get handButtons(): number { return this.hands | this.padHands; }

  /** a menu's directions on the gamepad: 1 up, 2 down, 4 yes, 8 back (src/game/kit/index.ts; with none, nothing is asked) */
  menuPad(): number {
    const p = this.pads ? navigator.getGamepads?.()[0] : null, b = p?.buttons, y = p?.axes[1] ?? 0;
    return b ? +(b[12]?.pressed || y < -0.6) | (+(b[13]?.pressed || y > 0.6) << 1) | (+!!b[0]?.pressed << 2) | (+!!b[1]?.pressed << 3) : 0;
  }

  /** what accumulated since the last call, and start again */
  take(): void {
    this.pressed = 0; this.handsPressed = 0; this.lookX = 0; this.lookY = 0; this.zoom = 0;
  }
}
