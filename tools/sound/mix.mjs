// The game's mixer without a page: the built wasm/accra-audio with the sound bank as built (tools/sound/bank.py: build/bank.f32, bank.json) in it, as
// the worklet runs it (src/sound/mixer.worklet.ts, mixer.ts bankTables). For the tools that time it (tools/audioprof.mjs) and listen to it (hear.mjs).
import { readFileSync } from 'node:fs';

export const RATE = 48000, ENG_REC = 12, SHOT_REC = 9, RUN_REC = 5;
const at = (p) => new URL(p, import.meta.url);
let mod, meta, bank;
/** the tables as src/sound/mixer.ts lays them out (wasm/accra-audio bank.rs TABLE_LEN) */
const LEN = 192 * 4 + 9 * 6 + 48 * 34 + 8 + 1;
function tables(t) {
  const CLIP_REC = 4, KIT_REC = 6, SET_CAP = 16, SK_REC = 34, o1 = 192 * CLIP_REC, o2 = o1 + 9 * KIT_REC, o3 = o2 + 48 * SK_REC;
  meta.clips.forEach((c, k) => t.set([c.start, c.len, c.loop ? 1 : 0, c.rpm], k * CLIP_REC));
  meta.engines.forEach((e, k) => t.set([e.idle[0], e.idle[1] ?? -1, e.drive, e.high, e.pitch, e.gain], o1 + k * KIT_REC));
  for (const [k, sets] of Object.entries(meta.shots)) sets.forEach((set, j) => { t[o2 + k * SK_REC + j] = set.length; t.set(set, o2 + k * SK_REC + 2 + j * SET_CAP); });
  for (let k = 0; k < 8; k++) t[o3 + k] = meta.runs[k] ?? -1;
  t[LEN - 1] = meta.clips.findIndex((c) => c.name === 'airbrake');
}

/** one of them, for so many one-shots at once: its exports, and views of its engine records, one-shot queue, what runs on, and output */
export function mixer(shots) {
  mod ??= new WebAssembly.Module(readFileSync(at('../../src/wasm/audio/accra_audio.wasm')));
  meta ??= JSON.parse(readFileSync(at('../../public/data/v1/sound/bank.json')));
  if (!bank) { const raw = readFileSync(at('./build/bank.f32')); bank = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4); }
  const ex = new WebAssembly.Instance(mod, {}).exports;
  ex.init(RATE, shots);
  ex.bank_alloc(bank.length, meta.rate);
  for (let o = 0; o < bank.length; o += 16384) {
    const n = Math.min(16384, bank.length - o);
    new Float32Array(ex.memory.buffer, ex.fill_ptr(), 16384).set(bank.subarray(o, o + n));
    ex.bank_fill(o, n);
  }
  tables(new Float32Array(ex.memory.buffer, ex.table_ptr(), LEN));
  ex.bank_tables();
  const view = (p, n) => new Float32Array(ex.memory.buffer, p, n);
  return { ex, eng: view(ex.eng_ptr(), 16 * ENG_REC), queue: view(ex.shot_ptr(), 32 * SHOT_REC), runs: view(ex.run_ptr(), 4 * RUN_REC), out: view(ex.out_ptr(), 256) };
}
