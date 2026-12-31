// One frame, drawn three ways in turns: its own WebGL calls in Chrome; the replay in Chrome over WebGPU; the replay with no browser (docs/research/targets).
//   node engine/native/tools/race.mjs [--q=high] [--at=makola] [--rounds=6] [--frames=120] [--keep=<folder>]       (engine/native built, and tools/build-web.sh)
// All three stand ready and only one draws at a time, short turns one after another, so what else the machine does falls on each alike.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { ROOT } from '../../../tools/lib.mjs';
import { arg, game, mid, openCity, take, webgpu } from './open.mjs';
const q = arg('q', 'high'), at = arg('at', 'makola'), rounds = +arg('rounds', 6), n = +arg('frames', 120), keep = arg('keep', ''), to = keep ? resolve(keep) : await mkdtemp(join(tmpdir(), 'race-')); let c, native;
const procs = () => execFileSync('ps', ['-Ao', 'pid=,ppid=,time=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+([\d:.]+)\s+(.*)/.exec(l)).filter(Boolean).map(([, p, pp, t, k]) => ({ p: +p, pp: +pp, t: t.split(':').reduce((a, x) => a * 60 + +x, 0), k }));
// the processor's time of a process and all it started, in seconds
const spent = (root) => { const l = procs(), on = new Set([root]); for (let k = 0; k < 4; k++) for (const x of l) if (on.has(x.pp)) on.add(x.p); return l.filter((x) => on.has(x.p)).reduce((a, x) => a + x.t, 0); };
try {
  c = await openCity(q, at, to); const chrome = procs().find((x) => x.pp === process.pid && /headless|playwright/i.test(x.k))?.p; const own = await game(c.p); console.log(`${q} at ${at}: the game itself ${mid(own).toFixed(2)} ms a frame`); const kept = await take(c.p, c.put, { q, at }); console.log(`${kept.draws} draws, ${kept.calls} calls`);
  native = spawn(join(ROOT, 'engine/native/target/release/clay-replay'), [to, '--turns'], { stdio: ['pipe', 'pipe', 'inherit'] }); const lines = createInterface({ input: native.stdout })[Symbol.asyncIterator](), next = async () => (await lines.next()).value; for (let l; (l = await next()) !== 'ready';) { if (l === undefined) throw new Error('the replay ended'); console.log(`  native: ${l}`); }
  const w = await webgpu(c.b, c.put, c.width, c.height);
  const turn = { webgl: async () => { await c.p.bringToFront(); const r = await c.p.evaluate((n) => window.__recorder.again(n, 30), n); return { ms: mid(r.t), p99: mid(r.t, 0.99) }; },
    webgpu: async () => { const t = await w.turn(n); return { ms: mid(t), p99: mid(t, 0.99) }; },
    native: async () => { native.stdin.write(`${n}\n`); return JSON.parse(await next()); } }, got = { webgl: [], webgpu: [], native: [] };
  await turn.webgpu(); await turn.native(); if (keep) { await w.w.bringToFront(); await w.w.screenshot({ path: join(to, 'webgpu.png') }); }
  const order = Object.keys(turn); for (let r = 0; r < rounds; r++) for (const k of r % 2 ? [...order].reverse() : order) { const root = k === 'native' ? native.pid : chrome, s = spent(root), x = await turn[k](); got[k].push({ ...x, all: (spent(root) - s) * 1e3 / (n + 30 + (k === 'native' ? 12 : 0)) }); }
  for (const k of order) { const f = (x) => mid(got[k].map((r) => r[x])).toFixed(2); console.log(`${k.padEnd(7)} ${f('ms')} ms a frame (turns ${got[k].map((r) => r.ms.toFixed(1)).join(' ')}), 99 in 100 under ${f('p99')}; the processor, all processes: ${f('all')} ms a frame${k === 'native' ? `; the card's own clock: ${f('card')} ms` : ''}`); }
} finally { native?.stdin.end(); native?.kill(); await c?.close(); if (!keep) await rm(to, { recursive: true, force: true }); }
