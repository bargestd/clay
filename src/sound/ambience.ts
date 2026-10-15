// The city's ambient sound (the editor's Sound tool, Clay's Sound made the game's): the sounds placed in the editor,
// each one of Clay's presets (src/editor/vendor/sculptor/modules/sound/soundCatalogue.ts, synthesised: no audio files)
// heard as Clay's preview plays it (a loop through a filter, a slow swell, a level), at Clay's raised-cosine falloff
// from where the camera is, panned left or right of the view, in the hours it is set to play; and the weather's own:
// rain by how hard it rains, wind by how hard it blows, thunder a second or few after each flash.
//
// What it costs: no main-thread work a frame. Five times a second the emitters in the 500 m blocks round the camera
// (a grid: never the whole list) are weighed, the loudest Quality.sounds of them kept playing and the others faded out,
// and each playing one's level and pan set (a few AudioParam ramps). The sound itself is the audio thread's: a loop,
// a filter, two gains, an oscillator and a panner a voice. Each preset's three-second loop is rendered once in the
// place worker. Browsers let a page make sound only after the user has touched it: nothing starts before then.
import { place } from '../render/placeWorker';
import { isAudibleAt, soundGainAt, soundParamsFrom, soundSourceOrDefault, type SoundParams, type SoundSourceDef } from '../editor/vendor/sculptor/modules/sound/soundCatalogue';
import type { SoundPlace } from '../data/worldEdits';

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
  private muted = false;

  constructor(private readonly maxVoices: number, private readonly heightAt: (x: number, y: number) => number) {
    const wake = () => {
      try {
        if (!this.ctx) {
          this.ctx = new AudioContext();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : 1;
          this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') void this.ctx.resume();
      } catch { /* no audio on this device */ }
    };
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', wake, { passive: true });
  }

  /** the sounds placed (world.json `sounds`) */
  set(list: readonly SoundPlace[]): void {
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

  /** a lightning flash `dist` metres off: its thunder arrives at the speed of sound */
  flash(dist = 1500 + Math.random() * 3000): void {
    if (this.ctx) this.thunderAt.push(this.ctx.currentTime + dist / 343);
  }

  /** all sound off or on (the master level) */
  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, RAMP);
  }

  /** how many voices sound now */
  get playing(): number { let n = 0; for (const v of this.voices.values()) if (!v.dying) n++; return n; }

  private want = new Map<string, { gain: number; pan: number; def: SoundSourceDef; params: SoundParams }>();
  private pick: { k: string; g: number }[] = [];

  /** five times a second: who is heard, how loud, from which side */
  update(l: Listener, timeOfDay: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.maxVoices <= 0) return;
    const want = this.want, now = ctx.currentTime;
    want.clear();
    // the placed sounds in this block (filed there by their reach)
    const cell = this.grid.get(`${Math.floor(l.x / BLOCK)},${Math.floor(-l.z / BLOCK)}`);
    if (cell) for (const i of cell) {
      const e = this.list[i];
      if (!isAudibleAt(timeOfDay, e.params.timeWindow)) continue;
      const dx = e.x - l.x, dy = e.y - l.y, dz = e.z - l.z, d = Math.hypot(dx, dy, dz);
      const g = soundGainAt(d, e.params);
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
    // the loudest, up to the preset's count
    const pick = this.pick;
    pick.length = 0;
    for (const [k, w] of want) pick.push({ k, g: w.gain });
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

  private bed(want: Map<string, { gain: number; pan: number; def: SoundSourceDef; params: SoundParams }>, id: string, gain: number): void {
    const def = soundSourceOrDefault(id);
    want.set(`w:${id}`, { gain, pan: 0, def, params: soundParamsFrom({ sourceId: id, volume: gain, loop: true }) });
  }

  /** a preset's loop: rendered in the place worker the first time it is wanted (null until it has arrived) */
  private buffer(id: string, ctx: AudioContext): AudioBuffer | null {
    const b = this.buffers.get(id);
    if (b instanceof AudioBuffer) return b;
    if (!b) {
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
    source.start(ctx.currentTime + 0.02, Math.random() * buf.duration);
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

/** the time of day (0 midnight, 0.5 noon) the sun stands at, for the sounds' hours: Accra's tilt, as the editor's Sky
 *  sets the sun from the time (src/editor/modules/world.tsx); at night, midnight */
const TILT = -5.6 * (Math.PI / 180);
export function timeOfDayFromSun(x: number, y: number, z: number, night: boolean): number {
  if (night) return 0;
  const len = Math.hypot(x, y, z) || 1, el = Math.asin(Math.max(-1, Math.min(1, y / len)));
  const az = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
  const cosH = Math.max(-1, Math.min(1, Math.sin(el) / Math.cos(TILT)));
  return (Math.acos(cosH) * (az < 180 ? -1 : 1)) / (Math.PI * 2) + 0.5;
}
