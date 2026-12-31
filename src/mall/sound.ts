// What one hears in Chale City Mall: the people on the walkways and in the food court, the air conditioning, fridges, tills, fryers, the popcorn machine;
// steps on tile, wood and carpet, sliding doors and pushed ones, the lift, tills, a cash machine, the bank's bell, and what is knocked over. What reaches the ear, how loud, from which side and how dull is worked out in Rust
// (wasm/accra-mall hear.rs); this only plays it. Recordings only, in one file of the mall's own (public/data/v1/sound/mall.mp3 and .json, made by
// tools/mall/sounds.py), fetched when one first comes in: not part of what is downloaded before flying. Without the file: silence, and nothing is asked.
//
// Cost: one call to the core a frame, its results read through a view; the audio itself is the browser's, off the main thread. `most`: going sounds at once
// (Quality.mallSounds).
import type { Mall as Core } from '../wasm/mall/accra_mall.js';

/** the going sounds, in hear.rs' order, and how loud each is at its fullest */
const LOOPS = ['hall', 'court', 'air', 'cold', 'tills', 'fry', 'pop'] as const, FULL = [0.75, 0.85, 0.16, 0.3, 0.65, 0.7, 0.5];
/** what happens once, by hear.rs' number (a step's sort after it) */
const ONCE: [string, number][] = [['step', 0.42], ['slide_open', 0.5], ['slide_shut', 0.5], ['push', 0.4], ['latch', 0.5],
  ['lift', 0.5], ['scan', 0.3], ['paid', 0.4], ['cash', 0.45], ['bell', 0.45], ['roll_up', 0.6], ['roll_down', 0.6], ['knock', 0.8]], KNOCK = 12, /** the physics' set for what breaks like a plate (wasm/accra-phys table.rs SETS); one that holds is told as another */ CERAMIC = 3, UNDER = ['tile', 'wood', 'carpet'];
const ROOT = `${import.meta.env.BASE_URL}data/v1/sound/mall`;
interface Clip { set: string; at: number; long: number; gain: number }
interface Channel { source: AudioBufferSourceNode | null; low: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; level: number; since: number }

