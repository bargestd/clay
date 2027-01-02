// Holds the sounds table (src/sound/table, playground/sounds.html) to the code: node tools/sound/tablecheck.mjs
// A row that plays names the line that plays it, and that line is there; what it plays is in the bus and the bank; a silent one has nothing
// to play; every thing, striker and sound set the physics knows has its words.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..'), text = (f) => readFileSync(join(ROOT, f), 'utf8'), json = (f) => JSON.parse(text(f));
const { ROWS, CATS } = await import('../../src/sound/table/rows.ts'), P = await import('../../src/sound/table/pairs.ts'), { SH, K, RUN } = await import('../../src/sound/bus.ts');
const H = json('src/sound/table/heard.json'), bank = json('public/data/v1/sound/bank.json'), clips = json('src/sound/table/clips.json'), presets = text('src/vendor/sculptor/modules/sound/soundCatalogue.ts');
const bad = [], files = {};
const ids = new Set();
for (const r of ROWS) {
  const say = (t) => bad.push(`${r.id}: ${t}`);
  if (ids.has(r.id)) say('twice'); ids.add(r.id);
  if (r.state === 'silent') { if (r.play || r.where !== 'none') say('silent, but plays'); }
  else if (!r.code) say('says it plays, and names no line');
  if (r.code) { const [f, t] = r.code; try { files[f] ??= text(f); if (!files[f].includes(t)) say(`${f} no longer has "${t}"`); } catch { say(`${f} is gone`); } }
  for (const w of r.play.split(' ').filter(Boolean)) {
    const [a, b, c] = w.split(':');
    if (a === 'e' ? K[b] === undefined || !['idle', 'drive'].includes(c) : a === 'r' ? !RUN[b] : a === 's' ? !presets.includes(`id: '${b.split('*')[0]}'`) : a === 'f' || a === 'x' ? false : !SH[/^[a-z]+/.exec(w)?.[0]] || !bank.shots[SH[/^[a-z]+/.exec(w)[0]]]?.[0].length) say(`nothing plays "${w}"`);
  }
}
for (const c of CATS) if (!ROWS.some((r) => r.cat === c.id)) bad.push(`${c.id}: empty`);
for (const t of H.things) { if (!P.SHOULD[P.CLASS[t.id]]) bad.push(`${t.id}: nothing said of how it should sound struck`); if (!P.ITSELF[t.id]) bad.push(`${t.id}: nothing said of it by itself`); }
for (const r of H.rams) { if (!P.BY[r.id]) bad.push(`${r.id}: no kind of striker`); for (const t of H.things) if (H.hits.filter((h) => h[0] === r.id && h[1] === t.id).length !== 3) bad.push(`${r.id} into ${t.id}: not three speeds`); }
H.sets.forEach((s, i) => { if (!P.SETS[s.id]) bad.push(`${s.id}: no word on its recording`); if (i && !bank.shots[H.sound0 + i]?.[0].length) bad.push(`${s.id}: not in the bank`); });
for (const c of bank.clips) if (!clips.clips[c.name]) bad.push(`${c.name}: a clip from nowhere: run tools/sound/table.py`);
const n = {}; for (const r of ROWS) n[r.state] = (n[r.state] ?? 0) + 1;
const h = {}; for (const x of H.hits) { const s = P.stateOf(x[4], H.sets); h[s] = (h[s] ?? 0) + 1; }
console.log(`${ROWS.length} rows in ${CATS.length} groups`, n, `\n${H.hits.length} hits`, h);
if (bad.length) { console.error(`${bad.length} wrong:\n${bad.join('\n')}`); process.exit(1); }
console.log('the table agrees with the code');
