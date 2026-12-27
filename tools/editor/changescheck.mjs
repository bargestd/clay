// What the editor's Save, its guard and its unsaved work stand on, without a page: src/data/changes.ts (what differs, laid
// over a third copy) on random edits of the city's own world file, and tools/guard.mjs (a write only onto the version read)
// on a file of its own in a temporary folder. Nothing in the repository is written.
//   node tools/editor/changescheck.mjs
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changesOf, clashesOf, layOver, same, sayChange } from '../../src/data/changes.ts';
import { writeOnto } from '../guard.mjs';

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
  const c = changesOf(base, a), out = layOver(c.filter((x) => !clashesOf(c, b).includes(x)), b);
  check(clashesOf(c, b).length === 1 && c.length === 2 && out.roads.map((r) => r.id + r.w).join() === 'a5,b7,c2,d1', 'a thing is told by its id, not its place; deleted here and changed there is asked about');
  const say = sayChange(c[0]);
  check(say.what === 'Road' && say.which === 'a' && say.did === 'deleted', 'a change is said in words');
}
{
  const mine = edit(copy(world), 12, 'x'), t = [], j = [];
  for (let i = 0; i < 9; i++) { let a = performance.now(); changesOf(world, mine); t.push(performance.now() - a); a = performance.now(); JSON.stringify(mine); j.push(performance.now() - a); }
  const mid = (l) => l.sort((p, q) => p - q)[4];
  console.log(`     finding the changes takes ${mid(t).toFixed(1)} ms; only writing the world out as text, for wasm to read, ${mid(j).toFixed(1)} ms`);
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
