// The audio thread's end of the sound bus (src/sound/bus.ts): an AudioWorkletProcessor that runs wasm/accra-audio.
// Every other render quantum (2.7 ms at 48 kHz) it copies the engine records the workers wrote (each writer's block
// only when its sequence says it is whole) and any new one-shots from both rings into the module, then has it render
// 128 samples. The sound bank (the page decodes it once: src/sound/mixer.ts) arrives in pieces and goes into the
// module a slice a quantum (FILL samples: about 30 µs), so its loading never holds up a quantum; nothing plays from it
// until it is all in, with its tables. No allocation here after that, and no main thread in the loop.
import { BUS_BYTES, busViews, ENG_CAP, ENG_REC, ENG_STREET, HDR, HEAR_LEN, RUN_CAP, RUN_REC, SHOT_REC, SHOT_RING, type BusViews } from './bus';

interface Exports {
  memory: WebAssembly.Memory;
  init(rate: number, shots: number): void;
  eng_ptr(): number;
  eng_update(): void;
  run_ptr(): number;
  hear_ptr(): number;
  shot_ptr(): number;
  shots(n: number): void;
  out_ptr(): number;
  render(n: number): void;
  set_master(v: number): void;
  bank_alloc(n: number, rate: number): void;
  fill_ptr(): number;
  bank_fill(at: number, n: number): void;
  table_ptr(): number;
  bank_tables(): void;
  engines_on(): number;
  shots_on(): number;
}

/** what the page gives it (src/sound/mixer.ts) */
export interface MixerOptions { module: WebAssembly.Module | null; bytes: ArrayBuffer | null; sab: SharedArrayBuffer; shots: number }
/** the bank, once decoded, in messages: its length and rate first, then its samples in pieces (`at` on), then its
 *  tables (wasm/accra-audio bank.rs, the decoder's delay already counted in) */
export type BankMsg = { alloc: number; rate: number } | { piece: Float32Array; at: number } | { table: Float32Array };

const scope = globalThis as unknown as {
  sampleRate: number;
  registerProcessor(name: string, ctor: unknown): void;
  AudioWorkletProcessor: new (o?: unknown) => { readonly port: MessagePort };
};

/** the module's one-shot queue (wasm/accra-audio layout.rs SHOT_Q), its fill buffer (lib.rs FILL) */
const SHOT_Q = 32;
const FILL = 16384;
/** each ring's count in the header */
const COUNTS = [HDR.shots, HDR.streetShots, HDR.pageShots];

class Mixer extends scope.AudioWorkletProcessor {
  private readonly ex: Exports;
  private readonly bus: BusViews;
  private table!: Float32Array;
  private queue!: Float32Array;
  private runs!: Float32Array;
  private hear!: Float32Array;
  private outL!: Float32Array;
  private outR!: Float32Array;
  private readonly street = new Float32Array(ENG_STREET * ENG_REC);
  private readonly game = new Float32Array((ENG_CAP - ENG_STREET) * ENG_REC);
  private readonly going = new Float32Array(RUN_CAP * RUN_REC);
  /** how far each ring has been read: the game's, the street's, the page's */
  private readonly read = [0, 0, 0];
  private q = 0;
  /** the bank's pieces on their way in, how far into the first one, its tables when they have come */
  private readonly pieces: { piece: Float32Array; at: number }[] = [];
  private pieceAt = 0;
  private tablesIn: Float32Array | null = null;
  private bankLen = 0;
  private bankIn = 0;

  constructor(o: { processorOptions: MixerOptions }) {
    super();
    const p = o.processorOptions;
    const mod = p.module ?? new WebAssembly.Module(p.bytes!);
    this.ex = new WebAssembly.Instance(mod, {}).exports as unknown as Exports;
    this.ex.init(scope.sampleRate, p.shots);
    this.views();
    this.bus = busViews(p.sab);
    if (p.sab.byteLength < BUS_BYTES) throw new Error('sound bus too small');
    COUNTS.forEach((c, k) => { this.read[k] = Atomics.load(this.bus.hdr, c); });
    this.port.onmessage = (e: MessageEvent<{ master?: number; stats?: boolean; bank?: BankMsg }>) => {
      if (e.data.master !== undefined) this.ex.set_master(e.data.master);
      if (e.data.stats) this.port.postMessage({ engines: this.ex.engines_on(), shots: this.ex.shots_on(), bank: this.bankLen ? this.bankIn / this.bankLen : 0 });
      const b = e.data.bank;
      if (!b) return;
      if ('alloc' in b) {
        this.bankLen = b.alloc;
        this.bankIn = 0;
        this.ex.bank_alloc(b.alloc, b.rate);
        // (the module's memory grew for it: every view into it is made again)
        this.views();
      } else if ('piece' in b) this.pieces.push(b);
      else this.tablesIn = b.table;
    };
  }

