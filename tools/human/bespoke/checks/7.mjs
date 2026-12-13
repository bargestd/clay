// Bespoke Phase 7's check (docs/adam/bespoke/PROMPT.md P7): the street's outfit kinds drawn from the recipes.
//   node tools/human/bespoke/checks/7.mjs
// Reads what the street pack made (tools/human/wardrobe/street_pack.mjs: public/data/v1/npc/human/dressed/index.json,
// docs/adam/wardrobe/phase-j/street.json) and the crowd bench's runs before and after
// (docs/perf/<date>-bespoke7-before-crowd-dressed.json and <date>-bespoke7-crowd-dressed.json):
// 1. P7.1: each kind's tops, bottoms and dresses made by Bespoke, its recipe packed beside it; the library's garments
//    only where no Bespoke block makes them (the shoes, the cap, the suit's jacket, a child's collared shirt);
// 2. P7.1: each kind looks like itself, by its recipes' shapes (a tee's short sleeves and round or V neck, jeans slim,
//    a polo's and an office shirt's collar, a suit's jacket, shorts above the calf, a skirt, a dress, the beach's camp
//    collar over its shorts);
// 3. P7.1: shapes vary between people: in each kind worn by two or more of a band's variants, they differ;
// 4. P7.1: wearable() on every person's every garment (each end of the variant's ages, at its sex);
// 5. P7.1: swimwear in the beach outfit only, underwear never worn as clothes; no print or traditional kind packed
//    (never a default, D10);
// 6. P7.2: every level of every outfit within §11.1's budgets (near 7000, middle 1600, far 450);
// 7. P7.2: the same draws at every preset, before and after;
// 8. P7.2 (K2): the dressed crowd no dearer than +0.096 ms over the undressed at High, 1280 x 720;
// 9. the look: every variant's street sheet drawn after the pack.
// Writes docs/adam/bespoke/phase-7/check.json. Exit 1 if a check fails.
import '../../ts_hooks.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';
import { here } from '../../../clay.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { unwearable, adultShape } = await ts('src/human/wardrobe/format/registry.ts');
const { OUTFIT_KINDS } = await import('@clay/npc/clothing');

const OUT = here('docs/adam/bespoke/phase-7');
const DRESSED = here('public/data/v1/npc/human/dressed');
const GARMENTS = here('public/data/v1/npc/garments');
const BUDGET = { near: 7000, middle: 1600, far: 450 };
/** K2's measure: the dressed crowd over the undressed at High, 1280 x 720 (docs/adam/wardrobe/verification.md) */
const K2 = 0.096;
const SWIM = ['women-bikini-top', 'women-bikini-bottom', 'men-shorts-beach'], UNDER = ['women-bra', 'women-brief'];

const index = JSON.parse(readFileSync(`${DRESSED}/index.json`, 'utf8'));
const archetypes = JSON.parse(readFileSync(here('public/data/v1/npc/human/archetypes.json'), 'utf8'));
const variantOf = new Map(archetypes.variants.map((v) => [v.id, v]));
const manifest = (id) => JSON.parse(readFileSync(`${GARMENTS}/${id}/garment.json`, 'utf8'));
const recipeOf = (id) => manifest(id).recipe ?? null;
const rid = (id) => id.split('/').pop();
const bespoke = (id) => id.startsWith('bespoke/');

const results = { date: new Date().toISOString().slice(0, 10), checks: [], outfits: [] };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };

const C = index.combos;
for (const c of C) results.outfits.push({ variant: c.variant, kind: c.kind, garments: c.garments.map((g) => g.id), modes: Object.fromEntries(Object.entries(c.levels).map(([k, l]) => [k, `${l.mode} ${l.triangles}`])) });

