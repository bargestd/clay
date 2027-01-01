// The jet's flight deck alive (docs/research/flying, step 2): its seven screens, its levers, yokes, knobs and lit keys, and what is printed on it. What they show and how each part stands is worked out in Rust
// (wasm/accra-flight hands.rs, screens.rs; where everything is, wasm/accra-cockpit); here the numbers go to the shader, and the screens' list to the one picture they are all parts of (src/render/plates.ts).
// Cost: only in the jet, before its cabin: 47 parts' numbers a frame, and about 30 times a second (20 on Low and Medium, where the picture is three quarters as wide) one draw of up to 2,200 plates into a picture 1664 by 880. Elsewhere nothing. The words: one picture, made once.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { letters, Plates } from '../render/plates';
import { Flight } from '../wasm/flight/accra_flight.js';
import { CTL, FOOT, type Flying } from './fly';
import type { DeckUniforms } from './planeShader';

const WIDE = 2048, TALL = 1024, TOP = 192, FIRST = 7;
/** the letters the screens write with, and under them every word printed on the deck (deck.rs `say`: 16 cells a row, 128 by 32) */
export function deckWords(words: readonly string[], aniso: number): { map: THREE.Texture; wide: Float32Array } {
  const c = document.createElement('canvas'); c.width = WIDE; c.height = TALL; const g = c.getContext('2d', { alpha: false })!; g.fillStyle = '#000'; g.fillRect(0, 0, WIDE, TALL); const wide = letters(g, 0);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; words.forEach((w, i) => { let px = 27; do g.font = `600 ${px}px "Helvetica Neue", Arial, sans-serif`; while (g.measureText(w).width > 122 && --px > 12); g.fillText(w, (i % 16) * 128 + 64, TOP + (i >> 4) * 32 + 17); });
  const map = new THREE.CanvasTexture(c); map.format = THREE.RedFormat; map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = aniso; map.unpackAlignment = 1; memory.add('planes', WIDE * TALL * 1.34); return { map, wide };
}
export class FlightDeck {
  private plates: Plates | null = null; private due = 0; private readonly screens = Flight.screen_table(); drawn = 0;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly fly: Flying, private readonly words: { map: THREE.Texture; wide: Float32Array }, private readonly scale: number, private readonly aniso: number) {
    fly.core.letters(words.wide); fly.views();
  }
  /** a jet's own places for its parts and screens, as they stand in one that is switched off */
  static cold(words: THREE.Texture): DeckUniforms {
    const t = Flight.part_table(), s = Flight.screen_table(), n = t.length / 8, black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    return { uPart: { value: Array.from({ length: n * 2 }, (_, i) => new THREE.Vector4().fromArray(t, i * 4)) }, uStand: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uRect: { value: Array.from({ length: FIRST }, (_, i) => new THREE.Vector4().fromArray(s, i * 4)) }, uShown: { value: black }, uWords: { value: words }, uDeck: { value: new THREE.Vector4(0, 0.35, 0, 0) } };
  }
  /** once a frame, before the picture: nothing unless one is where the deck is seen */
  frame(dt: number): void {
    const f = this.fly, d = f.plane?.deck; if (!d || !f.on || !(f.walking ? f.foot[FOOT.AFT] < 7 && f.foot[FOOT.UP] > 1.5 : f.view === 0)) { this.due = 0; return; }
    const S = this.screens, n = S.length; this.plates ??= new Plates(this.renderer, this.words.map, S[n - 3], S[n - 2], S[n - 1], this.scale, this.aniso, 'planes');
    d.uStand.value.forEach((v, i) => { v.fromArray(f.parts, i * 4); }); d.uShown.value = this.plates.target.texture; d.uDeck.value.set(f.core.control(CTL.DIM), f.core.control(CTL.FLOOD), f.core.control(CTL.DOME), 0);
    if ((this.due -= dt) > 0) return; this.due = this.scale < 1 ? 0.048 : 0.032; const k = f.core.write(); if (k) { this.plates.draw(f.written(k), k); this.drawn++; }
  }
}
