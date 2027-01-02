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
// Every one of these but the (dev) ones can be changed by the player (Settings, Keys and buttons: src/game/kit/keys.ts); above is how they come.
//
// Cost: event handlers set numbers; per frame a dozen stores and, with a gamepad connected, one getGamepads() read.
import { menuPad } from '../core/pad';
import { bound, boundPad, defineKeys, isDown, onKeys, playedWith } from './kit/keys';
import { onSetting } from './kit/settings';
import { BTN, HAND, IN, IN_LEN } from './shared';

// What can be done, and its keys and gamepad buttons (standard mapping) to begin with: the player changes them in Settings (src/game/kit/keys.ts),
// and every list below is made from what they are now. (Of Shift, Ctrl and ⌘ the right one does what the left one does, unless it was given something of its own.)
const FOOT = 'On foot', DRIVE = 'Driving', BOTH = 'On foot and driving';
defineKeys([
  { id: 'foot.forward', label: 'Forward', group: FOOT, where: 'foot', keys: ['KeyW', 'ArrowUp'] },
  { id: 'foot.back', label: 'Back', group: FOOT, where: 'foot', keys: ['KeyS', 'ArrowDown'] },
  { id: 'foot.left', label: 'Left', group: FOOT, where: 'foot', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'foot.right', label: 'Right', group: FOOT, where: 'foot', keys: ['KeyD', 'ArrowRight'] },
  { id: 'jump', label: 'Jump', group: FOOT, where: 'foot', keys: ['Space'], pad: 0 },
  { id: 'walk', label: 'Walk while held', group: FOOT, where: 'foot', keys: ['ControlLeft', 'MetaLeft'] },
  { id: 'crouch', label: 'Crouch', group: FOOT, where: 'foot', keys: ['KeyZ'] },
  { id: 'dive', label: 'Dive and roll', group: FOOT, where: 'foot', keys: ['KeyX'] },
  { id: 'lid', label: 'Open or shut a bonnet or a boot', group: FOOT, where: 'foot', keys: ['KeyE'], pad: 3 },
  { id: 'hand.next', label: 'Next thing in the hands', group: FOOT, where: 'foot', keys: ['Tab'], pad: 15 },
  { id: 'hand.back', label: 'The one before', group: FOOT, where: 'foot', keys: [], pad: 14 },
  { id: 'hit', label: 'Hit, shoot, use what is held', group: FOOT, where: 'foot', keys: ['Mouse0'], pad: 5 },
  { id: 'guard', label: 'Guard, aim', group: FOOT, where: 'foot', keys: ['Mouse2'], pad: 4 },
  { id: 'kick', label: 'Kick, load a gun', group: FOOT, where: 'foot', keys: ['KeyR'], pad: 11 },
  { id: 'phone', label: 'Phone', group: FOOT, where: 'foot', keys: ['KeyI'], pad: 13 },
  { id: 'side', label: 'In which hand', group: FOOT, where: 'foot', keys: ['KeyO'] },
  { id: 'rod', label: 'Fishing rod', group: FOOT, where: 'foot', keys: ['KeyY'], pad: 12 },
  { id: 'cast', label: 'Cast, reel', group: FOOT, where: 'foot', keys: ['Mouse0'], pad: 4 },
  { id: 'use', label: 'Get in or out, use', group: BOTH, where: 'foot drive train', keys: ['KeyF'], pad: 1 },
  { id: 'sprint', label: 'Run, paddle harder', group: BOTH, where: 'foot drive', keys: ['ShiftLeft'] },
  { id: 'camera', label: 'Camera', group: BOTH, where: 'foot drive', keys: ['KeyC'], pad: 3 },
  { id: 'rage', label: 'Road rage', group: BOTH, where: 'foot drive', keys: ['KeyQ'], pad: 2 },
  { id: 'drive.go', label: 'Drive', group: DRIVE, where: 'drive', keys: ['KeyW', 'ArrowUp'], pad: 7 },
  { id: 'drive.brake', label: 'Brake, reverse', group: DRIVE, where: 'drive', keys: ['KeyS', 'ArrowDown'], pad: 6 },
  { id: 'drive.left', label: 'Steer left', group: DRIVE, where: 'drive', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'drive.right', label: 'Steer right', group: DRIVE, where: 'drive', keys: ['KeyD', 'ArrowRight'] },
  { id: 'drive.handbrake', label: 'Handbrake', group: DRIVE, where: 'drive', keys: ['Space'], pad: 2 },
  { id: 'horn', label: 'Horn', group: DRIVE, where: 'drive', keys: ['KeyE'], pad: 5 },
  { id: 'lights', label: 'Lights', group: DRIVE, where: 'drive', keys: ['KeyH'] },
  { id: 'reset', label: 'Put the vehicle upright', group: DRIVE, where: 'drive', keys: ['KeyR'] },
]);
const BITS: Record<string, number> = { jump: BTN.jump, walk: BTN.walk, crouch: BTN.crouch, dive: BTN.shove, lid: BTN.lid, rod: BTN.rod, cast: BTN.cast, use: BTN.use, sprint: BTN.sprint,
  camera: BTN.camera, rage: BTN.rage, horn: BTN.horn, lights: BTN.lights, reset: BTN.reset };
