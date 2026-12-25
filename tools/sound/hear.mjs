// node tools/sound/hear.mjs <out folder>: the rod, the splashes and what they are to be set against, played through the game's own mixer (mix.mjs) into WAVs,
// with how loud each thing in them is (dBFS, as the mixer gives it: src/sound/mixer.ts LEVEL takes 4.4 dB off all of it). What the game writes for
// each is worked out as src/game/sound.ts and wasm/accra-sea heard.rs do. For listening to and for spectrograms; the game itself: tools/fish/rodhear.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENG_REC, mixer, RATE, RUN_REC, SHOT_REC } from './mix.mjs';

const OUT = process.argv[2]; if (!OUT) { console.log('where to?'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
/** heard.rs splash_heard, and which one-shot plays it */
const heard = (speed, mass) => {
  const blow = 0.5 * mass * speed * speed, big = mass < 0.3 ? mass / 0.3 : mass < 12 ? 1 + Math.log10(mass / 0.3) / 1.61 : 2 + Math.min(1, Math.log10(mass / 12) / 2);
  return [(Math.log10(blow + 1e-9) + 2) / 5, Math.min(2.999, Math.max(0, big))];
};
const splash = (t, name, speed, mass, dist, pan = 0) => { const [s, big] = heard(speed, mass); return { t, name, shot: [big < 1 ? 18 : 19, s, dist, pan, 0, 0, big < 1 ? big : big - 1, 0] }; };
/** at the end of the player's own line (src/game/sound.ts splash `line`) */
const line = (e) => { e.shot[2] *= Math.min(1, 0.25 + 4 / e.shot[2]); return e; };
const shot = (t, name, kind, s, dist, param = 0, pan = 0) => ({ t, name, shot: [kind, s, dist, pan, 0, 0, param, 0] });
/** what runs on: from, to (s), which, and its rate and level by how far through it is */
const run = (t, to, name, what, rate, level, dist = 1.5) => ({ t, to, name, run: (f) => [what, rate(f), level(f), dist, 0.1] });
const reel = (t, to, turns) => run(t, to, `the reel, ${turns} turns a second`, 1, () => (turns / 2.375) ** 0.6, () => 0.5 * Math.min(1, turns / 0.5));
const drag = (t, to, goes) => run(t, to, `the drag gives, ${goes} m/s`, 2, () => 0.65 + 0.4 * goes, () => 0.7 * Math.min(1, 0.3 + goes));

const SCENES = {
  // a cast, a wait, a bite, a fish played and landed
  rod: [shot(0.4, 'the rod swung', 20, 0.95, 1.8), run(0.62, 2.2, 'the line off the spool', 3, (f) => 0.5 + (20 * (1 - 0.8 * f)) / 16, (f) => 0.5 * Math.min(1, (20 * (1 - 0.8 * f)) / 8)), line(splash(2.25, 'the float lands, 30 m', 9, 0.03, 30)),
    line(shot(3.6, 'a nibble', 18, 0.25, 30, 0.1)), line(shot(4.3, 'the bite', 18, 0.5, 30, 0.6)), reel(4.9, 6.4, 1.6), drag(6.5, 8.1, 1.4), line(splash(7.2, 'the fish thrashes, 18 m', 3, 1.2, 18, 0.3)), reel(8.3, 10.6, 2.4), drag(10.7, 11.5, 0.6), reel(11.7, 13.4, 2.4),
    line(splash(12.6, 'the fish thrashes, 4 m', 3, 1.2, 4, -0.2)), splash(13.6, 'out of the water', 2, 1.2, 3), ...[14.1, 14.45, 14.75, 15.2, 15.6].map((t, k) => shot(t, 'it flaps', 22, 0.4 * (1 - k * 0.12), 1.6))],
  snapped: [drag(0.3, 1.6, 2), shot(1.65, 'the line breaks', 21, 0.55, 1.8)],
  splashes: [splash(0.3, 'a drop of a sinker, 2 m', 3, 0.03, 2), splash(1.3, 'a halfbeak falls back, 6 m', 4, 0.08, 6), splash(2.3, 'a mullet falls back, 6 m', 5, 0.8, 6), splash(3.6, 'a dolphinfish falls back, 10 m', 7, 9, 10), splash(5, 'a foot in the shallows, 3 m', 1.6, 6, 3),
    splash(6, "a swimmer's hand, 5 m", 2.5, 2.5, 5), splash(7.2, 'somebody off a jetty, 5 m', 5.4, 75, 5), splash(9.4, 'a car off a quay, 15 m', 9, 1300, 15), shot(11.8, 'a hull slaps, 12 m', 19, 0.6, 12, 1.4), shot(11.8, 'and its thud', 4, 0.4, 12)],
  // what the game had before, to set them against
  against: [{ t: 0, to: 3, name: 'an okada ridden by, 8 m', eng: [7, 9, 4000, 3, 8] }, { t: 3.3, to: 6.3, name: 'a car idles, 4 m', eng: [0, 0, 800, 1, 4] }, shot(6.6, 'a car door, 3 m', 15, 1, 3), shot(8, 'a light crash, 8 m', 1, 0.3, 8), shot(10, 'a heavy crash, 8 m', 1, 0.9, 8)],
};
const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf').padStart(6);
for (const [name, list] of Object.entries(SCENES)) {
  const secs = Math.max(...list.map((e) => (e.to ?? e.t) + 1.6)), n = Math.ceil((secs * RATE) / 128), pcm = new Float32Array(n * 256), { ex, eng, queue, runs, out } = mixer(16), todo = [...list].filter((e) => e.shot).sort((a, b) => a.t - b.t);
  let seed = 7, id = 0;
  for (let k = 0; k < n; k++) {
    const t = (k * 128) / RATE;
    if (k % 2 === 0) {
      runs.fill(0); eng.fill(0);
      let r = 0;
      list.forEach((e, i) => { if (t < e.t || t >= e.to) return; if (e.run) runs.set(e.run((t - e.t) / (e.to - e.t)), r++ * RUN_REC); else if (e.eng) { const [kind, speed, rpm, gear, dist] = e.eng; eng.set([i + 1, kind, 4711, speed, speed ? 0.6 : 0, rpm, gear, dist, 0, 0, 1, 1], 12 * ENG_REC); } });
      ex.eng_update();
      let m = 0;
      while (todo[0]?.t <= t) { const s = todo.shift().shot.slice(); s[4] = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8; queue.set(s, m++ * SHOT_REC); id++; }
      if (m) ex.shots(m);
    }
    ex.render(128);
    for (let i = 0; i < 128; i++) { pcm[(k * 128 + i) * 2] = out[i]; pcm[(k * 128 + i) * 2 + 1] = out[128 + i]; }
  }
  const h = Buffer.alloc(44), body = Buffer.from(pcm.buffer);
  h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40);
  writeFileSync(join(OUT, `${name}.wav`), Buffer.concat([h, body]));
  console.log(`${name}: ${secs.toFixed(1)} s`);
  for (const e of list) {
    const a = Math.round(e.t * RATE) * 2, b = Math.min(pcm.length, Math.round(Math.min(e.to ?? e.t + 0.6) * RATE) * 2);
    let peak = 0, sum = 0; for (let i = a; i < b; i++) { peak = Math.max(peak, Math.abs(pcm[i])); sum += pcm[i] * pcm[i]; }
    // (the loudest tenth of a second of it)
    let most = 0; for (let i = a; i < b; i += 960) { let s = 0; for (let j = i; j < Math.min(b, i + 9600); j++) s += pcm[j] * pcm[j]; most = Math.max(most, Math.sqrt(s / 9600)); }
    console.log(`  ${e.t.toFixed(1).padStart(5)} s  ${e.name.padEnd(40)} peak ${db(peak)}   loudest 0.1 s ${db(most)}${e.shot ? `   (${e.shot[1].toFixed(2)})` : ''}`);
  }
}
