// The city's ambient sound (the editor's Sound tool, Clay's Sound made the game's): the sounds placed in the editor,
// each one of Clay's presets (src/vendor/sculptor/modules/sound/soundCatalogue.ts, synthesised: no audio files)
// heard as Clay's preview plays it (a loop through a filter, a slow swell, a level), at Clay's raised-cosine falloff
// from where the camera is, panned left or right of the view, in the hours it is set to play; the weather's own: rain
// by how hard it rains, wind by how hard it blows, thunder a second or few after each flash; and the city's own: the
// surf from the nearest sea, the traffic from the nearest main road (quieter at night), the crowds of its markets by
// day (the place worker finds the sea and the road for the camera, src/gen/place/cityAmb.ts).
//
// What it costs: no main-thread work a frame. Five times a second the emitters in the 500 m blocks round the camera
// (a grid: never the whole list) are weighed, the loudest Quality.sounds of them kept playing and the others faded out,
// and each playing one's level and pan set (a few AudioParam ramps). The sound itself is the audio thread's: a loop,
// a filter, two gains, an oscillator and a panner a voice. Each preset's three-second loop is rendered once in the
// place worker. Browsers let a page make sound only after the user has touched it: nothing starts before then.
import { place } from '../render/placeWorker';
import { falloffGain, isAudibleAt, soundGainAt, soundParamsFrom, soundSourceOrDefault, type SoundParams, type SoundSourceDef } from '../vendor/sculptor/modules/sound/soundCatalogue';
import type { SoundPlace } from '../data/worldEdits';
import { BarMusic } from './barMusic';
import { onSoundOn, soundOn } from './master';
import { levelOf, onLevels } from '../game/kit/settings';

/** the flies over the skips (tools/sound/flies.py): a loop of its own, not one of Clay's presets. An MP3's decoder may add
 *  a delay, so the file holds more than a loop's length and any FLY_LOOP seconds of it go round with no seam */
const FLY_FILE = `${import.meta.env.BASE_URL}data/v1/sound/flies.mp3`;
const FLY_LOOP = 11, FLY_AT = 0.3;
const FLIES: SoundSourceDef = { ...soundSourceOrDefault('wind'), id: 'flies', name: 'Flies', voice: { ...soundSourceOrDefault('wind').voice, filter: 'lowpass', hz: 6500, q: 0.4, swellHz: 0, swellDepth: 0 } };
/** heard whole within this of the swarm (m), not at all beyond the other; how loud at flyVolume 1 */
const FLY_NEAR = 1.5, FLY_FAR = 13, FLY_GAIN = 0.45;

const BLOCK = 500;
/** ramp for levels and pans (s): under what the ear hears as a step */
const RAMP = 0.08;
/** how long a voice takes to come in or go (s) */
const FADE = 0.6;

interface Voice {
  key: string;
  source: AudioBufferSourceNode; filter: BiquadFilterNode; swell: GainNode; lfo: OscillatorNode | null; lfoDepth: GainNode | null;
  level: GainNode; pan: StereoPannerNode;
  /** a one-shot (Clay's `loop: false`): when it plays next (s, the context's clock) */
  next: number;
  dying: number;
}