// ---- 1. drawn from recipes
{
  const ROLES = /^(artist\/mh-sneakers|artist\/cap-5|fixture\/(adult|teen|child)\/(shoes|cap|jacket|shirt))$/;
  const bad = C.flatMap((c) => c.garments.filter((g) => !bespoke(g.id) && !ROLES.test(g.id)).map((g) => `${c.variant}/${c.kind} ${g.id}`));
  const libShirt = C.flatMap((c) => c.garments.filter((g) => /fixture\/.*\/shirt$/.test(g.id) && variantOf.get(c.variant).band !== 'child').map((g) => `${c.variant}/${c.kind}`));
  const noRecipe = C.flatMap((c) => c.garments.filter((g) => bespoke(g.id) && (!existsSync(`${GARMENTS}/${g.id}/recipe.json`) || !recipeOf(g.id))).map((g) => g.id));
  const made = C.reduce((n, c) => n + c.garments.filter((g) => bespoke(g.id)).length, 0), all = C.reduce((n, c) => n + c.garments.length, 0);
  check('P7.1 each kind\'s tops, bottoms and dresses made by Bespoke with its recipe beside it; the library\'s garments only where no Bespoke block makes them (shoes, the cap, the suit\'s jacket, a child\'s collared shirt)',
    !bad.length && !libShirt.length && !noRecipe.length,
    `${C.length} outfits; ${made} of ${all} garments Bespoke's (${new Set(C.flatMap((c) => c.garments.filter((g) => bespoke(g.id)).map((g) => rid(g.id)))).size} recipes)${bad.length ? `; not drawn from recipes: ${bad.join(', ')}` : ''}${libShirt.length ? `; a library shirt past childhood: ${libShirt.join(', ')}` : ''}${noRecipe.length ? `; no recipe: ${[...new Set(noRecipe)].join(', ')}` : ''}`);
}

// ---- 2. each kind looks like itself, by its recipes' shapes
{
  const R = (c) => c.garments.filter((g) => bespoke(g.id)).map((g) => ({ id: g.id, cat: manifest(g.id).category, r: recipeOf(g.id), parts: (recipeOf(g.id)?.parts ?? []).map((p) => `${p.kind}${p.style ? `:${p.style}` : ''}`) }));
  const top = (c) => R(c).find((g) => g.cat.startsWith('top.')), bottom = (c) => R(c).find((g) => g.cat.startsWith('bottom.')), dress = (c) => R(c).find((g) => g.cat === 'dress');
  const lib = (c, re) => c.garments.some((g) => re.test(g.id));
  const tee = (g) => !!g && g.r.block === 'bodice' && ['short', 'none'].includes(g.r.params.sleeve) && ['crew', 'v', 'scoop'].includes(g.r.params.neck) && !g.parts.some((p) => p.startsWith('collar'));
  const collared = (g, sleeve) => !!g && g.r.params.sleeve === sleeve && g.parts.some((p) => p.startsWith('collar'));
  const trousers = (g, leg) => !!g && g.cat === 'bottom.trousers' && g.r.params.length === 'full' && (!leg || leg.includes(g.r.params.leg));
  const shorts = (g) => !!g && g.r.block === 'trouser' && g.r.params.length !== 'full';
  const LOOKS = {
    tee_jeans: (c) => (tee(top(c)) || variantOf.get(c.variant).band === 'child') && trousers(bottom(c), ['slim']),
    tee_chinos: (c) => tee(top(c)) && trousers(bottom(c), ['straight']),
    polo: (c) => (collared(top(c), 'short') || lib(c, /fixture\/child\/shirt$/)) && trousers(bottom(c)),
    tee_shorts: (c) => tee(top(c)) && shorts(bottom(c)),
    office: (c) => collared(top(c), 'long') && trousers(bottom(c)) && lib(c, /\/shoes$/),
    suit: (c) => collared(top(c), 'long') && trousers(bottom(c)) && lib(c, /\/jacket$/),
    beach_shirt: (c) => !!top(c) && top(c).parts.includes('collar:camp') && top(c).r.params.worn === 'out' && rid(bottom(c)?.id ?? '') === 'men-shorts-beach',
    top_jeans: (c) => !!top(c) && trousers(bottom(c), ['slim']),
    top_trousers: (c) => !!top(c) && trousers(bottom(c)),
    top_skirt: (c) => !!top(c) && bottom(c)?.cat === 'bottom.skirt',
    dress: (c) => !!dress(c) && !top(c) && !bottom(c),
  };
  const bad = C.filter((c) => !LOOKS[c.kind]?.(c)).map((c) => `${c.variant}/${c.kind} (${c.garments.map((g) => rid(g.id)).join(', ')})`);
  check('P7.1 each kind looks like itself: a tee\'s short sleeves and round or V neck, jeans slim, chinos straight, a polo\'s and an office shirt\'s collar, a suit\'s jacket, shorts above the ankle, a skirt, a dress alone, the beach shirt\'s camp collar worn out over the beach\'s shorts',
    !bad.length, bad.length ? bad.join('; ') : Object.keys(LOOKS).map((k) => `${k} ${C.filter((c) => c.kind === k).length}`).join(', '));
}

