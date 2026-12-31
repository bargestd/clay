// What the editor's Save, its guard and its unsaved work stand on, without a page: wasm/clay-doc (what differs, laid over a
// third copy, a Save onto somebody else's, undo that takes back one person's own) on random edits of the city's own world file, and tools/guard.mjs (a write only onto the version read)
// on a file of its own in a temporary folder. Nothing in the repository is written.
//   node tools/editor/changescheck.mjs
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { sayChange } from '../../src/data/changes.ts';
import { Doc, initSync } from '../../src/wasm/doc/clay_doc.js';
import { writeOnto } from '../guard.mjs';

initSync({ module: await readFile(new URL('../../src/wasm/doc/clay_doc_bg.wasm', import.meta.url)) });
const text = (v) => JSON.stringify(v), using = (v, f) => { const d = new Doc(text(v)); try { return f(d); } finally { d.free(); } };
/** every part of a document as another copy has it, as an edit of somebody's */
const put = (d, by, step, was, now) => d.edit(text(by), step, '"x"', text([...new Set([...Object.keys(was), ...Object.keys(now)])].map((k) => (k in now ? [[k], now[k]] : [[k]]))));
const changesOf = (base, mine) => using(base, (d) => { put(d, 'me', 1, base, mine); return JSON.parse(d.changes()); });
const clashesOf = (c, theirs) => using(theirs, (d) => JSON.parse(d.clashes(text(c))));
const layOver = (c, theirs) => using(theirs, (d) => { d.take('"me"', 1, '"x"', text(c)); return JSON.parse(d.text()); });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const world = JSON.parse(await readFile(new URL('../../public/edits/world.json', import.meta.url), 'utf8'));
delete world.savedAt;
const copy = (v) => JSON.parse(JSON.stringify(v));
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[Math.floor(rnd() * l.length)];

/** `n` random edits of a world: settings, blocks, things moved, added, taken out */
function edit(w, n, tag) {
  for (let i = 0; i < n; i++) {
    const r = rnd();
    if (r < 0.2) (w.settings[pick(['sky', 'grass', 'traffic'])] ??= {})[`${tag}${i}`] = rnd();
    else if (r < 0.4) (w.blocks[pick(Object.keys(w.blocks))] ??= {})[`${tag}${i}`] = { v: rnd() };
    else if (r < 0.6) pick(w.bridges).name = `${tag} ${i}`;
    else if (r < 0.75) w.assets.splice(Math.floor(rnd() * w.assets.length), 0, { id: `${tag}-${i}`, x: rnd() });
    else if (r < 0.9) w.assets.splice(Math.floor(rnd() * w.assets.length), 1);
    else if (r < 0.95) delete w.blocks[pick(Object.keys(w.blocks))];
    else w[`${tag}part`] = [{ id: 'a', v: i }];
  }
  return w;
}

