// The audio thread's cost of the engines and one-shots (src/wasm/audio/accra_audio.wasm, as the worklet runs it, in
// V8): µs a 128-sample render quantum with each preset's caps all sounding (its engineVoices street engines plus the
// game's four, its sfxVoices one-shots kept going), against the quantum's 2.67 ms at 48 kHz. Timed as the CPU the
// process used (process.cpuUsage), not the wall clock: on a loaded machine the clock also counts the time node was not
// running at all, which the worklet's real-time thread does not wait out. Plays the sound bank as built
// (tools/sound/bank.py: tools/sound/build/bank.f32, public/data/v1/sound/bank.json).
//
//   node tools/audioprof.mjs [--secs=10]
import { readFileSync } from 'node:fs';

const secs = Number(process.argv.find((a) => a.startsWith('--secs='))?.slice(7) ?? 10);
const RATE = 48000, ENG_REC = 12, SHOT_REC = 8;
const PRESETS = { low: [3, 4], medium: [5, 6], high: [8, 10], ultra: [12, 16] };
const mod = new WebAssembly.Module(readFileSync(new URL('../src/wasm/audio/accra_audio.wasm', import.meta.url)));
const meta = JSON.parse(readFileSync(new URL('../public/data/v1/sound/bank.json', import.meta.url)));
const raw = readFileSync(new URL('./sound/build/bank.f32', import.meta.url));
const bank = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
/** the tables as src/sound/mixer.ts lays them out (wasm/accra-audio bank.rs) */
function tables(t) {
  const CLIP_REC = 4, KIT_REC = 6, SET_CAP = 16, SK_REC = 34, o1 = 128 * CLIP_REC, o2 = o1 + 8 * KIT_REC;
  meta.clips.forEach((c, k) => t.set([c.start, c.len, c.loop ? 1 : 0, c.rpm], k * CLIP_REC));
  meta.engines.forEach((e, k) => t.set([e.idle[0], e.idle[1] ?? -1, e.drive, e.high, e.pitch, e.gain], o1 + k * KIT_REC));
  for (const [k, sets] of Object.entries(meta.shots)) sets.forEach((set, j) => { t[o2 + k * SK_REC + j] = set.length; t.set(set, o2 + k * SK_REC + 2 + j * SET_CAP); });
  t[t.length - 1] = meta.clips.findIndex((c) => c.name === 'airbrake');
}

function run(engines, shots) {
  const ex = new WebAssembly.Instance(mod, {}).exports;
  ex.init(RATE, shots);
  ex.bank_alloc(bank.length, meta.rate);
  for (let at = 0; at < bank.length; at += 16384) {
    const n = Math.min(16384, bank.length - at);
    new Float32Array(ex.memory.buffer, ex.fill_ptr(), 16384).set(bank.subarray(at, at + n));
    ex.bank_fill(at, n);
  }
  tables(new Float32Array(ex.memory.buffer, ex.table_ptr(), 128 * 4 + 8 * 6 + 24 * 34 + 1));
  ex.bank_tables();
  const eng = new Float32Array(ex.memory.buffer, ex.eng_ptr(), 16 * ENG_REC);
  const q = new Float32Array(ex.memory.buffer, ex.shot_ptr(), 32 * SHOT_REC);
  const slots = [...Array.from({ length: engines }, (_, i) => i), 12, 13, 14, 15];
  const n = Math.round((secs * RATE) / 128);
  let t = 0, worst = 0, started = 0;
  for (let k = 0; k < n; k++) {
    const time = (k * 128) / RATE;
    if (k % 2 === 0) {
      slots.forEach((s, i) => {
        const r = s * ENG_REC, x = -60 + ((time * 12 + i * 17) % 120);
        eng[r] = 1 + i; eng[r + 1] = i % 8; eng[r + 2] = 1000 + i * 77; eng[r + 3] = 12; eng[r + 4] = 0.5;
        eng[r + 5] = 3000; eng[r + 6] = 3; eng[r + 7] = Math.hypot(x, 6); eng[r + 8] = x / Math.hypot(x, 6); eng[r + 9] = 0;
        eng[r + 10] = s >= 12 ? 1 : 0; eng[r + 11] = 1;
      });
      ex.eng_update();
      // (a new one-shot whenever one ends, so all `shots` keep sounding: a crash, glass, a clang, an argument in turn)
      let m = 0;
      while (ex.shots_on() + m < shots && m < 32) {
        const kinds = [1, 2, 11, 9, 8, 4];
        q.set([kinds[started % kinds.length], 1, 8, 0, started, 0, 120, 3], m * SHOT_REC);
        m++; started++;
      }
      if (m) ex.shots(m);
    }
    const c0 = process.cpuUsage();
    ex.render(128);
    const c1 = process.cpuUsage(c0);
    const dt = (c1.user + c1.system) / 1000;
    if (k > 100) { t += dt; worst = Math.max(worst, dt); }
  }
  return { mean: (t / (n - 101)) * 1000, worst: worst * 1000, on: ex.engines_on() };
}

console.log(`audio thread, ${secs} s per preset, µs a 128-sample quantum (budget 2667 at 48 kHz)`);
for (const [name, [e, s]] of Object.entries(PRESETS)) {
  const r = run(e, s);
  console.log(`${name.padEnd(7)} ${String(e + 4).padStart(2)} engines ${String(s).padStart(2)} one-shots: mean ${r.mean.toFixed(1)} µs (${((r.mean / 2667) * 100).toFixed(2)}%), worst ${r.worst.toFixed(0)} µs`);
}