const HAND_BITS: Record<string, number> = { 'hand.next': HAND.next, 'hand.back': HAND.back, hit: HAND.hit, guard: HAND.guard, kick: HAND.kick, phone: HAND.phone, side: HAND.side };
const DIRECTIONS = ['foot.forward', 'foot.back', 'foot.left', 'foot.right', 'drive.go', 'drive.brake', 'drive.left', 'drive.right'];

/** the keys as buttons, and the hands' own (Tab is with Shift the one before), and the gamepad's as each: made anew when the player changes one */
let KEYS: Record<string, number> = {}, HANDS: Record<string, number> = {}, PAD: number[] = [], PAD_HANDS: number[] = [];
/** the direction keys: what ⌘ or Ctrl held with them must not do in the browser, and what ⌘ let go lets go of */
const MOVES = new Set<string>();
/** (dev) keys that stay as they are, and are not listed */
const DEV: Record<string, number> = { KeyB: BTN.drop,
  Digit1: BTN.spawnCar, Digit2: BTN.spawnBike, Digit3: BTN.spawnFoot,
  Digit4: BTN.spawnQuad, Digit5: BTN.spawnSki, Digit6: BTN.spawnPaddle, Digit7: BTN.spawnCanoe, Digit8: BTN.spawnBoat,
};
function made(): void {
  KEYS = {}; HANDS = {}; PAD = Array<number>(17).fill(0); PAD_HANDS = Array<number>(17).fill(0); MOVES.clear();
  const put = (from: Record<string, number>, keys: Record<string, number>, pads: number[]): void => {
    for (const [id, b] of Object.entries(from)) { for (const k of bound(id)) if (k) keys[k] = (keys[k] ?? 0) | b; const p = boundPad(id); if (p >= 0) pads[p] = (pads[p] ?? 0) | b; }
  };
  put(BITS, KEYS, PAD); put(HAND_BITS, HANDS, PAD_HANDS);
  for (const id of DIRECTIONS) for (const k of bound(id)) if (k) MOVES.add(k);
  for (const [k, b] of Object.entries(DEV)) if (!KEYS[k] && !HANDS[k] && !MOVES.has(k)) KEYS[k] = b;
  for (const l of ['ShiftLeft', 'ControlLeft', 'MetaLeft', 'AltLeft']) { const r = l.replace('Left', 'Right'); if (!KEYS[r] && !HANDS[r] && !MOVES.has(r)) { if (KEYS[l]) KEYS[r] = KEYS[l]!; if (HANDS[l]) HANDS[r] = HANDS[l]!; } }
}
const isMeta = (code: string) => code === 'MetaLeft' || code === 'MetaRight';

