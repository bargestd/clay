// The food court's water: jets springing straight out of its pale pad, by the fountain system the city's fountains use (src/render/fountain, its dry deck:
// src/data/waterFeatures.ts). The pad, its drain and its nozzles are the court's own (wasm/accra-mall court.rs); here only the water. Quality.fountains: none on
// Low and Medium, whose picture goes straight to the screen, and the pad is dry there.
import { sceneSpecs } from '../data/waterFeatures';
import type { FountainSpec } from '../render/fountain/vendor/fountain/spec';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';

/** `east`, `north`, `up`: where the mall stands */
export function jets(core: Core, east = 0, north = 0, up = 0): FountainSpec[] {
  const [x, y, z, turn, w, d, cols, rows] = core.court_pad();
  return sceneSpecs([{ id: 'mall-jets', name: 'Food court jets', kind: 'deck', x: x + east, y: y + north, rot: (turn * 180) / Math.PI, w, d, cols, rows, height: 1.25, pattern: 'wave', lights: true, lightColour: '#ffe2b8' }], () => z + up)
    // (no pool: the water goes down the drain round the pad)
    .map((s) => ({ ...s, nozzles: s.nozzles.map((n) => ({ ...n, mist: 0.02, mistScale: 0.3, splash: 0.35, spread: 0.06 })), basin: { ...s.basin, rimHeight: 0, rimWidth: 0, waterY: 0.004, floorY: -1, style: 'none' as const } }));
}