  private views(): void {
    const mem = this.ex.memory.buffer;
    this.table = new Float32Array(mem, this.ex.eng_ptr(), ENG_CAP * ENG_REC);
    this.queue = new Float32Array(mem, this.ex.shot_ptr(), SHOT_Q * SHOT_REC);
    this.runs = new Float32Array(mem, this.ex.run_ptr(), RUN_CAP * RUN_REC);
    this.hear = new Float32Array(mem, this.ex.hear_ptr(), HEAR_LEN);
    this.outL = new Float32Array(mem, this.ex.out_ptr(), 128);
    this.outR = new Float32Array(mem, this.ex.out_ptr() + 128 * 4, 128);
  }

  /** a slice of the bank into the module; once all of it is in, its tables */
  private load(): void {
    const mem = this.ex.memory.buffer;
    const p = this.pieces[0];
    if (p) {
      const n = Math.min(FILL, p.piece.length - this.pieceAt);
      new Float32Array(mem, this.ex.fill_ptr(), FILL).set(p.piece.subarray(this.pieceAt, this.pieceAt + n));
      this.ex.bank_fill(p.at + this.pieceAt, n);
      this.pieceAt += n;
      this.bankIn += n;
      if (this.pieceAt >= p.piece.length) { this.pieces.shift(); this.pieceAt = 0; }
    } else if (this.tablesIn && this.bankIn >= this.bankLen) {
      new Float32Array(mem, this.ex.table_ptr(), this.tablesIn.length).set(this.tablesIn);
      this.ex.bank_tables();
      this.tablesIn = null;
    }
  }

  /** a writer's block, if it was whole while copied (else last time's stands) */
  private take(seq: number, from: Float32Array, to: Float32Array, into: Float32Array, at: number): void {
    const s0 = Atomics.load(this.bus.hdr, seq);
    if (s0 & 1) return;
    to.set(from);
    if (Atomics.load(this.bus.hdr, seq) !== s0) return;
    into.set(to, at);
  }

  /** the one-shots written to a ring (0 the game's, 1 the street's, 2 the page's) since last time into the queue from `k0`; returns
   *  how many the queue holds now */
  private ring(which: number, k0: number): number {
    const ring = which === 2 ? this.bus.pageRing : which ? this.bus.streetRing : this.bus.ring;
    const written = Atomics.load(this.bus.hdr, COUNTS[which]);
    let read = this.read[which];
    let k = k0;
    if (written - read > SHOT_RING) read = written - SHOT_RING;
    while (read < written && k < SHOT_Q) {
      const o = (read % SHOT_RING) * SHOT_REC;
      this.queue.set(ring.subarray(o, o + SHOT_REC), k * SHOT_REC);
      read++;
      k++;
    }
    this.read[which] = read;
    return k;
  }

  process(_in: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const n = out[0].length;
    if (this.pieces.length || this.tablesIn) this.load();
    if ((this.q++ & 1) === 0) {
      const eng = this.bus.eng;
      this.take(HDR.streetSeq, eng.subarray(0, ENG_STREET * ENG_REC), this.street, this.table, 0);
      this.take(HDR.gameSeq, eng.subarray(ENG_STREET * ENG_REC), this.game, this.table, ENG_STREET * ENG_REC);
      this.take(HDR.gameSeq, this.bus.runs, this.going, this.runs, 0);
      // (single numbers, each eased where it is heard: half of an old set and half of a new one says nothing wrong)
      this.hear.set(this.bus.hear);
      this.ex.eng_update();
      const k = this.ring(1, this.ring(2, this.ring(0, 0)));
      if (k) this.ex.shots(k);
    }
    this.ex.render(n);
    out[0].set(n === 128 ? this.outL : this.outL.subarray(0, n));
    if (out.length > 1) out[1].set(n === 128 ? this.outR : this.outR.subarray(0, n));
    return true;
  }
}

scope.registerProcessor('accra-mixer', Mixer);