export interface Listener { x: number; y: number; z: number; rx: number; rz: number }

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer | Promise<AudioBuffer | null>>();
  private list: { p: SoundPlace; params: SoundParams; def: SoundSourceDef; x: number; y: number; z: number }[] = [];
  private grid = new Map<string, number[]>();
  private reach = 0;
  private readonly voices = new Map<string, Voice>();
  /** the weather's beds: rain 0..1, wind m/s */
  private rain = 0;
  private wind = 0;
  private thunderAt: number[] = [];
  private swarm: { x: number; y: number; z: number; of: number } | null = null;
  /** how loud the flies are, 0..1: the graphs' live value `flies.volume` (src/game/graph/params.ts; Kobina, 17 Dec 2026:
   *  "lower the bugs buzzing and make the volume controllable in the game graphs") */
  flyVolume = 0.35;
  /** the beach bars' music (barMusic.ts), once there is sound */
  bars: BarMusic | null = null;
  /** how loud it is, 0..1: the graphs' live value `music.volume` */
  musicVolume = 0.6;
  private muted = false;
  private volume = 1;
  /** the placed sounds, and the markets' crowds (the city's own) */
  private placed: SoundPlace[] = [];
  private markets: SoundPlace[] = [];
  private marketsAsked = false;
  /** the city's own sound on (the surf, the traffic, the markets) */
  private city = true;
  /** the place worker's last answer: the nearest sea and main road (distance, the way to it east and north) */
  private near: { sea: number[] | null; road: number[] | null } | null = null;
  private asking = false;

  constructor(private readonly maxVoices: number, private readonly heightAt: (x: number, y: number) => number) {
    const wake = () => {
      try {
        if (!this.ctx) {
          this.ctx = new AudioContext();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted || !soundOn() ? 0 : this.loud();
          // (the highs go as the ear is shut in: setShut; wide open it passes everything)
          this.walls = this.ctx.createBiquadFilter(); this.walls.type = 'lowpass'; this.walls.Q.value = 0.5;
          this.walls.frequency.value = this.open();
          this.master.connect(this.walls).connect(this.ctx.destination);
          this.level_();
        }
        if (this.ctx.state === 'suspended' && soundOn()) void this.ctx.resume();
      } catch { /* no audio on this device */ }
    };
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', wake, { passive: true });
    // (the game's sound off, the status bar's speaker: the master level to nothing, the voices left to go quiet)
    onSoundOn(() => this.level_());
    onLevels(() => this.level_());
  }

  private walls: BiquadFilterNode | null = null;
  private shut = 0;
  /** the player is in a building the hearing does not know of (Chale City Mall's inside): shut in at least this much */
  private under = 0;
  within(k: number): void { if (k === this.under) return; this.under = k; this.setShut(this.told); }
  private told = 0;
  private loud(): number { return this.volume * levelOf('world') * (1 - this.shut * 0.45); }
  private open(): number { return 20000 * (700 / 20000) ** this.shut; }
  /** how shut in the ear is (0 in the open .. 1): the city outside comes through dull and quieter (Quality.hearing: src/workers/kit.ts) */
  setShut(k: number): void {
    this.told = k; this.shut = k = Math.max(k, this.under);
    if (!this.ctx || !this.walls) return;
    this.walls.frequency.setTargetAtTime(this.open(), this.ctx.currentTime, 0.15);
    this.level_();
  }

  /** the master level: the Sound row's (muted, volume) and the game's sound switch */
  private level_(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const off = !soundOn();
    if (off) this.bars?.hush();
    this.master.gain.setTargetAtTime(this.muted || off ? 0 : this.loud(), ctx.currentTime, RAMP);
    // (off: once faded, the audio context stops altogether, so the audio thread does nothing either)
    if (off) setTimeout(() => { if (!soundOn()) void ctx.suspend(); }, 400);
    else if (ctx.state === 'suspended') void ctx.resume();
  }

  /** the sounds placed (world.json `sounds`) */
  set(list: readonly SoundPlace[]): void {
    this.placed = [...list];
    this.file();
  }

  /** the placed sounds as scripts have them (src/script/kinds.ts), by their ids: how loud, 0 not at all; null: as they were placed */
  play(now: ReadonlyMap<string, number> | null): void { this.scripted = now; }
  private scripted: ReadonlyMap<string, number> | null = null;

  /** the placed sounds and the markets filed by the blocks their reach touches */
  private file(): void {
    const list = this.city ? [...this.placed, ...this.markets] : this.placed;
    this.list = [];
    this.grid = new Map();
    this.reach = 0;
    for (const p of list) {
      if (p.hidden) continue;
      const params = soundParamsFrom(p as unknown as Record<string, unknown>), i = this.list.length;
      this.list.push({ p, params, def: soundSourceOrDefault(params.sourceId), x: p.x, y: this.heightAt(p.x, p.y) + (p.lift ?? 2), z: -p.y });
      this.reach = Math.max(this.reach, params.outerRadius);
      // (filed in every block its reach touches: the camera's block then lists all it can hear)
      const r = params.outerRadius;
      for (let by = Math.floor((p.y - r) / BLOCK); by <= Math.floor((p.y + r) / BLOCK); by++) {
        for (let bx = Math.floor((p.x - r) / BLOCK); bx <= Math.floor((p.x + r) / BLOCK); bx++) {
          const k = `${bx},${by}`;
          const c = this.grid.get(k);
          if (c) c.push(i); else this.grid.set(k, [i]);
        }
      }
    }
    // (a voice whose emitter changed or went: out; the next update brings back what is still heard)
    for (const [k, v] of this.voices) if (k.startsWith('e:')) this.stopVoice(v, true);
  }

  /** the weather (src/render/weather.ts): rain 0..1, wind (m/s) */
  weather(rain: number, wind: number): void { this.rain = rain; this.wind = wind; }

  /** the nearest swarm of flies (src/render/refuse.ts): its middle, and how big it is (1 a skip's); null with none */
  flies(at: { x: number; y: number; z: number; of: number } | null): void { this.swarm = at; }

  /** a lightning flash `dist` metres off: its thunder arrives at the speed of sound */
  flash(dist = 1500 + Math.random() * 3000): void {
    if (this.ctx) this.thunderAt.push(this.ctx.currentTime + dist / 343);
  }

  /** all sound off or on, and its level (the master gain) */
  setMuted(m: boolean): void {
    this.muted = m;
    this.level_();
  }
  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1.5, v));
    this.level_();
  }
  get level(): number { return this.volume; }
  get isMuted(): boolean { return this.muted; }

  /** the city's own sound (the surf, the traffic, the markets) on or off */
  setCity(on: boolean): void {
    if (on === this.city) return;
    this.city = on;
    this.file();
  }
  get cityOn(): boolean { return this.city; }

  /** how many voices sound now */
  get playing(): number { let n = 0; for (const v of this.voices.values()) if (!v.dying) n++; return n; }

  /** the editor's only (src/editor/frame/soundView.ts): heard from a spot and not from the camera, and what is kept
   *  quiet (a placed sound by its id; true for the city's own and the weather, asked as '') */
  ear: { x: number; y: number; z: number } | null = null;
  quiet: ((id: string) => boolean) | null = null;
  private readonly at: Listener = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };

  private want = new Map<string, { gain: number; pan: number; def: SoundSourceDef; params: SoundParams }>();
  private pick: { k: string; g: number }[] = [];

  /** five times a second: who is heard, how loud, from which side */
  update(l: Listener, timeOfDay: number): void {
    if (this.ear) { const a = this.at; a.x = this.ear.x; a.y = this.ear.y; a.z = this.ear.z; a.rx = l.rx; a.rz = l.rz; l = a; }
    const ctx = this.ctx;
    // (nothing weighed or asked for while the game's sound is off: the voices fade out under the master level)
    if (!ctx || ctx.state !== 'running' || this.maxVoices <= 0 || !soundOn()) return;
    const want = this.want, now = ctx.currentTime;
    want.clear();
    // the placed sounds in this block (filed there by their reach)
    const cell = this.grid.get(`${Math.floor(l.x / BLOCK)},${Math.floor(-l.z / BLOCK)}`);
    if (cell) for (const i of cell) {
      const e = this.list[i];
      if (!isAudibleAt(timeOfDay, e.params.timeWindow)) continue;
      const dx = e.x - l.x, dy = e.y - l.y, dz = e.z - l.z, d = Math.hypot(dx, dy, dz);
      const g = soundGainAt(d, e.params) * (this.scripted?.get(e.p.id) ?? 1);
      if (g < 0.003) continue;
      // (right of the view is +1; inside the core it comes from all round)
      const side = d > 0.1 ? (dx * l.rx + dz * l.rz) / d : 0;
      const core = Math.min(1, Math.max(0, (d - e.params.innerRadius * 0.5) / Math.max(1, e.params.innerRadius)));
      want.set(`e:${e.p.id}`, { gain: g, pan: side * 0.8 * core, def: e.def, params: e.params });
    }
    // the weather's (once one is set): rain by how hard, wind by how hard it blows
    if (this.rain > 0.02) this.bed(want, 'rain', 0.5 * Math.min(1, this.rain * 1.2));
    const windy = Math.min(1, Math.max(0, (this.wind - 2) / 10));
    if (windy > 0.03) this.bed(want, 'wind', 0.45 * windy);
    // the flies over a skip: near by only, from its side
    if (this.city && this.swarm && this.flyVolume > 0) {
      const s = this.swarm, dx = s.x - l.x, dy = s.y - l.y, dz = s.z - l.z, d = Math.hypot(dx, dy, dz);
      const f = falloffGain(d, FLY_NEAR, FLY_FAR), g = FLY_GAIN * this.flyVolume * s.of * f * f;
      if (g > 0.003) want.set('c:flies', { gain: g, pan: ((dx * l.rx + dz * l.rz) / Math.max(1, d)) * 0.75, def: FLIES, params: soundParamsFrom({ sourceId: 'wind', volume: g, loop: true, pitch: 1 }) });
    }
    // the city's own: the surf and the traffic from the place worker's last answer (asked again now), the markets once
    if (this.city) {
      if (!this.marketsAsked) {
        this.marketsAsked = true;
        void place<Float32Array>({ type: 'citymarkets' }).then((m) => { this.markets = marketCrowds(m); this.file(); }).catch((e: unknown) => console.warn('sound: markets', e));
      }
      if (!this.asking) {
        this.asking = true;
        void place<{ sea: number[] | null; road: number[] | null }>({ type: 'citynear', x: l.x, y: -l.z })
          .then((r) => { this.near = r; }).catch(() => { this.near = null; }).finally(() => { this.asking = false; });
      }
      const n = this.near;
      // (the way to it east and north, as three.js has it (x, -z), against the view's right)
      const side = (d: number[]) => (d[1] * l.rx - d[2] * l.rz);
      if (n?.sea) {
        const d = Math.hypot(n.sea[0], Math.max(0, l.y)), g = 0.55 * falloffGain(d, 40, 650);
        if (g > 0.003) this.bed(want, 'ocean', g, n.sea[0] > 30 ? side(n.sea) * 0.7 : 0, 'c:surf');
      }
      if (n?.road) {
        const day = timeOfDay > 0.24 && timeOfDay < 0.9 ? 1 : 0.4;
        const d = Math.hypot(n.road[0], Math.max(0, l.y - this.heightAt(l.x, -l.z))), g = 0.38 * day * falloffGain(d, 20, 380);
        if (g > 0.003) this.bed(want, 'traffic', g, n.road[0] > 15 ? side(n.road) * 0.7 : 0, 'c:traffic');
      }
    }
    if (this.city && !this.quiet?.('')) {
      this.bars ??= new BarMusic(ctx, this.master!);
      this.bars.volume = this.musicVolume;
      this.bars.update(l, timeOfDay * 24);
    } else this.bars?.hush();
    // the loudest, up to the preset's count
    const pick = this.pick;
    pick.length = 0;
    for (const [k, w] of want) { if (this.quiet?.(k.startsWith('e:') ? k.slice(2) : '')) want.delete(k); else pick.push({ k, g: w.gain }); }
    pick.sort((a, b) => b.g - a.g);
    if (pick.length > this.maxVoices) for (let i = this.maxVoices; i < pick.length; i++) want.delete(pick[i].k);
    for (const [k, v] of this.voices) {
      if (v.dying) { if (now > v.dying) { this.teardown(v); this.voices.delete(k); } continue; }
      if (!want.has(k)) this.stopVoice(v, false);
    }
    for (const [k, w] of want) {
      let v = this.voices.get(k);
      if (v?.dying) { this.teardown(v); this.voices.delete(k); v = undefined; }
      if (!v) {
        const buf = this.buffer(w.def.id, ctx);
        if (!buf) continue;
        v = this.startVoice(k, buf, w.def, w.params, ctx);
      }
      v.level.gain.setTargetAtTime(w.gain, now, v.source.loop ? RAMP : 0.01);
      v.pan.pan.setTargetAtTime(w.pan, now, RAMP);
      // (a one-shot plays again now and then while it is heard)
      if (!v.source.loop && now > v.next) this.retrigger(v, w.def, w.params, ctx);
    }
    // thunder: a one-shot of Clay's Distant Thunder for each flash, when its sound arrives
    if (this.thunderAt.length && now >= this.thunderAt[0]) {
      this.thunderAt.shift();
      const buf = this.buffer('thunder', ctx);
      if (buf) this.oneShot(buf, soundSourceOrDefault('thunder'), 0.55 * (0.6 + Math.random() * 0.4), ctx);
    }
  }

  private bed(want: Map<string, { gain: number; pan: number; def: SoundSourceDef; params: SoundParams }>, id: string, gain: number, pan = 0, key = `w:${id}`): void {
    const def = soundSourceOrDefault(id);
    want.set(key, { gain, pan, def, params: soundParamsFrom({ sourceId: id, volume: gain, loop: true }) });
  }

  /** a preset's loop: rendered in the place worker the first time it is wanted (null until it has arrived) */
  private buffer(id: string, ctx: AudioContext): AudioBuffer | null {
    const b = this.buffers.get(id);
    if (b instanceof AudioBuffer) return b;
    if (!b && id === FLIES.id) {
      this.buffers.set(id, fetch(FLY_FILE).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then((a) => ctx.decodeAudioData(a)).then((ab) => { this.buffers.set(id, ab); return ab; })
        .catch((e: unknown) => { console.warn('sound', id, e); return null; }));
    } else if (!b) {
      this.buffers.set(id, place<Float32Array>({ type: 'soundbuf', id, rate: ctx.sampleRate }).then((s) => {
        const ab = ctx.createBuffer(1, s.length, ctx.sampleRate);
        ab.copyToChannel(s as Float32Array<ArrayBuffer>, 0);
        this.buffers.set(id, ab);
        return ab;
      }).catch((e: unknown) => { console.warn('sound', id, e); return null; }));
    }
    return null;
  }

  /** Clay's preview graph (soundPreview.ts: the loop, its filter, the swell on an LFO), then a level and a pan */
  private startVoice(key: string, buf: AudioBuffer, def: SoundSourceDef, params: SoundParams, ctx: AudioContext): Voice {
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = params.loop;
    source.playbackRate.value = params.pitch;
    const filter = ctx.createBiquadFilter();
    filter.type = def.voice.filter;
    filter.frequency.value = def.voice.hz;
    filter.Q.value = def.voice.q;
    const swell = ctx.createGain(), depth = Math.min(1, Math.max(0, def.voice.swellDepth));
    swell.gain.value = depth > 0 ? 1 - depth / 2 : 1;
    let lfo: OscillatorNode | null = null, lfoDepth: GainNode | null = null;
    if (depth > 0 && def.voice.swellHz > 0) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = def.voice.swellHz * (0.9 + Math.random() * 0.2);
      lfoDepth = ctx.createGain();
      lfoDepth.gain.value = depth / 2;
      lfo.connect(lfoDepth).connect(swell.gain);
      lfo.start();
    }
    const level = ctx.createGain();
    level.gain.value = 0;
    const pan = ctx.createStereoPanner();
    source.connect(filter).connect(swell).connect(level).connect(pan).connect(this.master!);
    // (two of the same preset do not start on the same sample)
    const own = def.id === FLIES.id;
    if (own) { source.loopStart = FLY_AT; source.loopEnd = FLY_AT + FLY_LOOP; }
    source.start(ctx.currentTime + 0.02, own ? FLY_AT + Math.random() * FLY_LOOP : Math.random() * buf.duration);
    if (!params.loop) source.stop(ctx.currentTime + 4);
    const v: Voice = { key, source, filter, swell, lfo, lfoDepth, level, pan, next: ctx.currentTime + 8 + Math.random() * 20, dying: 0 };
    this.voices.set(key, v);
    return v;
  }

  private retrigger(v: Voice, def: SoundSourceDef, params: SoundParams, ctx: AudioContext): void {
    const buf = v.source.buffer;
    this.teardown(v);
    this.voices.delete(v.key);
    if (buf) this.startVoice(v.key, buf, def, params, ctx);
  }

  private oneShot(buf: AudioBuffer, def: SoundSourceDef, gain: number, ctx: AudioContext): void {
    const v = this.startVoice(`t:${ctx.currentTime}`, buf, def, soundParamsFrom({ sourceId: def.id, loop: false }), ctx);
    v.level.gain.setTargetAtTime(gain, ctx.currentTime, 0.02);
    v.dying = ctx.currentTime + 4.2;
  }

  private stopVoice(v: Voice, now: boolean): void {
    const ctx = this.ctx!;
    v.level.gain.setTargetAtTime(0, ctx.currentTime, now ? 0.05 : FADE / 3);
    v.dying = ctx.currentTime + (now ? 0.3 : FADE * 1.5);
  }

  private teardown(v: Voice): void {
    try {
      v.source.onended = null;
      v.source.stop();
    } catch { /* already stopped */ }
    try {
      v.lfo?.stop();
      v.lfo?.disconnect();
      v.lfoDepth?.disconnect();
      v.source.disconnect(); v.filter.disconnect(); v.swell.disconnect(); v.level.disconnect(); v.pan.disconnect();
    } catch { /* detached */ }
  }
}

