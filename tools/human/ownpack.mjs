// The people any project can place (the People pack, src/data/packs.ts): Adam's own files as they are, cut down to what may be passed on with a
// game, into public/people/own (git-ignored: the folder is Adam's files, and where they are published is not this tool's to say).
//
//   node tools/npc/mocap/bake.mjs --set=own --out=tools/npc/mocap/baked && (cd pipeline && uv run python ../tools/npc/clips.py own)    the motions
//   node tools/human/ownpack.mjs                                                                                                      the rest
//
// Nothing is made here, only chosen and copied. Left out: the street's packed outfits, the lips' line detail (its alphas came with no licence),
// bought shoes and jewellery, garments or fabrics that are not free, and real uniforms.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), FROM = path.join(ROOT, 'public/data/v1/npc'), TO = path.join(ROOT, 'public/people/own');
const json = (f) => JSON.parse(fs.readFileSync(path.join(FROM, f), 'utf8'));
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(TO, f)), { recursive: true }); fs.writeFileSync(path.join(TO, f), text); };
const copy = (f) => { fs.mkdirSync(path.dirname(path.join(TO, f)), { recursive: true }); fs.copyFileSync(path.join(FROM, f), path.join(TO, f)); };
const walk = (d) => fs.readdirSync(path.join(FROM, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
if (!fs.existsSync(path.join(TO, 'clips.bin'))) throw new Error('the motions first: see the top of this file');

// ---- who made what: only these sources may go out (ATTRIBUTION.md, "Adam's people")
const FREE = new Set(['makehuman-repo', 'makehuman-system-assets', 'gnm-head-v3', 'ict-facekit-light', 'muscular-man-aaronjolson', 'adam', 'clay-hair']);
const LEFT = new Set(['lips-lite-todor-nikolov']);
const src = {};
for (const f of ['human/human.json', 'human/face.json', 'human/expressions.json', 'human/wrinkles.json', 'human/skin.json', 'human/lips.json']) Object.entries(json(f).files ?? {}).forEach(([k, v]) => (src[k] ??= []).push(...v.sources));
Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/human/pack-files.json'), 'utf8')).files).forEach(([k, v]) => (src[k] ??= []).push(...v.sources));
const manifests = new Set(['human.json', 'face.json', 'expressions.json', 'wrinkles.json', 'skin.json']);
for (const d of ['human', 'garments', 'fabrics', 'shoes', 'jewellery']) fs.rmSync(path.join(TO, d), { recursive: true, force: true });
for (const f of walk('human')) {
  const k = f.slice(6), of = src[k] ?? [];
  if (k.startsWith('dressed/') || of.some((s) => LEFT.has(s))) continue;
  const odd = of.filter((s) => !FREE.has(s));
  if (odd.length || (!of.length && !manifests.has(k))) throw new Error(`${k}: ${odd.length ? `from ${odd}` : 'no source named'}: may it be passed on?`);
  copy(f);
}

// ---- the wardrobe: grown people's, each free, in free fabrics
const MEN = ['tee-crew', 'tee-v', 'polo', 'shirt-short', 'shirt-long', 'hoodie', 'jeans', 'trousers-loose', 'shorts-chino'], WOMEN = ['tee', 'blouse', 'blouse-long', 'tank', 'jeans', 'trousers-loose', 'skirt-midi', 'skirt-denim', 'dress-knee', 'dress-sun'];
const want = [...MEN.map((g) => `bespoke/adult/men-${g}`), ...WOMEN.map((g) => `bespoke/adult/women-${g}`)];
const index = json('garments/index.json'), cloth = new Map(json('fabrics/index.json').map((f) => [f.name, f])), fabrics = new Set();
for (const id of want) {
  const g = index.garments.find((x) => x.id === id), m = json(`garments/${id}/garment.json`);
  if (!g || g.licence !== 'CC0-1.0') throw new Error(`${id}: ${g?.licence ?? 'not in the library'}`);
  for (const x of m.materials) if (x.fabric) { const f = cloth.get(x.fabric.name); if (!f || f.cc0 === false) throw new Error(`${id}: its fabric ${x.fabric.name} is not free`); fabrics.add(x.fabric.name); }
  // (the levels as they are drawn: not what the remesh replaced)
  const levels = new Set(m.lods.map((l) => l.file));
  for (const f of walk(`garments/${id}`)) if (!/qa-report\.json$/.test(f) && (!f.endsWith('.hgld') || levels.has(path.basename(f)))) copy(f);
}
put('garments/index.json', JSON.stringify({ ...index, garments: index.garments.filter((g) => want.includes(g.id)) }));
for (const f of fabrics) for (const x of walk(`fabrics/${f}`)) copy(x);
put('fabrics/index.json', JSON.stringify([...cloth.values()].filter((f) => fabrics.has(f.name))));
// (the lips' detail is asked for all the same)
put('human/lips.json', 'null');
// the shoes: the two that may be passed on as they are (CC BY 4.0, named below)
const SHOES = ['shoes/sneakers', 'shoes/clogs'], shod = json('shoes/index.json');
for (const id of SHOES) { const x = shod.shoes.find((y) => y.id === id); if (x?.licence !== 'CC-BY-4.0') throw new Error(`${id}: ${x?.licence ?? 'not there'}`); for (const f of walk(id)) copy(f); }
put('shoes/index.json', JSON.stringify({ ...shod, shoes: shod.shoes.filter((x) => SHOES.includes(x.id)) }));
// (no jewellery: asked for all the same by whoever dresses a person)
put('jewellery/index.json', '{"version":1,"pieces":[]}');

put('CREDITS.md', `# The people

Made by Adam (this engine's own), from:

- The body, its shapes, the eyes, teeth, tongue and lashes: MakeHuman's base mesh, targets and system assets, MakeHuman Community. CC0 1.0.
- The faces' shapes: GNM Head v3, (c) Google LLC. Apache License 2.0, changed: carried onto the body above (\`human/LICENSE-GNM.txt\`).
- The expressions: ICT-FaceKit Light, (c) 2020 USC Institute for Creative Technologies. MIT License (\`human/LICENSE-ICT.txt\`).
- The muscles' relief: "Practice Muscular Man Anatomy Study" by AaronJOlson (sketchfab.com/aaolson817), CC BY 4.0, changed: its relief alone.
- The shoes: "Sneaker Shoe" by Nelesh_surve (sketchfab.com/3d-models/sneaker-shoe-f36574e864da4b5cb5b285ff4c63fde5) and "Croc" by Faceroblox
  (sketchfab.com/3d-models/croc-2ff0466113604708b9da162583cfc9ac), CC BY 4.0, changed: made lighter and fitted to the foot.
- The hair and the clothes: this engine's own. The clothes' fabrics: polyhaven.com and ambientcg.com, CC0 1.0 (${[...fabrics].sort().join(', ')}).
- The motions: the walks and the old man's standing from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu; "The database was created with
  funding from NSF EIA-0196217"), free to use in a game, not to be sold by themselves; the rest from Microsoft Rocketbox, MIT License, (c) Microsoft Corporation.
`);
const all = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? all(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
for (const d of ['human', 'garments', 'fabrics', 'shoes']) console.log(d, (all(path.join(TO, d)) / 1e6).toFixed(1), 'MB');
console.log('all', (all(TO) / 1e6).toFixed(1), 'MB');
