// The street's and the game's engines, impacts and voices (Quality.engineVoices, engineReach, sfxVoices): the page's
// part. It makes the sound bus (src/sound/bus.ts), and on the first key or pointer press (browsers allow sound only
// after one) an audio context with the mixer worklet (src/sound/mixer.worklet.ts running wasm/accra-audio), then
// tells the street-life and game workers where the bus is; from then on they write into it and the audio thread reads
// it, and the main thread does nothing a frame. The game's sound switch (src/sound/master.ts) turns the level down,
// tells the workers to stop writing and suspends the context.
//
// What it plays are recordings (tools/sound/bank.py: public/data/v1/sound/bank.mp3, 2.1 MB, and bank.json): fetched
// once sound starts, decoded at the bank's own rate (an offline context: the browser's decoder, off the main thread),
// and handed to the worklet a piece a frame (a 2 MB copy each), with the tables saying where each clip is.
//
// Needs the page cross-origin isolated (SharedArrayBuffer), as the game's own shared memory does; without it there are
// no engines (the ambience and the horns still play).
import workletUrl from './mixer.worklet.ts?worker&url';
import wasmUrl from '../wasm/audio/accra_audio.wasm?url';
import { BUS_BYTES, ENG_GAME, type SoundMsg } from './bus';
import { onSoundOn, soundOn } from './master';
import { levelOf, onLevels } from '../game/kit/settings';
import { menusIn } from './menu';
import { pageSound } from './page';
import type { BankMsg, MixerOptions } from './mixer.worklet';

/** the sound bank (tools/sound/bank.py) */
const BANK = `${import.meta.env.BASE_URL}data/v1/sound/`;
/** the bank's tables (wasm/accra-audio bank.rs: CLIP_*, KIT_*, SK_*, TABLE_LEN) */
const CLIP_CAP = 192, CLIP_REC = 4, KIT_CAP = 9, KIT_REC = 6, SK_CAP = 48, SET_CAP = 16, SK_REC = 2 + 2 * SET_CAP, RUNS = 8;
const TABLE_LEN = CLIP_CAP * CLIP_REC + KIT_CAP * KIT_REC + SK_CAP * SK_REC + RUNS + 1;
interface BankMeta {
  rate: number; sync: number;
  clips: { name: string; start: number; len: number; loop: boolean; rpm: number }[];
  engines: { idle: number[]; drive: number; high: number; pitch: number; gain: number }[];
  shots: Record<string, [number[], number[]]>;
  runs: number[];
}

/** the tables the module reads, every clip `delta` samples on (where the decoder put the bank's opening click) */
function bankTables(m: BankMeta, delta: number): Float32Array {
  const t = new Float32Array(TABLE_LEN);
  m.clips.slice(0, CLIP_CAP).forEach((c, k) => t.set([c.start + delta, c.len, c.loop ? 1 : 0, c.rpm], k * CLIP_REC));
  let o = CLIP_CAP * CLIP_REC;
  m.engines.slice(0, KIT_CAP).forEach((e, k) => t.set([e.idle[0], e.idle[1] ?? -1, e.drive, e.high, e.pitch, e.gain], o + k * KIT_REC));
  o += KIT_CAP * KIT_REC;
  for (const [k, sets] of Object.entries(m.shots)) {
    const r = o + Number(k) * SK_REC;
    if (Number(k) >= SK_CAP) continue;
    sets.forEach((set, j) => {
      t[r + j] = Math.min(SET_CAP, set.length);
      t.set(set.slice(0, SET_CAP), r + 2 + j * SET_CAP);
    });
  }
  o += SK_CAP * SK_REC;
  for (let k = 0; k < RUNS; k++) t[o + k] = m.runs[k] ?? -1;
  t[TABLE_LEN - 1] = m.clips.findIndex((c) => c.name === 'airbrake');
  return t;
}

/** the mixer's level against the ambience (Kobina, 27 Oct: "too loud"; the recordings are evened out in tools/sound/bank.py) */
const LEVEL = 0.6;

/** a worker that writes into the bus */
export interface SoundTarget { sound(m: SoundMsg): void }

const shareable = (): boolean => typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;

async function compile(): Promise<WebAssembly.Module | null> {
  try {
    return await WebAssembly.compileStreaming(fetch(wasmUrl));
  } catch {
    // (served without application/wasm)
    try { return await WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer()); } catch { return null; }
  }
}

export class SoundMixer {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private out: GainNode | null = null;
  private readonly sab: SharedArrayBuffer | null;
  private starting = false;
  private readonly targets: { t: SoundTarget; game: boolean }[] = [];
  private live = false;
  /** engines and one-shots sounding (the audio thread's answer to `poll`) */
  engines = 0;
  shots = 0;
  /** how much of the bank the audio thread has (0 .. 1) */
  bankIn = 0;

  constructor(private readonly voices: number, private readonly reach: number, private readonly shotCap: number, private readonly splashes = 0) {
    this.sab = shareable() ? new SharedArrayBuffer(BUS_BYTES) : null;
    if (!this.sab) {
      console.info('sound: the page is not cross-origin isolated, so no engines');
      return;
    }
    const wake = () => { if (soundOn()) this.start(); };
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', wake, { passive: true });
    onSoundOn((on) => this.level(on));
  }