/** a market's crowd: Clay's Crowd Murmur from its middle, heard 230 m off, from half past five to half past seven */
function marketCrowds(m: Float32Array): SoundPlace[] {
  const def = soundSourceOrDefault('crowd').defaults, out: SoundPlace[] = [];
  for (let i = 0; i < m.length; i += 2) {
    out.push({ id: `market${i / 2}`, x: m[i], y: m[i + 1], lift: 3, sourceId: 'crowd', ...def, volume: 0.4, innerRadius: 45, outerRadius: 230,
      timeWindow: { enabled: true, start: 5.5 / 24, end: 19.5 / 24 } });
  }
  return out;
}

/** the time of day (0 midnight, 0.5 noon) the sun stands at, for the sounds' hours: Accra's tilt, as the editor's Sky
 *  sets the sun from the time (src/editor/panels/sky.tsx); at night, midnight */
const TILT = -5.6 * (Math.PI / 180);
export function timeOfDayFromSun(x: number, y: number, z: number, night: boolean): number {
  if (night) return 0;
  const len = Math.hypot(x, y, z) || 1, el = Math.asin(Math.max(-1, Math.min(1, y / len)));
  const az = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
  const cosH = Math.max(-1, Math.min(1, Math.sin(el) / Math.cos(TILT)));
  return (Math.acos(cosH) * (az < 180 ? -1 : 1)) / (Math.PI * 2) + 0.5;
}