/** the gamepad's buttons a question on the screen listens for: A, the cross up and down */
const ASKED: Readonly<Record<number, string>> = { 0: 'PadA', 12: 'PadUp', 13: 'PadDown' };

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
  /** something on the screen listens first: a key's code, or a gamepad's 'PadUp', 'PadDown', 'PadA'; true: it was its own, and the game does not hear it (src/game/kit/ask.ts) */
  asks: ((code: string) => boolean) | null = null;
  /** there is a gamepad */
  get padded(): boolean { return this.pads > 0; }
  /** the player's settings: how fast the view turns, and 1 or -1 up and down (src/game/kit/settings.ts) */
  private look = 1;
  private flip = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    onKeys(() => { made(); this.keys.clear(); this.held = this.hands = this.padHeld = this.padHands = 0; });
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.isContentEditable)) return;
      // (a direction with ⌘ or Ctrl held is the walk, not the browser's Save, Select all or Bookmark; a repeat too)
      const combo = (e.metaKey || e.ctrlKey) && MOVES.has(e.code);
      if (combo) { e.preventDefault(); this.guard = true; }
      if (e.repeat) return;
      if (this.asks?.(e.code)) { e.preventDefault(); return; }
      playedWith('');
      this.down(e.code, e.shiftKey, e.metaKey || e.ctrlKey);
      // (the browser's own use of a key the game has: Space scrolls, / looks for a word)
      if (MOVES.has(e.code) || e.code === 'Tab' || ((KEYS[e.code] || HANDS[e.code]) && !e.metaKey && !e.ctrlKey)) e.preventDefault();
    });
    // (walking with ⌘ or Ctrl and a direction: W with it closes the tab, which no page can stop, so the browser asks)
    addEventListener('beforeunload', (e) => {
      if (this.enabled && this.guard && this.held & BTN.walk) { e.preventDefault(); e.returnValue = ''; }
    });
    // (a release is heard first, before the page's own handlers can stop it on the way: a key the game missed letting
    // go of would drive on by itself)
    addEventListener('keyup', (e) => {
      this.up(e.code);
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
      if (!this.enabled || document.pointerLockElement !== canvas) return;
      playedWith(''); this.down(`Mouse${e.button}`, false, false);
    });
    addEventListener('mouseup', (e) => this.up(`Mouse${e.button}`), true);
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
    const on = (id: string): number => +isDown(k, id);
    let mx = on('foot.right') - on('foot.left'), my = on('foot.forward') - on('foot.back'), thr = on('drive.go'), brk = on('drive.brake'), steer = on('drive.right') - on('drive.left'), hand = on('drive.handbrake');
    if (this.pads) {
      const p = navigator.getGamepads?.()[0];
      if (p) {
        const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
        const lx = dz(p.axes[0] ?? 0), ly = dz(p.axes[1] ?? 0), rx = dz(p.axes[2] ?? 0), ry = dz(p.axes[3] ?? 0);
        if (lx || ly || rx || ry || p.buttons.some((b) => b.pressed)) playedWith(p.id);
        if (lx || ly) { mx = lx; my = -ly; steer = lx; }
        const pull = (id: string): number => p.buttons[boundPad(id)]?.value ?? 0;
        thr = Math.max(thr, pull('drive.go')); brk = Math.max(brk, pull('drive.brake')); hand = Math.max(hand, +(pull('drive.handbrake') > 0.5));
        this.lookX += rx * 2.5 * dt * this.look;
        this.lookY -= ry * 2.0 * dt * this.look * this.flip;
        for (let i = 0; i < PAD.length; i++) {
          const b = PAD[i];
          if (!b) continue;
          const on = p.buttons[i]?.pressed ?? false;
          // (a question on the screen has these three first; what it took is not the game's until it is let go and pressed again)
          if (!on) this.padAsked &= ~(1 << i); else if (this.padAsked >> i & 1) continue;
          if (on && !(this.padHeld & b)) { if (ASKED[i] && this.asks?.(ASKED[i]!)) { this.padAsked |= 1 << i; continue; } this.pressed |= b; }
          this.padHeld = on ? this.padHeld | b : this.padHeld & ~b;
        }
        for (let i = 0; i < PAD_HANDS.length; i++) {
          const b = PAD_HANDS[i];
          if (!b) continue;
          const on = p.buttons[i]?.pressed ?? false;
          if (!on) this.padAsked &= ~(1 << i); else if (this.padAsked >> i & 1) continue;
          if (on && !(this.padHands & b)) { if (ASKED[i] && this.asks?.(ASKED[i]!)) { this.padAsked |= 1 << i; continue; } this.handsPressed |= b; }
          this.padHands = on ? this.padHands | b : this.padHands & ~b;
        }
      }
    }
    a[IN.moveX] = mx; a[IN.moveY] = my;
    a[IN.throttle] = thr; a[IN.brake] = brk; a[IN.steer] = steer; a[IN.handbrake] = hand;
  }
  private padHeld = 0;
  private padHands = 0;
  /** the gamepad's buttons a question took, still down */
  private padAsked = 0;
  /** a direction was pressed with ⌘ or Ctrl down since they went down: leaving the page is asked about */
  private guard = false;

  /** a key or a button of the mouse went down, or came up */
  private down(code: string, shift: boolean, combo: boolean): void {
    this.keys.add(code);
    const b = KEYS[code] ?? 0, h = code === 'Tab' && shift && HANDS.Tab === HAND.next ? HAND.back : HANDS[code] ?? 0;
    this.held |= b; this.pressed |= b;
    if (h && !combo) { this.hands |= h; this.handsPressed |= h; }
  }
  private up(code: string): void {
    this.keys.delete(code);
    // (what two keys do, Ctrl and ⌘ or the two Shifts, stays held while the other is down)
    let b = KEYS[code] ?? 0, h = code === 'Tab' ? HAND.next | HAND.back : HANDS[code] ?? 0;
    const walk = b & BTN.walk;
    for (const k of this.keys) { b &= ~(KEYS[k] ?? 0); h &= ~(HANDS[k] ?? 0); }
    this.held &= ~b; this.hands &= ~h;
    // (macOS never said which keys were let go while ⌘ was down: the directions are let go with it)
    if (isMeta(code)) for (const k of MOVES) this.keys.delete(k);
    if (walk && !(this.held & BTN.walk)) this.guard = false;
  }

  get buttons(): number { return this.held | this.padHeld; }
  get handButtons(): number { return this.hands | this.padHands; }

  /** a menu's directions on the gamepad: 1 up, 2 down, 4 yes, 8 back (src/game/kit/index.ts; with none, nothing is asked) */
  menuPad(): number {
    return this.pads ? menuPad() : 0;
  }

  /** what accumulated since the last call, and start again */
  take(): void {
    this.pressed = 0; this.handsPressed = 0; this.lookX = 0; this.lookY = 0; this.zoom = 0;
  }
}