// ---- 3. shapes vary between people
{
  const groups = new Map();
  for (const c of C) {
    const v = variantOf.get(c.variant), k = `${c.kind} ${v.band === 'older' ? 'adult' : v.band} ${v.sex}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c.garments.filter((g) => bespoke(g.id)).map((g) => rid(g.id)).join('+'));
  }
  const multi = [...groups].filter(([, s]) => s.length > 1), same = multi.filter(([, s]) => new Set(s).size < 2);
  // (a kind with one recipe a slot can't vary: office's and the suit's shirt and trousers, the beach's, jeans)
  const fixed = new Set(['office', 'suit', 'beach_shirt']);
  const wrong = same.filter(([k]) => !fixed.has(k.split(' ')[0]));
  check('P7.1 shapes vary between people: in each kind worn by two or more of a band\'s variants, their recipes differ (but the kinds with one recipe a slot: office, suit, the beach\'s)',
    !wrong.length, `${multi.length - same.length} of ${multi.length} kinds vary: ${multi.map(([k, s]) => `${k}: ${new Set(s).size} of ${s.length}`).join('; ')}${wrong.length ? `; the same: ${wrong.map(([k]) => k).join(', ')}` : ''}`);
}

// ---- 4. wearable() on every person's every garment
{
  // (on the body each outfit is fitted to and drawn as, the variant's own age and sex: W11's band, D3's line; and D4 on
  // every age of the variant: no adult-only shape on anyone under 18. The street's child variants run to 12 and the
  // wardrobe's child band to 10: a person of 10 to 12 is drawn as the child's body, in its clothes)
  const refused = [];
  let asked = 0;
  for (const c of C) {
    const v = variantOf.get(c.variant);
    for (const g of c.garments) {
      asked++;
      const m = manifest(g.id), why = unwearable(m, { age: v.dna.body.age, sex: v.dna.body.sex }) ?? (v.ages[0] < 18 && adultShape(m) ? `${adultShape(m)} is adult-only and ${v.id} is from ${v.ages[0]}` : null);
      if (why) refused.push(`${c.variant}/${c.kind} ${g.id}: ${why}`);
    }
  }
  const minorAdult = C.filter((c) => variantOf.get(c.variant).ages[0] < 18).flatMap((c) => c.garments.filter((g) => adultShape(manifest(g.id))).map((g) => g.id));
  check('P7.1 wearable() on every person\'s every garment: on the variant\'s own body (its age and sex), and no adult-only shape on a variant with anyone under 18', !refused.length && !minorAdult.length,
    `${asked} garments asked, ${refused.length} refused; adult-only shapes on the minors' variants ${minorAdult.length}${refused.length ? `: ${refused.slice(0, 8).join('; ')}` : ''}`);
}

// ---- 5. swimwear in the beach outfit only; underwear never as clothes; no print or traditional kind
{
  const swim = C.flatMap((c) => c.garments.filter((g) => SWIM.includes(rid(g.id)) && c.kind !== 'beach_shirt').map((g) => `${c.variant}/${c.kind} ${g.id}`));
  const under = C.flatMap((c) => c.garments.filter((g) => UNDER.includes(rid(g.id)) || /^base\./.test(manifest(g.id).category)).map((g) => `${c.variant}/${c.kind} ${g.id}`));
  const beach = C.filter((c) => c.kind === 'beach_shirt');
  const prints = Object.keys(index.kinds).filter((k) => OUTFIT_KINDS.find((o) => o.name === k)?.print || ['kaftan', 'smock', 'kaba'].includes(k));
  check('P7.1 swimwear in the beach outfit only (the bikini nowhere, the beach\'s shorts in its own outfit), underwear never worn as clothes, no print or traditional kind packed (D10)',
    !swim.length && !under.length && !prints.length && beach.length > 0,
    `the beach outfit on ${beach.map((c) => c.variant).join(', ')}; swimwear elsewhere ${swim.length}, underwear ${under.length}, print or traditional kinds ${prints.length} (unpacked: ${Object.keys(index.unpacked).join(', ')})${[...swim, ...under].length ? `: ${[...swim, ...under].join(', ')}` : ''}`);
}

// ---- 6. the budgets
{
  const over = C.flatMap((c) => Object.entries(c.levels).filter(([n, l]) => !l.within || l.triangles > BUDGET[n]).map(([n, l]) => `${c.variant}/${c.kind}/${n} ${l.triangles}`));
  const worst = (n) => C.reduce((a, c) => (c.levels[n].triangles > a.levels[n].triangles ? c : a), C[0]);
  const modes = (n) => Object.entries(C.reduce((m, c) => ({ ...m, [c.levels[n].mode]: (m[c.levels[n].mode] ?? 0) + 1 }), {})).map(([k, x]) => `${k} ${x}`).join(', ');
  const bytes = C.reduce((s, c) => s + c.bytes, 0);
  check('P7.2 every level of every outfit within Adam §11.1\'s budgets (near 7000, middle 1600, far 450)', !over.length,
    `${C.length} outfits; the most: ${['near', 'middle', 'far'].map((n) => `${n} ${worst(n).levels[n].triangles} (${worst(n).variant}/${worst(n).kind}; ${modes(n)})`).join(', ')}; the pack ${(bytes / 1024).toFixed(0)} KB${over.length ? `; over: ${over.join(', ')}` : ''}`);
}

// ---- 7 and 8. the bench, before and after
{
  const perf = here('docs/perf'), files = readdirSync(perf);
  const after = files.filter((f) => /-bespoke7-crowd-dressed\.json$/.test(f)).sort().pop(), before = files.filter((f) => /-bespoke7-before-crowd-dressed\.json$/.test(f)).sort().pop();
  if (!after || !before) check('P7.2 the crowd bench before and after', false, `before ${before ?? 'missing'}, after ${after ?? 'missing'}`);
  else {
    const A = JSON.parse(readFileSync(`${perf}/${after}`, 'utf8')).dressed, B = JSON.parse(readFileSync(`${perf}/${before}`, 'utf8')).dressed;
    const pair = A.map((a) => ({ a, b: B.find((b) => b.preset === a.preset && b.view === a.view) }));
    const draws = pair.filter(({ a, b }) => a.draws[1] !== b.draws[1] || a.draws[0] !== a.draws[1]);
    check('P7.2 the same draws at every preset and view: dressed as undressed, after as before', !draws.length,
      pair.filter(({ a }) => a.view === '1280x720').map(({ a, b }) => `${a.preset} ${b.draws[1]} -> ${a.draws[1]}`).join(', ') + (draws.length ? `; differ: ${draws.map(({ a }) => `${a.preset} ${a.view}`).join(', ')}` : ''));
    // (one run's measure moved by more than the gate: the same pack read +0.116 and -0.021 ms in two full runs, and the
    // pack before this phase +0.041 to +0.137. So every run of the phase is kept, <date>-bespoke7-k2-runs.json, and K2
    // is judged on their median at High, 1280 x 720, with the full runs' own median beside it)
    const runsFile = files.filter((f) => /-bespoke7-k2-runs\.json$/.test(f)).sort().pop();
    const R = runsFile ? JSON.parse(readFileSync(`${perf}/${runsFile}`, 'utf8')) : null, s = R?.summary ?? {};
    const all = s['phase7 all'], full = s['phase7 full'], high = s['phase7 high'], was = s['phase6 all'], cut = s['phase7-trimmed all'];
    const sign = (x) => `${x >= 0 ? '+' : ''}${x}`;
    check(`P7.2 (K2) the dressed crowd no dearer than +${K2} ms over the undressed at High, 1280 x 720 (the median of the phase's runs)`, !!all && all.median <= K2,
      all ? `${sign(all.median)} ms over ${all.runs} runs (${sign(all.min)} to ${sign(all.max)}); the full runs alone ${sign(full.median)} (${full.runs}: ${sign(full.min)} to ${sign(full.max)}), High alone ${sign(high.median)} (${high.runs}); `
        + `the pack before the phase ${sign(was.median)} (${was.runs}: ${sign(was.min)} to ${sign(was.max)}); ${cut ? `the trimmed experiment ${sign(cut.median)} (${cut.runs}); ` : ''}`
        + pair.map(({ a, b }) => `${a.preset} ${a.view} ${b.addedMs} -> ${a.addedMs} ms, triangles ${b.triangles[1]} -> ${a.triangles[1]}`).join('; ')
        : `no runs file (${runsFile ?? 'missing'})`);
  }
}

// ---- 9. the look
{
  const variants = [...new Set(C.map((c) => c.variant))], packed = statSync(`${DRESSED}/index.json`).mtimeMs;
  const sheet = (v) => here(`docs/adam/wardrobe/phase-j/street-${v}.png`);
  const stale = variants.filter((v) => !existsSync(sheet(v)) || statSync(sheet(v)).mtimeMs < packed);
  check('the look: every variant\'s street sheet (each outfit front, side and back at each level) drawn after the pack', !stale.length,
    `${variants.length - stale.length} of ${variants.length}${stale.length ? `; stale: ${stale.join(', ')}` : ''}`);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
