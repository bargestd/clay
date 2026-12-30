// the desk's numbers against docs/research/railways/04-the-train.md section 7: node docs/research/train/check.mjs
import './page/desk.js';
const { make, step, lock } = globalThis.Desk; const dt = 1 / 120;
const z = make([0, 5000]); console.log('locked at first:', lock(z)); z.lever = 1; for (let i = 0; i < 600; i++) step(z, dt); console.log('moved while locked', z.s, z.v);
z.starting = 1; z.release = false; z.reverser = 1; z.vigilance = false; for (let i = 0; i < 600; i++) step(z, dt); z.v = 0; z.s = 0; z.pull = 0;
let t = 0; const want = [30, 60, 80, 100]; while (want.length && t < 300) { step(z, dt); t += dt; if (z.v * 3.6 >= want[0]) console.log(want.shift(), 'km/h at', t.toFixed(1), 's', z.s.toFixed(0), 'm gear', z.gear); }
for (const [n, f] of [['service', (q) => q.lever = -1], ['emergency', (q) => { q.lever = 0; q.emergency = true; }]]) { const q = { ...z, v: 100 / 3.6, s: 0, brake: 0, pull: 0 }; f(q); let k = 0; while (q.v > 0 && k++ < 1e5) step(q, dt); console.log(n, 'stop from 100:', q.s.toFixed(0), 'm', (k * dt).toFixed(1), 's'); }
const w = { ...z, vigilance: true, alert: 0, v: 20, lever: 0, brake: 0 }; let m = 0; while (!w.emergency && m < 60) { step(w, dt); m += dt; } console.log('vigilance brake after', m.toFixed(1), 's');
const s = make([0, 1000]); Object.assign(s, { engine: true, release: false, doors: 0, reverser: 1, lever: 1, wet: true }); let slipped = false; for (let i = 0; i < 1200; i++) { step(s, dt); slipped ||= s.slip; } console.log('wet full power slips', slipped, 'NaN', Number.isNaN(s.v));
