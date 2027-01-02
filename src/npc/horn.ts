// The horn: two notes through a filter, placed left or right and made quieter and duller with distance. Synthesised,
// so there is nothing to download; nothing runs while no horn sounds. Browsers only let a page make sound after the
// user has touched it: the audio context is made asleep while the game loads and woken on the first key or pointer press
// (made on the press, it held the picture for up to 200 ms, the first of a page having to open the sound device: 31 Dec 2026). Silent while the game's sound
// is off (src/sound/master.ts: the status bar's speaker).
import { levelOf } from '../game/kit/settings';
import { soundOn } from '../sound/master';

/** voices, as the simulation numbers them: car, truck or bus, motorbike, trotro */
const VOICE: readonly { f: [number, number]; type: OscillatorType; taps: number[]; len: number }[] = [
  { f: [415, 494], type: 'sawtooth', taps: [0], len: 0.42 },
  { f: [208, 262], type: 'sawtooth', taps: [0], len: 0.85 },
  { f: [880, 1108], type: 'square', taps: [0, 0.22], len: 0.14 },
  { f: [466, 587], type: 'sawtooth', taps: [0, 0.2, 0.4], len: 0.13 },
];

/** the same voices in their drivers' other patterns (wasm/accra-sim mind.rs): two taps, and a long one */
const TWO = VOICE.map((v) => ({ ...v, taps: [0, 0.28] }));
const LONG = VOICE.map((v) => ({ ...v, taps: [0], len: 1.3 }));

export class Horn {
  private ctx: AudioContext | null = null;
  played = 0;

  constructor() {
    const make = (): void => { try { this.ctx ??= new AudioContext(); } catch { /* no audio on this device */ } };
    make();
    const wake = () => {
      make();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    };
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', wake, { passive: true });
  }

  /** a horn `dist` metres away, `pan` from -1 (left of the view) to 1 (right); `pattern` its driver's (wasm/accra-sim
   *  mind.rs): 0 the voice's own tap, 1 two taps, 2 a long one */
  play(voice: number, dist: number, pan: number, pattern = 0): void {
    const ctx = this.ctx;
    this.played++;
    if (!ctx || ctx.state !== 'running' || !soundOn()) return;
    const level = 0.5 / (1 + (dist / 40) ** 2);
    if (level < 0.004) return;
    const v = (pattern === 1 ? TWO : pattern === 2 ? LONG : VOICE)[Math.max(0, Math.min(VOICE.length - 1, Math.round(voice)))];
    if (!levelOf('effects')) return;
    const out = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(500, 3200 - dist * 9);       // the air takes the edge off
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(filter).connect(panner).connect(ctx.destination);
    const t0 = ctx.currentTime + 0.01;
    out.gain.value = 0;
    for (const tap of v.taps) {
      out.gain.setValueAtTime(0, t0 + tap);
      out.gain.linearRampToValueAtTime(level, t0 + tap + 0.012);
      out.gain.setValueAtTime(level, t0 + tap + v.len - 0.03);
      out.gain.linearRampToValueAtTime(0, t0 + tap + v.len);
    }
    const end = t0 + v.taps[v.taps.length - 1] + v.len + 0.05;
    for (const f of v.f) {
      const osc = ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.value = f * (0.985 + Math.random() * 0.03);       // no two horns quite alike
      osc.connect(out);
      osc.start(t0);
      osc.stop(end);
    }
  }
}
