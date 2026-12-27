// Sound indoors and behind walls (Quality.hearing; docs/game/kit.md 11), in the city itself: all over a site with covered floors,
// how shut in the ear is; a car's engine heard from all round, with and without a wall
// between; and what the rays cost the game worker's step, switched on and off in the one page. About a minute.
//   node tools/hearcheck.mjs [--url=http://localhost:5173/] [--at=5.545488,-0.204843 (the Supreme Court)] [--step=9]
import { launchGpuBrowser } from './lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5173/'), at = opt('at', '5.545488,-0.204843'), step = Number(opt('step', '9'));
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const b = await launchGpuBrowser({ args: ['--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 800, height: 500 } });
  await p.goto(`${url}?q=low&veg=0&qset=sounds:0,engineVoices:4,sfxVoices:4,hearing:4#@${at},60,0,-35`);
  await p.waitForFunction(() => window.__accra?.editor?.host && window.__accra.mixer, null, { timeout: 90000 });
  await p.evaluate(() => window.__accra.idle(60000));
  await p.evaluate(() => window.__accra.editor.host.play());
  await p.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 60000 });
  await p.mouse.click(400, 250); // (a browser keeps sound shut until a press)
  await p.waitForTimeout(5000);
  const r = await p.evaluate(async (step) => {
    const g = window.__accra.game, k = g.kit, wait = (ms) => new Promise((f) => setTimeout(f, ms));
    const bus = await import('/src/sound/bus.ts');
    const v = bus.busViews(window.__accra.mixer.sab), w = new Float32Array(3), CAP = v.hear.length - 2;
    g.where(w);
    const x0 = w[0], z0 = w[1];
    // how shut in: a grid round the square
    const shut = [];
    for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) {
      k.place({ x: x0 + i * step, y: null, z: z0 + j * step, heading: 0 }); await wait(330);
      shut.push([+(v.hear[CAP]).toFixed(2), +v.hear[CAP + 1].toFixed(1), i * step, j * step]);
    }
    shut.sort((a, c) => c[0] - a[0]);
    // the car, and the ear all round it
    k.place({ x: x0, y: null, z: z0, heading: 0 }); await wait(800);
    const model = (await (await fetch('/data/v1/npc/vehicles.json')).json()).models[0].name, said = `${model} ${await k.spawn(model, { x: x0 + 5, y: null, z: z0, heading: 0 })}`; await wait(1500);
    g.where(w);
    const seen = [];
    for (let i = 0; i < 20; i++) { const a = i * 2.4, d = 10 + i * 4; k.place({ x: w[0] + Math.cos(a) * d, y: null, z: w[1] + Math.sin(a) * d, heading: 0 }); await wait(450); seen.push(+Math.max(...v.hear.slice(0, CAP)).toFixed(2)); }
    // the cost
    k.place({ x: x0, y: null, z: z0, heading: 0 }); await wait(1500);
    const ms = { on: [], off: [] };
    for (let i = 0; i < 6; i++) for (const s of i & 1 ? ['off', 'on'] : ['on', 'off']) { k.setHearing(s === 'on' ? 4 : 0, () => {}); await wait(800); let t = 0; for (let n = 0; n < 8; n++) { await wait(50); t += g.stats.stepMs; } ms[s].push(t / 8); }
    const med = (a) => a.sort((c, d) => c - d)[a.length >> 1];
    return { most: shut.slice(0, 4), least: shut.at(-1), said, seen, on: med(ms.on), off: med(ms.off), all: ms };
  }, step);
  console.log(JSON.stringify(r));
  check(r.most[0][0] > 0.3 && r.least[0] < 0.1, `shut in: ${r.most[0][0]} at the most (a room of ${r.most[0][1]} m), ${r.least[0]} in the open`);
  check(new Set(r.seen).size > 1, `the car's engine kept back by ${[...new Set(r.seen)].sort().join(', ')} from ${r.seen.length} places round it`);
  console.log(`     the step with four rays a tick ${r.on.toFixed(3)} ms, without ${r.off.toFixed(3)} ms`);
} finally { await b.close(); }
console.log(bad ? `${bad} failed` : 'all passed');
process.exitCode = bad ? 1 : 0;