export class MallSound {
  private buffer: AudioBuffer | null = null; /** every recording there is, by its set (soundList.ts has their names) */ readonly sets = new Map<string, Clip[]>();
  /** what is walked on: the set of steps for tile, wood and carpet (each floor has more than one to choose from) */
  readonly steps = UNDER.map((u) => `step_${u}`);
  private asked = false; private readonly loops: Channel[]; private view = new Float32Array(0);
  private readonly loopLen: number; private readonly eventLen: number;
  private last: Clip | null = null;
  /** what was heard last, for the checks: each going sound's level, and how many things happened */
  readonly heard = { loops: new Float32Array(LOOPS.length), once: 0, playing: 0 };

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly core: Core, private readonly memory: WebAssembly.Memory, private readonly most: number, kinds: Uint8Array) {
    core.sound_places(kinds); this.knocks = (core.constructor as typeof Core).knock_names().split(' '); this.knocked = this.knocks.map(() => -9); [this.loopLen, this.eventLen] = core.heard_sizes();
    this.loops = LOOPS.map(() => { const low = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner(); low.type = 'lowpass'; gain.gain.value = 0; low.connect(gain).connect(pan).connect(out); return { source: null, low, gain, pan, level: 0, since: 0 }; });
  }
  get ready(): boolean { return this.buffer !== null; }

  private async fetch(): Promise<void> {
    const list = await fetch(`${ROOT}.json`).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() as Promise<{ clips: Clip[] }> : null)).catch(() => null);
    if (!list) return;
    const bytes = await fetch(`${ROOT}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); if (!bytes) return;
    // (decoded at the file's own rate: at the loudspeakers', often 96 kHz, it would take three times the memory; 23 MB as it is)
    this.buffer = await new OfflineAudioContext(1, 1, 32000).decodeAudioData(bytes);
    for (const c of list.clips) { const s = this.sets.get(c.set); if (s) s.push(c); else this.sets.set(c.set, [c]); }
  }

  /** once a frame while one is in the mall. The ear stands on `z`, turned `yaw` degrees from north; `people` how busy it is and `volume`, 0 to 1 each */
  frame(dt: number, x: number, y: number, z: number, yaw: number, people: number, volume: number): void {
    if (!this.asked) { this.asked = true; void this.fetch(); }
    const n = this.core.hear(dt, x, y, z, yaw, people), at = this.core.heard_ptr() >> 2;
    if (this.view.buffer !== this.memory.buffer) this.view = new Float32Array(this.memory.buffer);
    let i = at; const v = this.view;
    if (this.core.heard_loops()) { this.goOn(v, at, volume); i += this.loopLen; }
    for (; i < at + n; i += this.eventLen) { this.heard.once++; this.once(v[i], v[i + 1], v[i + 2] * volume, v[i + 3], v[i + 4]); }
  }
  /** something that the mall does not see for itself: 'lift', 'roll_up', 'roll_down', at a place in it */
  happen(name: string, x: number, y: number, z: number, loud = 1): void { this.core.heard_happen(ONCE.findIndex((o) => o[0] === name), 0, loud, x, y, z); }
  /** a thing knocked, slid (`hard` false) or broken, at a place in the mall; `set` the physics' sound set. False where the mall has no recording of it (the game's own is played then) */
  knock(set: number, loud: number, hard: boolean, x: number, y: number, z: number): boolean {
    const i = this.core.knock_as(set === CERAMIC, hard, x, y, z); if (i < 0 || !this.sets.has(`knock_${this.knocks[i]}`)) return false;
    // (a chair pushed along tells of itself at every step of the physics: one of a kind at a time)
    const t = this.ctx.currentTime; if (t - this.knocked[i] < (hard ? 0.06 : 0.35)) return true; this.knocked[i] = t;
    this.core.heard_happen(KNOCK, i, Math.min(1, loud), x, y, z); return true;
  }
  /** one recording by itself, for the list of them: how long it plays, s (a going one until `quiet`), or 0 before they are here. With `still` set the mall itself says nothing meanwhile. `take` counts round */
  play(set: string, take = 0, done?: () => void): number {
    this.quiet(); const l = this.sets.get(set); if (!l || !this.buffer) return 0;
    const k = (LOOPS as readonly string[]).indexOf(set), c = l[take % l.length], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buffer; g.gain.value = c.gain * (k >= 0 ? 0.8 : this.full(set)); s.connect(g).connect(this.out);
    this.alone = s; this.hush(); s.onended = () => { g.disconnect(); if (this.alone === s) { this.alone = null; done?.(); } };
    if (k >= 0) { s.loop = true; s.loopStart = c.at; s.loopEnd = c.at + c.long; s.start(0, c.at); return Infinity; }
    s.start(0, c.at, c.long); return c.long;
  }
  still = false;
  /** what `play` started, stopped */
  quiet(): void { const s = this.alone; this.alone = null; if (s) { s.onended = null; s.stop(); } }
  /** how loud a set is in the mall when it is right by the ear */
  private full(set: string): number { return (ONCE.find((o) => o[0] === set) ?? ONCE.find((o) => set.startsWith(`${o[0]}_`)))?.[1] ?? 0.5; }
  private alone: AudioBufferSourceNode | null = null;
  private readonly knocks: string[]; private readonly knocked: number[];
  /** no sound now: found again at the next frame */
  hush(): void { for (const c of this.loops) this.stop(c); }

  private stop(c: Channel): void { if (!c.source) return; c.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); c.source.stop(this.ctx.currentTime + 0.6); c.source = null; c.level = 0; }
  private goOn(v: Float32Array, at: number, volume: number): void {
    const t = this.ctx.currentTime, h = this.heard; h.playing = 0;
    for (let k = 0; k < LOOPS.length; k++) h.loops[k] = v[at + k * 3];
    for (let k = 0; k < LOOPS.length; k++) {
      const c = this.loops[k]; let level = this.still ? 0 : h.loops[k] * FULL[k] * volume;
      // (only so many at once: those with more louder ones before them wait)
      let louder = 0; for (let j = 0; j < LOOPS.length; j++) if (h.loops[j] * FULL[j] * volume > level) louder++;
      if (louder >= this.most || level < 0.002) level = 0;
      if (level > 0) c.since = t; else if (t - c.since > 2) { this.stop(c); continue; }
      const clip = this.sets.get(LOOPS[k])?.[0]; if (!clip || !this.buffer) continue;
      if (!c.source) {
        if (!level) continue;
        const s = c.source = this.ctx.createBufferSource(); s.buffer = this.buffer; s.loop = true; s.loopStart = clip.at; s.loopEnd = clip.at + clip.long; s.connect(c.low); s.start(0, clip.at + Math.random() * clip.long);
      }
      h.playing++; c.level = level;
      c.gain.gain.setTargetAtTime(level * clip.gain, t, 0.12); c.pan.pan.setTargetAtTime(v[at + k * 3 + 1] * 0.8, t, 0.08); c.low.frequency.setTargetAtTime(500 * 36 ** v[at + k * 3 + 2], t, 0.12);
    }
  }
  private once(what: number, sort: number, level: number, side: number, highs: number): void {
    if (this.still) return;
    const [name, full] = ONCE[what], set = this.sets.get(what === 0 ? this.steps[sort] : what === KNOCK ? `${name}_${this.knocks[sort]}` : name); if (!set || !this.buffer || level * full < 0.004) return;
    // (never the same twice running)
    let c = set[(Math.random() * set.length) | 0]; if (c === this.last && set.length > 1) c = set[(set.indexOf(c) + 1) % set.length]; this.last = c;
    const s = this.ctx.createBufferSource(), low = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.buffer; s.playbackRate.value = 0.96 + Math.random() * 0.08; low.type = 'lowpass'; low.frequency.value = 500 * 36 ** highs; g.gain.value = level * full * c.gain * (0.88 + Math.random() * 0.24); p.pan.value = side * 0.8;
    s.connect(low).connect(g).connect(p).connect(this.out); s.start(0, c.at, c.long); s.onended = () => { p.disconnect(); };
  }
}
