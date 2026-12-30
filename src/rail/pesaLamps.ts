// What the Pesa Link's lamps light (docs/research/train, step 4): made up in Rust (wasm/accra-train lamps.rs) and handed each night frame to the game's own
// light system, which picks the ones that matter and draws them in every lit material. By day, and on a preset that has no local lights, nothing runs.
// Cost: a call a car and one copy of at most 16 lights of 20 numbers. How many are lit, and how far, is the light system's cap (Quality.lights, lightsPerPixel).
import type * as THREE from 'three';
import type { LocalLights } from '../render/lights';
import * as K from '../wasm/train/accra_train.js';
import { floats } from './pesaDesk';

export class PesaLamps {
  private readonly core = new K.TrainLamps();
  /** off: not lit (to measure what they cost) */
  on = true; lit = 0;
  constructor(private readonly lights: LocalLights) {}
  begin(eye: THREE.Vector3): void { this.core.begin(eye.x, eye.y, eye.z); }
  /** `front`: 0 dark, 1 dipped, 2 full, 3 its tail lamps */
  car(m: THREE.Matrix4, red: boolean, front: number, saloon: boolean, left: number, right: number): void { floats(this.core.matrix(), 16).set(m.elements); this.core.car(red, front, saloon, left, right); }
  end(): void { const n = this.lit = this.on ? this.core.count() : 0; if (n) this.lights.moving(floats(this.core.lights(), n * 20)); }
}
