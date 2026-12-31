// What makes Chale City Mall answer the player where it stands in the city: the things that move (./loose.ts) and what is heard (./sound.ts), the same two its own
// page has (playground/mall.html), in the mall's own axes. Made the first time the player walks in, let go with the mall.
//
// Cost: the player away from the mall: nothing is made. In it: what loose.ts and sound.ts say (a worker, one call a frame to the core each). Quality.matter 0 or
// Quality.mallSounds 0: that one is never made.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { levelOf } from '../game/kit/settings';
import { soundOn } from '../sound/master';
import { pageSound } from '../sound/page';
import type { Mall } from './index';
import { kindOf } from './fitout';
import { Loose } from './loose';
import { inCity, type CityLight } from './place';
import shops from './shops.json';
import { MallSound } from './sound';

/** how busy the mall is by the hour: shut from nine to nine, fullest at six in the evening */
export const busy = (h: number): number => (h < 8.5 || h > 21.5 ? 0 : 0.35 + 0.65 * Math.exp(-(((h - 18) / 3.4) ** 2)));
/** the player's eye over their feet (m) */
const EYE = 1.6;

export class Alive {
  readonly loose: Loose | null; private sound: MallSound | null = null; private ear: AudioContext | null = null;
  /** where a hand reaches from: on the line the game's camera looks along, beside the player's head, in the mall's axes */
  readonly hand = new THREE.PerspectiveCamera();
  private readonly way = new THREE.Vector3(); private readonly to = new THREE.Vector3();
  private readonly wake = (): void => { this.touched = true; }; private touched = navigator.userActivation?.hasBeenActive ?? false;

  constructor(private readonly mall: Mall, private readonly q: Quality, private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, private readonly eye: THREE.PerspectiveCamera, light: CityLight, dress: (o: THREE.Object3D) => void) {
    const loose = (this.loose = q.matter && mall.fitout ? new Loose(mall.core, mall.fitout, mall.wasm, q.matter) : null);
    if (loose) {
      mall.group.add(loose.group);
      loose.onReady = () => {
        loose.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m)) inCity(m, light); dress(o); });
        void renderer.compileAsync(loose.group, eye, scene).then(() => { loose.warm(); });
      };
      loose.onSound = (set, loud, hard, pitch, x, y, z) => { if (set > 0 && !this.sound?.knock(set, loud, hard, x, -z, y)) pageSound.knock(this.eye, x, y, z, set, loud, hard, pitch); };
    }
    if (!this.touched) { addEventListener('pointerdown', this.wake, { once: true, passive: true }); addEventListener('keydown', this.wake, { once: true, passive: true }); }
  }
  get heard(): MallSound | null { return this.sound; }

  /** once a frame. `x`, `y`, `z`: the player in the mall (`near` false: away from it, or nobody); the eye is the game's camera in the mall's axes */
  frame(dt: number, near: boolean, x: number, y: number, z: number, hour: number): void {
    const e = this.eye, h = this.hand, w = e.getWorldDirection(this.way), t = Math.max(0, this.to.set(x, z + EYE, -y).sub(e.position).dot(w));
    h.position.copy(e.position).addScaledVector(w, t); h.quaternion.copy(e.quaternion); h.updateMatrixWorld();
    if (near) this.loose?.step(dt, x, y, z, h); else if (this.loose?.holding) this.loose.letGo(h);
    const on = near && soundOn() && !this.quiet;
    if (on && this.touched && !this.ear) { const c = (this.ear = new AudioContext({ latencyHint: 'interactive' })); this.sound = new MallSound(c, c.destination, this.mall.core, this.mall.wasm, this.q.mallSounds, Uint8Array.from(shops as Parameters<typeof kindOf>[0][], (s) => kindOf(s)?.[0] ?? 0)); }
    const ear = this.ear; if (!ear) return;
    if (on && ear.state === 'suspended') void ear.resume(); else if (!on && ear.state === 'running') { this.sound!.hush(); void ear.suspend(); }
    if (on && ear.state === 'running') this.sound!.frame(dt, x, y, z, (Math.atan2(w.x, -w.z) * 180) / Math.PI, busy(hour), levelOf('world'));
  }
  /** the loose thing the player faces taken up: the one looked at, else what a hand finds lower down (the game's camera looks over the player, not at the floor) */
  async take(): Promise<boolean> {
    const l = this.loose, h = this.reach; if (!l) return false;
    for (const down of [0, 0.35, 0.65, 0.95]) { h.copy(this.hand); h.rotateX(-down); h.updateMatrixWorld(); if (await l.hold(h)) return true; }
    return false;
  }
  private readonly reach = new THREE.PerspectiveCamera();
  /** (test pages have the sounds off: then this too) */
  private get quiet(): boolean { return !this.q.mallSounds || (!this.q.sounds && !this.q.sfxVoices); }
  dispose(): void { this.loose?.dispose(); void this.ear?.close(); this.ear = null; this.sound = null; removeEventListener('pointerdown', this.wake); removeEventListener('keydown', this.wake); }
}
