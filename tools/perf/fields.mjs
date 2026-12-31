// Which settings (`Quality` fields) make the difference in a frame between two presets: the lower one's values put into the upper, all at once, then in halves, following each half that saves something.
// A page load for each try (many settings are read once, at load), some 9 s. Settings that lean on one another show together, not apart.
//   node tools/perf/fields.mjs [--up=high] [--down=medium] [--at=street] [--least=0.35] [--tries=5] [--keep=FILE]     run it again with the same --keep: it goes on where it stopped, --tries loads at a time
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { getQuality } from '../../src/core/quality.ts';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, up = arg('up', 'high'), down = arg('down', 'medium'), least = +arg('least', 0.35), at = arg('at', 'street'), keep = arg('keep', '');
const A = getQuality(new URLSearchParams({ q: up })), B = getQuality(new URLSearchParams({ q: down })), all = Object.keys(A).filter((k) => k !== 'name' && ['number', 'boolean', 'string'].includes(typeof A[k]) && A[k] !== B[k] && !/^(sounds|engineVoices|sfxVoices|traffic|people|birds|workers)$/.test(k));
const S = keep && existsSync(keep) ? JSON.parse(readFileSync(keep, 'utf8')) : { got: {}, todo: [[]], done: false };
const b = await launchGpuBrowser({ uncapped: true });
const time = async (ks) => {
  const id = ks.join(','); if (S.got[id] !== undefined) return S.got[id];
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${up}&qset=${['sounds:0', 'engineVoices:0', 'sfxVoices:0', 'traffic:0', 'people:0', 'birds:0', ...ks.map((k) => `${k}:${typeof B[k] === 'boolean' ? +B[k] : B[k]}`)].join(',')}`); await waitForApp(p);
  await p.evaluate((c) => window.__accra.look(...c), CITY[at]); await p.evaluate(() => window.__accra.idle(8000)); await p.waitForTimeout(500);
  const ms = await p.evaluate(async () => { const l = []; let t = performance.now(); for (let i = 0; i < 150; i++) { await new Promise((f) => requestAnimationFrame(f)); const u = performance.now(); l.push(u - t); t = u; } return l.sort((x, y) => x - y)[75]; });
  await p.close(); S.got[id] = ms; if (keep) writeFileSync(keep, JSON.stringify(S)); return ms;
};
try {
  let left = +arg('tries', 5); const fresh = (ks) => S.got[ks.join(',')] === undefined;
  while (left > 0 && S.todo.length) {
    const ks = S.todo[0], base = await (fresh([]) ? (left--, time([])) : time([]));
    if (!ks.length) { S.todo = [all]; continue; }
    if (fresh(ks)) left--; const saves = base - (await time(ks)); console.log(`${saves.toFixed(2).padStart(6)} ms  ${ks.length} settings  ${ks.slice(0, 9).join(' ')}${ks.length > 9 ? ' …' : ''}`);
    S.todo.shift(); if (saves > least && ks.length > 1) { const h = ks.length >> 1; for (const g of [ks.slice(0, h), ks.slice(h)]) (S.from ??= {})[g.join(',')] = saves, S.todo.push(g); S.todo.sort((x, y) => (S.from[y.join(',')] ?? 99) - (S.from[x.join(',')] ?? 99)); }
  }
} finally { await b.close(); if (keep) writeFileSync(keep, JSON.stringify(S)); }
console.log(S.todo.length ? `${S.todo.length} groups to go: again with the same --keep` : 'all split');
if (!S.todo.length) for (const [k, ms] of Object.entries(S.got).filter(([k]) => k && !k.includes(',')).sort((x, y) => x[1] - y[1])) console.log(`${(S.got[''] - ms).toFixed(2).padStart(6)} ms  ${k} ${A[k]} -> ${B[k]}`);
