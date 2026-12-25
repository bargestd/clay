// The audio thread's cost of the engines and one-shots (src/wasm/audio/accra_audio.wasm, as the worklet runs it, in
// V8): µs a 128-sample render quantum with each preset's caps all sounding (its engineVoices street engines plus the
// game's four, its sfxVoices one-shots kept going, a fishing reel and its line), against the quantum's 2.67 ms at 48 kHz. Timed as the CPU the
// process used (process.cpuUsage), not the wall clock: on a loaded machine the clock also counts the time node was not
// running at all, which the worklet's real-time thread does not wait out. Plays the sound bank as built
// (tools/sound/bank.py: tools/sound/build/bank.f32, public/data/v1/sound/bank.json).
//
//   node tools/audioprof.mjs [--secs=10]
import { ENG_REC, mixer, RATE, RUN_REC, SHOT_REC } from './sound/mix.mjs';

const secs = Number(process.argv.find((a) => a.startsWith('--secs='))?.slice(7) ?? 10);
const PRESETS = { low: [3, 4], medium: [5, 6], high: [8, 10], ultra: [12, 16] };

function run(engines, shots) {
  const { ex, eng, queue: q, runs } = mixer(shots);
  // (a rod played, its reel wound and its line running: three of what runs on, more than there ever are at once)
  for (let k = 0; k < 3; k++) runs.set([k + 1, 1.1, 0.5, 2, 0.2], k * RUN_REC);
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