  /** a worker that writes into the bus (`game`: the game's records, else the street's); told once sound runs */
  attach(t: SoundTarget, game: boolean): void {
    this.targets.push({ t, game });
    if (this.live) t.sound(this.msg(game, true));
  }

  private msg(game: boolean, on: boolean): SoundMsg {
    return { type: 'sound', sab: on ? this.sab : null, voices: game ? ENG_GAME : this.voices, reach: this.reach, splashes: this.splashes };
  }

  private send(on: boolean): void {
    if (on === this.live) return;
    this.live = on;
    pageSound.set(on ? this.sab : null, this.splashes);
    for (const { t, game } of this.targets) t.sound(this.msg(game, on));
  }

  private start(): void {
    const ctx0 = this.ctx;
    if (ctx0) {
      if (ctx0.state === 'suspended') void ctx0.resume();
      return;
    }
    if (this.starting || !this.sab) return;
    this.starting = true;
    let ctx: AudioContext;
    try {
      // (made and resumed inside the press itself, before anything is awaited, or it stays suspended; at 48 kHz
      // whatever the device runs at: a 96 kHz device would double the synthesis for nothing heard, and the browser's
      // resampling to it costs far less)
      ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
      void ctx.resume();
    } catch {
      return;
    }
    this.ctx = ctx;
    menusIn(ctx);
    const sab = this.sab;
    void Promise.all([ctx.audioWorklet.addModule(workletUrl), compile()]).then(async ([, module]) => {
      let node: AudioWorkletNode;
      const make = (o: MixerOptions) => new AudioWorkletNode(ctx, 'accra-mixer', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: o });
      try {
        if (!module) throw new Error('not compiled');
        node = make({ module, bytes: null, sab, shots: this.shotCap });
      } catch {
        // (a browser that cannot hand a compiled module to the worklet: the bytes, compiled there)
        node = make({ module: null, bytes: await (await fetch(wasmUrl)).arrayBuffer(), sab, shots: this.shotCap });
      }
      const out = ctx.createGain();
      out.gain.value = soundOn() ? LEVEL * levelOf('effects') : 0;
      onLevels(() => { if (soundOn()) out.gain.setTargetAtTime(LEVEL * levelOf('effects'), ctx.currentTime, 0.05); });
      node.connect(out).connect(ctx.destination);
      node.port.onmessage = (e: MessageEvent<{ engines: number; shots: number; bank: number }>) => { this.engines = e.data.engines; this.shots = e.data.shots; this.bankIn = e.data.bank; };
      this.node = node;
      this.out = out;
      if (soundOn()) this.send(true);
      await this.bank(node);
    }).catch((e: unknown) => console.warn('sound: mixer', e));
  }

  /** the recordings: fetched, decoded at their own rate, handed over a piece a frame, then where each clip is */
  private async bank(node: AudioWorkletNode): Promise<void> {
    const [meta, bytes] = await Promise.all([
      fetch(BANK + 'bank.json').then((r) => r.json() as Promise<BankMeta>),
      fetch(BANK + 'bank.mp3').then((r) => { if (!r.ok) throw new Error(`bank.mp3: HTTP ${r.status}`); return r.arrayBuffer(); }),
    ]);
    const buf = await new OfflineAudioContext(1, 1, meta.rate).decodeAudioData(bytes);
    // (the click the bank opens with, where the decoder put it: an MP3 decoder may add a delay)
    const head = new Float32Array(Math.min(buf.length, meta.rate));
    buf.copyFromChannel(head, 0, 0);
    let at = 0;
    for (let i = 1; i < head.length; i++) if (Math.abs(head[i]) > Math.abs(head[at])) at = i;
    const send = (b: BankMsg, t: Transferable[] = []) => node.port.postMessage({ bank: b }, t);
    send({ alloc: buf.length, rate: meta.rate });
    const PIECE = 1 << 19;
    for (let o = 0; o < buf.length; o += PIECE) {
      const piece = new Float32Array(Math.min(PIECE, buf.length - o));
      buf.copyFromChannel(piece, 0, o);
      send({ piece, at: o }, [piece.buffer]);
      await new Promise((r) => setTimeout(r, 16));
    }
    const table = bankTables(meta, at - meta.sync);
    send({ table }, [table.buffer]);
  }

  /** the game's sound switch: off, the level down, the workers stop writing and the audio thread stops */
  private level(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.out) return;
    this.out.gain.setTargetAtTime(on ? LEVEL * levelOf('effects') : 0, ctx.currentTime, 0.08);
    if (on) {
      void ctx.resume();
      this.send(true);
    } else {
      this.send(false);
      setTimeout(() => { if (!soundOn()) void ctx.suspend(); }, 400);
    }
  }

  /** ask the audio thread how many sound (the overlay, now and then) */
  poll(): void {
    this.node?.port.postMessage({ stats: true });
  }
}