check(changesOf(world, copy(world)).length === 0, 'the same file: no changes');
{
  let ok = true, both = true, clashed = 0, order = true;
  for (let k = 0; k < 25; k++) {
    const mine = edit(copy(world), 12, `m${k}`), c = copy(changesOf(world, mine));
    ok &&= same(layOver(c, world), mine);
    const theirs = edit(copy(world), 12, `t${k}`), before = JSON.stringify(theirs), hit = clashesOf(c, theirs), out = layOver(c, theirs);
    clashed += hit.length;
    order &&= JSON.stringify(theirs) === before;
    // every change of ours is in, and every one of theirs that did not clash with ours
    both &&= clashesOf(c, out).length === 0;
    const t = changesOf(world, theirs), lost = clashesOf(t, out);
    if (lost.length > hit.length) console.log('     lost', lost.map((x) => JSON.stringify(x.path)), 'asked', hit.map((x) => JSON.stringify(x.path)));
    both &&= lost.length <= hit.length;
  }
  check(ok, 'twenty-five sets of edits: laid over the file they came from, the same world again');
  check(both, `two people\'s edits together: neither loses any but what both changed (${clashed} of 300)`);
  check(order, 'the other copy is not touched');
}
{
  const base = { roads: [{ id: 'a', w: 1 }, { id: 'b', w: 1 }, { id: 'c', w: 1 }] }, a = copy(base), b = copy(base);
  a.roads.splice(0, 1); a.roads[1].w = 2; b.roads.push({ id: 'd', w: 1 }); b.roads[0].w = 5; b.roads[1].w = 7;
  const c = changesOf(base, a), hit = clashesOf(c, b).map((x) => text(x.path)), out = layOver(c.filter((x) => !hit.includes(text(x.path))), b);
  check(clashesOf(c, b).length === 1 && c.length === 2 && out.roads.map((r) => r.id + r.w).join() === 'a5,b7,c2,d1', 'a thing is told by its id, not its place; deleted here and changed there is asked about');
  const say = sayChange(c[0]);
  check(say.what === 'Road' && say.which === 'a' && say.did === 'deleted', 'a change is said in words');
}
{
  // two people in one document, a step at a time: each undo takes back that person's own and leaves the other's
  let ok = true, clean = true, left = 0;
  for (let k = 0; k < 6; k++) using(world, (d) => {
    let now = copy(world);
    const go = (by, step) => { const was = now; now = edit(copy(was), 3, `${by}${k}.${step}.`); put(d, by, step, was, now); };
    for (let i = 1; i <= 8; i++) { go('ama', i); go('kofi', i); }
    const kofi = JSON.parse(d.ops(0)).filter((o) => o.by === 'kofi').flatMap((o) => o.changes);
    let t, mine = 0;
    while ((t = d.turn('"ama"', false))) { left += JSON.parse(t).left; mine++; }
    const last = new Map(kofi.map((c) => [text(c.path), c]));
    ok &&= mine === 8 && [...last.values()].every((c) => same(JSON.parse(d.part(text(c.path)) ?? 'null'), c.now ?? null) || kofi.some((o) => o !== c && text(o.path).startsWith(text(c.path).slice(0, -1))));
    while ((t = d.turn('"kofi"', false))) left += JSON.parse(t).left;
    if (!left) clean &&= d.changes() === '[]';
  });
  check(ok, 'two people, eight steps each: all of one taken back, the other\'s stand');
  check(clean, `both taken back: the file as it was (${left} parts both had changed, left as the other had them)`);
}
{
  const mine = edit(copy(world), 12, 'x'), theirs = edit(copy(world), 12, 'y');
  using(world, (d) => {
    put(d, 'me', 1, world, mine);
    const out = JSON.parse(d.go(d.begin(), '5')); d.went();
    check(out.savedAt === 5 && same({ ...out, savedAt: 0 }, { ...copy(mine), savedAt: 0 }) && d.changes() === '[]' && !d.behind, 'a Save writes the world as it is held, and nothing is left to save');
  });
  using(world, (d) => {
    put(d, 'me', 1, world, mine);
    const c = d.begin(); d.found(text(theirs));
    const hit = new Set(JSON.parse(d.clashes(c)).map((x) => text(x.path))), keep = JSON.parse(c).filter((x) => !hit.has(text(x.path)));
    const { savedAt: _, ...out } = JSON.parse(d.go(text(keep), '5')); d.went();
    check(same(out, layOver(keep, theirs)) && d.behind, 'onto somebody else\'s: ours laid over theirs, and the page knows it is behind');
  });
  const t = [], one = [], mid = (l) => l.sort((p, q) => p - q)[4];
  for (let i = 0; i < 9; i++) using(world, (d) => {
    let a = performance.now(); d.edit('"me"', 1, '"x"', text([[['settings', 'sky'], { a: i }]])); d.changes(); one.push(performance.now() - a);
    a = performance.now(); put(d, 'me', 2, world, mine); d.changes(); t.push(performance.now() - a);
  });
  console.log(`     one part edited and the changes found: ${mid(one).toFixed(2)} ms; every part of the file looked at: ${mid(t).toFixed(1)} ms`);
}
const dir = await mkdtemp(join(tmpdir(), 'accra-guard-')), file = join(dir, 'w.json');
try {
  const sha = (s) => createHash('sha256').update(s).digest('hex');
  check(await writeOnto(file, '', 'one'), 'a new file is written');
  check(!(await writeOnto(file, '', 'two')) && !(await writeOnto(file, sha('zero'), 'two')) && !(await writeOnto(file, '?', 'two')) && await readFile(file, 'utf8') === 'one', 'onto another version than the file\'s: refused, and the file as it was');
  const two = await Promise.all([writeOnto(file, sha('one'), 'A'), writeOnto(file, sha('one'), 'B')]);
  check(two.filter(Boolean).length === 1 && await readFile(file, 'utf8') === 'A', 'two at once onto one version: one of them');
  await writeFile(file, 'by hand');
  check(!(await writeOnto(file, sha('A'), 'C')), 'changed by hand since: refused');
} finally { await rm(dir, { recursive: true }); }
console.log(bad ? `${bad} FAILED` : 'all right');
process.exit(bad ? 1 : 0);
