// What a whole person costs in triangles at each level, from the packs the game loads (Kobina, 20 Dec 2026: "max
// Target Tri Count (Total) for a full human, including the head, body, clothing, and hair, at LOD 1 should be 60000";
// docs/adam/budget.md). The body's and the hair's numbers are levels.json's, the garments' and the shoes' their
// manifests'. Nothing is taken off for skin under clothes, so a person drawn costs a little less than said here.
//
//   node tools/human/budget.mjs           the levels, the heaviest outfit an age and a sex can wear, the garments that
//                                         stand out; fails if any outfit passes PERSON_MOST at the close level
//   node tools/human/budget.mjs --all     and every garment's triangles a level
import './ts_hooks.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { here } from '../clay.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { PERSON_MOST } = await ts('src/human/levelSpec.ts');
const { LADDER } = await ts('src/human/ladder.ts');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const NPC = here('public/data/v1/npc'), LEVELS = ['editor', 'close', 'near', 'middle', 'far'];

const pack = json(`${NPC}/human/levels.json`);
const body = LEVELS.map((l) => (l === 'editor' ? pack.editor.triangles : pack.levels.find((x) => x.name === l).triangles));
// (the most hair: the head's cards at their cap and, where strands are drawn, every part of the face's at its most:
// lod.ts MOST, two triangles a segment; the body's 2,400 strands at the editor level)
const { HAIR_AT } = await ts('src/human/hair/lod.ts');
const CAP = { editor: 'editor', close: 'close', near: 'street', middle: 'street', far: 'street' };
const hair = LEVELS.map((l) => {
  const at = HAIR_AT[l], m = at.most;
  return (at.head.as === 'scalp' ? 0 : pack.hair[CAP[l]]) + (at.face === 'strands' ? m.strands.reduce((a, x) => a + x, 0) * m.segments * 2 : 0) + (at.body.as === 'strands' ? at.body.most * 6 : 0);
});

/** the triangles a level of what is worn: the garment's own there, or its next finer one */
const garments = json(`${NPC}/garments/index.json`).garments.filter((g) => g.listed !== false && !g.id.startsWith('fixture/')).flatMap((g) => {
  const f = `${NPC}/garments/${g.id}/garment.json`;
  if (!existsSync(f)) return [];
  const m = json(f);
  if (!m.lods?.length) return [];
  let last = 0;
  return [{ ...g, sex: m.line, tris: LEVELS.map((l) => (last = m.lods.find((x) => x.level === l)?.triangleCount ?? last)) }];
});
const shoes = readdirSync(`${NPC}/shoes`).filter((d) => existsSync(`${NPC}/shoes/${d}/shoe.json`)).map((id) => {
  const m = json(`${NPC}/shoes/${id}/shoe.json`);
  const pair = (k) => m.sides.reduce((a, s) => { const own = s.mirrorOf ? m.sides.find((x) => x.side === s.mirrorOf) : s; return a + (k ? own.levels[Math.min(k, own.levels.length) - 1].triangles : own.triangles); }, 0);
  return { id, tris: LEVELS.map((_, i) => pair(LADDER[i].shoe)) };
});

const n = (x) => Math.round(x).toLocaleString('en').padStart(8), row = (name, t) => console.log(name.padEnd(44), t.map(n).join(''));
console.log(''.padEnd(44), LEVELS.map((l, i) => `L${i} ${l}`.slice(0, 9).padStart(8)).join(''));
row('body, eyes, teeth', body);
row('hair at its most (full beard, afro)', hair);
const heaviest = (list, k = 1) => list.reduce((a, b) => (a && a.tris[k] >= b.tris[k] ? a : b), null);
row(`shoes, the heaviest (${heaviest(shoes).id})`, LEVELS.map((_, i) => heaviest(shoes, i).tris[i]));

// the heaviest a person can wear: the most of each layer, a one-piece in place of a top and a bottom where it is more
let over = 0;
const bands = [...new Set(garments.flatMap((g) => g.ageBands))];
for (const band of bands) for (const line of ['men', 'women']) {
  const mine = garments.filter((g) => g.ageBands.includes(band) && (!g.sex || g.sex === 'unisex' || g.sex === line));
  const pick = (f) => heaviest(mine.filter(f));
  const top = pick((g) => g.category.startsWith('top.') && g.layer !== 'outer'), bottom = pick((g) => g.category.startsWith('bottom.')), outer = pick((g) => g.layer === 'outer');
  const whole = pick((g) => /^(fullBody|onePiece|dress|full)/.test(g.category)), hat = pick((g) => g.category.startsWith('headwear')), eye = pick((g) => g.category === 'eyewear');
  const sum = (l, i) => l.filter(Boolean).reduce((a, g) => a + g.tris[i], 0);
  const two = [top, bottom], worn = whole && whole.tris[1] > sum(two, 1) ? [whole] : two, all = [...worn, outer, hat, eye].filter(Boolean);
  if (!all.length) continue;
  const t = LEVELS.map((_, i) => body[i] + hair[i] + heaviest(shoes, i).tris[i] + sum(all, i));
  const bad = t[1] > PERSON_MOST;
  over += bad ? 1 : 0;
  row(`${bad ? 'OVER ' : ''}${band}, ${line}`, t);
  if (bad || process.argv.includes('--all')) console.log('   ', all.map((g) => `${g.name} ${g.tris[1].toLocaleString('en')}`).join(', '));
}
const by = [...garments].sort((a, b) => b.tris[1] - a.tris[1]), at = (q) => by[Math.floor((1 - q) * (by.length - 1))].tris[1];
console.log(`\n${garments.length} garments at L1: half under ${at(0.5).toLocaleString('en')}, nine in ten under ${at(0.9).toLocaleString('en')}; the heaviest:`);
for (const g of by.slice(0, process.argv.includes('--all') ? by.length : 10)) row(`  ${g.name}`.slice(0, 43), g.tris);
const heavy = garments.filter((g) => g.tris[4] > 1500);
if (heavy.length) console.log(`${heavy.length} garments over 1,500 triangles at L4 (people 8 to 35 px tall): ${heavy.slice(0, 12).map((g) => `${g.name} ${g.tris[4]}`).join(', ')}`);
console.log(over ? `\nFAIL: ${over} over ${PERSON_MOST.toLocaleString('en')} at L1` : `\nPASS: nobody can pass ${PERSON_MOST.toLocaleString('en')} triangles at L1`);
process.exit(over ? 1 : 0);
