// Somebody else's radio, heard faintly passing (src/sound/table/rows.ts: "Trotro, taxi: its radio, inside and passing"): one at most, the nearest, through a small speaker and
// an open window; fainter and duller with the distance. Each vehicle keeps to one of the game's own stations, picked by its key: never the player's own songs.
// Cost: nothing where there are no stations, or with Quality.radioPassing 0; the nearest is looked for four times a second in Rust (wasm/accra-radio near), one stream while
// there is one, and none while the player's own radio plays in the vehicle they are in.
import type { Camera } from 'three';
import { H } from '../../npc/layout';
import { radioLevel } from '../../game/kit/settings';
import { falloffGain } from '../../vendor/sculptor/modules/sound/soundCatalogue';
import { near } from '../../wasm/radio/accra_radio';
import { soundOn } from '../master';
import { Deck } from './deck';
import { songAt, type Station } from './stations';

const hash = (n: number): number => { let h = Math.imul(n ^ 0x9e3779b9, 0x21f0aaad); h ^= h >>> 15; h = Math.imul(h, 0x735a2d97); return (h ^ (h >>> 15)) >>> 0; };
/** loud beside it, of the radio's own level */
const LOUD = 0.34;

export class Passing {
  private deck: Deck | null = null;
  private thin: BiquadFilterNode | null = null; private dull: BiquadFilterNode | null = null; private level: GainNode | null = null; private pan: StereoPannerNode | null = null;
  private x = 0; private y = 0; private z = 0; private key = 0; private kind = ''; private heard = -1e9;
  private on = 0;
  private ends = 0;
  private quietAt = 0;
  constructor(private readonly eye: Camera, readonly reach: number) {}
  get streams(): number { return +(!!this.deck && this.deck.song !== '' && !this.deck.el.paused); }

  hear(x: number, y: number, z: number, kind: string, key: number): void { this.x = x; this.y = y; this.z = z; this.kind = kind; this.key = key; this.heard = performance.now(); }

  get active(): boolean { return this.on !== 0 || this.quietAt > 0; }

  /** ten times a second; `audio`: the radio's graph, made and running; `taken`: the player's radio plays in the vehicle they are in */
  step(audio: () => AudioContext, stations: Station[], taken: boolean): void {
    const t = performance.now(), m = this.eye.matrixWorld.elements, dx = this.x - m[12], dy = this.y - m[13], dz = this.z - m[14], d = Math.hypot(dx, dy, dz);
    const close = this.reach > 0 && t - this.heard < 1000 && d < this.reach && !taken && stations.length > 0 && soundOn() && radioLevel() > 0;
    if (!close) { if (this.on) { this.on = 0; this.quietAt = t + 700; this.level?.gain.setTargetAtTime(0, audio().currentTime, 0.2); } else if (this.quietAt && t > this.quietAt) { this.quietAt = 0; this.deck?.empty(); } return; }
    const ctx = audio();
    if (ctx.state !== 'running') { this.on ||= -1; return; }
    if (!this.deck) {
      this.thin = ctx.createBiquadFilter(); this.thin.type = 'highpass'; this.thin.frequency.value = 260;
      this.dull = ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.level = ctx.createGain(); this.level.gain.value = 0; this.pan = ctx.createStereoPanner();
      this.thin.connect(this.dull).connect(this.level).connect(this.pan).connect(ctx.destination);
      this.deck = new Deck(ctx, this.thin); this.deck.onFail = () => { this.ends = Infinity; };
    }
    const key = this.key || 1, c = Date.now() / 1000, h = hash(key), talk = stations.filter((s) => s.row.talk);
    if (this.on !== key || c >= this.ends) {
      // (a trotro's mate has a phone-in on as often as not)
      const from = this.kind === 'trotro' && talk.length && h & 1 ? talk : stations, s = from[(h >>> 1) % from.length], a = s.at(c);
      if (!a) return;
      this.on = key; this.quietAt = 0; this.ends = c + a.left;
      this.level!.gain.cancelScheduledValues(0); this.level!.gain.value = 0;
      this.deck.load(a.song.file, songAt(a.song.file), () => a.from + Date.now() / 1000 - c); this.deck.level.gain.value = 1; this.deck.play();
    }
    const f = falloffGain(d, 2, this.reach), now = ctx.currentTime;
    this.level!.gain.setTargetAtTime(LOUD * radioLevel() * f * f, now, 0.15);
    this.dull!.frequency.setTargetAtTime(700 + 3300 * f, now, 0.15);
    this.pan!.pan.setTargetAtTime(((dx * m[0] + dy * m[1] + dz * m[2]) / Math.max(1, d)) * 0.85, now, 0.15);
  }
  rest(): void { if (this.streams) this.deck!.el.pause(); this.on = 0; }
}

/** What street life has to know of it (src/npc/life.ts `watch`): told of a snapshot, four times a second the nearest trotro or taxi in it to the radio. `role`: each
 *  model's (life.kit.veh.role, asked until it is there), `trotro` which of them a trotro's is (layout.ts MODELS) */
export function streetRadios(radio: { readonly airs: number; outside(x: number, y: number, z: number, kind: 'trotro' | 'taxi', key: number): void }, eye: Camera, reach: number, role: () => ArrayLike<number> | null | undefined, trotro = 4): (f: Float32Array) => void {
  let is: Uint8Array | null = null;
  let at = 0, hx = 1e9, hz = 1e9, key = 1, last = 0, since = -1e9;
  return (f) => {
    const t = performance.now();
    if (!(reach > 0) || t - at < 240) return;
    at = t;
    const ox = f[H.ox], oz = -f[H.oy], from = f[H.vehRun] * 4, n = f[H.vehRun + 1] * 12, m = eye.matrixWorld.elements;
    // (from the air none is heard)
    if (!n || m[13] > 400 || !radio.airs) return;
    if (!is) { const r = role(); if (!r) return; is = Uint8Array.from(r, (v) => +(v === trotro)); }
    const k = near(f.subarray(from, from + n), is, m[12] - ox, m[13], m[14] - oz, reach, hx - ox, hz - oz);
    if (k < 0) { hx = 1e9; return; }
    const o = from + (k >> 1) * 12;
    if (!(k & 1)) key = (key * 31 + Math.round(t)) % 1e9 | 1;
    hx = f[o + 4] + ox; hz = f[o + 6] + oz;
    // (another one than the last not before twelve seconds after it: beside a busy road each that passed would be a stream begun)
    if (key !== last) { if (t - since < 12000) return; last = key; since = t; }
    radio.outside(hx, f[o + 5] + 1, hz, f[o + 9] & 2 ? 'taxi' : 'trotro', key);
  };
}
