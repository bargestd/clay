// What is heard of the Pesa Link (docs/research/train, step 4): decided in Rust (wasm/accra-train sounds.rs) and written into the sound bus, where the audio
// thread plays it (src/sound/bus.ts). It is one of the bus's writers, the game's own: in the game that is the game worker, which will call the same Rust.
// Cost: a call a frame and a few short copies; nothing with sound off.
import type * as THREE from 'three';
import { ENG_CAP, ENG_STREET, SHOT_REC, BusWriter, type SoundMsg } from '../sound/bus';
import type { SoundTarget } from '../sound/mixer';
import * as K from '../wasm/train/accra_train.js';
import { floats } from './pesaDesk';

export class PesaSounds implements SoundTarget {
  private readonly core = new K.TrainSounds();
  private bus: BusWriter | null = null;
  /** one-shots so far, for a look at what is played */
  hits = 0;
  /** the rails it runs on: bolted end to end, this long (m); 0: welded, as the line to Mpakadan is */
  rails(long: number): void { this.core.rails(long); }
  /** one of `sound_tests` alone (none: enough); one of `sound_levels` louder or softer (1: as it is) */
  test(k?: number): void { this.core.test(k ?? 99); }
  level(kind: number, to: number): void { this.core.level(kind, to); }
  get on(): boolean { return !!this.bus; }
  sound(m: SoundMsg): void { this.bus = m.sab ? new BusWriter(m.sab, true) : null; }
  /** once a frame: the driving, its two cars, the ear (the camera's matrix) */
  step(drive: K.Driving, green: THREE.Matrix4, red: THREE.Matrix4, ear: THREE.Matrix4, dt: number): void {
    const b = this.bus; if (!b) return;
    const w = floats(this.core.cars(), 32), e = ear.elements; w.set(green.elements); w.set(red.elements, 16);
    const n = this.core.step(drive, e[12], e[13], e[14], e[0], e[1], e[2], dt);
    b.begin(); b.eng.set(floats(this.core.engines(), 24)); b.runs.set(floats(this.core.runs(), 20)); b.end();
    const h = floats(this.core.hear(), 4), at = b.v.hear; at[ENG_STREET] = h[0]; at[ENG_STREET + 1] = h[1]; at[ENG_CAP] = h[2]; at[ENG_CAP + 1] = h[3];
    if (n) { const s = floats(this.core.shots(), n * SHOT_REC); for (let k = 0; k < n; k++) { const o = k * SHOT_REC; b.shot(s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5], s[o + 6], s[o + 7], s[o + 8]); } this.hits += n; }
  }
}
