// The gamepad in the player's hands, and its two motors (src/camera/shake.ts shakes them with the picture). One that lies on the table is
// left alone: only a pad that was moved or pressed lately shakes, by the browser's own note of when it last changed.
//
// Cost: nothing but while something shakes; then the pads are read and the motors told at most twelve times a second.
import { hearPads, waiting } from '../game/kit/keys';
import { defineSetting, setting } from '../game/kit/settings';

defineSetting({ key: 'pad.shake', label: 'Gamepad shakes', doc: 'the gamepad shakes with crashes, blasts and hard landings, where the browser and the gamepad can', kind: 'switch', def: 1 });

interface Motors { playEffect?(kind: string, o: { duration: number; startDelay?: number; strongMagnitude: number; weakMagnitude: number }): Promise<unknown>; reset?(): Promise<unknown> }
const EVERY = 80, LATELY = 15000;
let told = 0, on: Motors | null = null;

/** the pad that is played with: the one that changed last, or none for a while */
export function padInHand(): Gamepad | null {
  let best: Gamepad | null = null;
  for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && (!best || p.timestamp > best.timestamp)) best = p;
  return best && performance.now() - best.timestamp < LATELY ? best : null;
}
/** the strong motor and the weak one (0 .. 1), for a moment: told again while it goes on */
export function rumble(strong: number, weak: number): void {
  const now = performance.now();
  if (now - told < EVERY || strong + weak < 0.03 || !setting('pad.shake')) return;
  told = now;
  on = (padInHand() as unknown as { vibrationActuator?: Motors } | null)?.vibrationActuator ?? null;
  // (a little longer than until it is told again, so that it does not stutter)
  void on?.playEffect?.('dual-rumble', { duration: EVERY * 1.6, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => { /* this pad has none */ });
}
/** still at once (a menu came up) */
export function quiet(): void { void on?.reset?.().catch(() => { /* none */ }); on = null; }

/** what is pressed through a menu: up (1), down (2), yes (4), back (8), left (16), right (32), the shoulders (64, 128), the right stick up and down (256, 512) */
export function menuPad(): number {
  // (a button that is waited for, as a new one for something, is not the menu's, and not until it is let go)
  if (waiting()) { mute = true; hearPads(); return 0; }
  const p = padInHand(), b = p?.buttons, x = p?.axes[0] ?? 0, y = p?.axes[1] ?? 0, r = p?.axes[3] ?? 0;
  const n = b ? +(b[12]?.pressed || y < -0.6) | (+(b[13]?.pressed || y > 0.6) << 1) | (+!!b[0]?.pressed << 2) | (+!!b[1]?.pressed << 3)
    | (+(b[14]?.pressed || x < -0.6) << 4) | (+(b[15]?.pressed || x > 0.6) << 5) | (+!!b[4]?.pressed << 6) | (+!!b[5]?.pressed << 7) | (+(r < -0.5) << 8) | (+(r > 0.5) << 9) : 0;
  if (!n) mute = false;
  return mute ? 0 : n;
}
let mute = false;
