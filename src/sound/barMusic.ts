// The beach bars' music (Kobina, 22 Dec 2026: "drinks and food and people, and music (occasionally)"): the bars with
// loudspeakers (public/data/v1/sound/bars.json, written with their stands by pipeline/accra_pipeline/beach.py) play Kobina's
// own tracks (public/data/v1/sound/music/, put there by tools/sound/music.mjs). From five in the evening to three in the
// morning they all play, and dancers are on their floors (wasm/accra-trade crowd() keeps the same hours); by day each only in
// some hours, picked by its name. The nearest that plays is heard: one track, streamed by the browser as it plays (never
// decoded whole), through a filter that leaves only the bass from far off.
//
// What it costs: nothing where there are no tracks or no bar within EAR (a distance a bar, five times a second); near one,
// a stream and four audio nodes, all off the main thread.
import { falloffGain } from '../editor/vendor/sculptor/modules/sound/soundCatalogue';
import type { Listener } from './ambience';
import { levelOf } from '../game/kit/settings';

interface Bar { id: string; name: string; x: number; y: number; z: number }
interface Track { file: string; title: string; artist: string; seconds: number }

const ROOT = `${import.meta.env.BASE_URL}data/v1/sound/`;
/** heard whole within the first (m), not at all beyond the second; another bar takes over when it is this much nearer */
const NEAR = 6, EAR = 170, NEARER = 8;
const EVENING = 17, LATE = 3;

const hash = (s: string, n: number) => { let h = 2166136261 ^ n; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ (h >>> 13)) >>> 0) % 1000; };
/** whether a bar has its music on in an hour (0 to 24) */
export const playsAt = (id: string, hour: number): boolean => hour >= EVENING || hour < LATE || (hour >= 10 && hash(id, Math.floor(hour)) < 300);

export class BarMusic {
  private bars: Bar[] = [];
  private tracks: Track[] = [];
  private asked = false;
  private el: HTMLAudioElement | null = null;
  private level: GainNode | null = null; private far: BiquadFilterNode | null = null; private pan: StereoPannerNode | null = null;
  private on: Bar | null = null;
  private at = 0;
  private quiet = 0;
  /** how loud, 0..1: the graphs' live value `music.volume` */
  volume = 0.6;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode) {}

  /** the bar heard now and its track, for the harness */
  get now(): { bar: string; track: string } | null { return this.on && this.el && !this.el.paused ? { bar: this.on.id, track: this.tracks[this.at]?.title ?? '' } : null; }

  /** five times a second (ambience.ts update); `hour` 0 to 24 */
  update(l: Listener, hour: number): void {
    if (!this.asked) {
      this.asked = true;
      const get = <T>(f: string) => fetch(ROOT + f).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() as Promise<T> : null)).catch(() => null);
      // (the bars only if there is something to play)
      void get<{ tracks: Track[] }>('music/index.json').then(async (m) => {
        if (!m?.tracks.length) return;
        this.bars = (await get<{ bars: Bar[] }>('bars.json'))?.bars ?? [];
        this.tracks = m.tracks;
      });
    }
    if (!this.bars.length) return;
    let best: Bar | null = null, d = EAR;
    for (const b of this.bars) {
      const r = Math.hypot(b.x - l.x, b.z - l.y, -b.y - l.z) + (b === this.on ? 0 : NEARER);
      if (r < d && playsAt(b.id, hour)) { d = r; best = b; }
    }
    const t = this.ctx.currentTime;
    if (best !== this.on) {
      // (the last one's fades before the next one's starts)
      this.level?.gain.setTargetAtTime(0, t, 0.25);
      this.quiet = t + 1;
      this.on = best;
      return;
    }
    if (!best) { if (this.el && !this.el.paused && t > this.quiet) this.el.pause(); return; }
    if (t < this.quiet) return;
    if (!this.el || this.el.paused || this.el.dataset.bar !== best.id) this.play(best);
    const f = falloffGain(d, NEAR, EAR), side = ((best.x - l.x) * l.rx + (-best.y - l.z) * l.rz) / Math.max(1, d);
    this.level!.gain.setTargetAtTime(this.volume * levelOf('music') * f * f, t, 0.1);
    // (the highs go first: 16 kHz beside it, only the bass at the edge)
    this.far!.frequency.setTargetAtTime(220 * 72 ** f, t, 0.1);
    this.pan!.pan.setTargetAtTime(side * 0.8 * Math.min(1, d / 10), t, 0.1);
  }

  /** no sound now (the game's sound off, the city's own off): found again at the next update */
  hush(): void {
    this.level?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    this.el?.pause();
    this.on = null;
  }

  private play(b: Bar): void {
    if (!this.el) {
      this.el = new Audio();
      this.el.preload = 'none';
      this.el.onended = () => { this.next((this.at + 1) % this.tracks.length, 0); };
      this.far = this.ctx.createBiquadFilter(); this.far.type = 'lowpass';
      this.level = this.ctx.createGain(); this.level.gain.value = 0;
      this.pan = this.ctx.createStereoPanner();
      this.ctx.createMediaElementSource(this.el).connect(this.far).connect(this.level).connect(this.pan).connect(this.out);
    }
    this.el.dataset.bar = b.id;
    // (a bar is somewhere in its own list, and somewhere in the song: it was playing before anybody came)
    const at = (hash(b.id, 7) + Math.floor(Date.now() / 240000)) % this.tracks.length;
    this.next(at, (Date.now() / 1000) % Math.max(1, this.tracks[at].seconds * 0.8));
  }

  private next(at: number, from: number): void {
    const el = this.el!;
    this.at = at;
    el.src = `${ROOT}music/${this.tracks[at].file}#t=${from.toFixed(1)}`;
    void el.play().catch(() => { /* not touched yet: tried again at the next update */ });
  }
}
