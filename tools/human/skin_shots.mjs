// node tools/human/skin_shots.mjs [--base=<url>] [--out=<dir>] [--sets=tones,ages,...]
// Phase 7's look-check of the skin (ADR-0011) in the Adam window's own page, through the stage's own shader:
// - tones: melanin across the range at 30, the face framed (studio light);
// - ages: a baby to an old face at one tone;
// - close: the cheek and nose at 100 mm, close (the pores and furrows), young and old;
// - light: one face under the game's sun at three hours (the subsurface at the terminator);
// - hands: the palms (the template's lighter palms) at three tones;
// - makeup: a full look (foundation, blush, eyeshadow, liner, lips) at three tones, and the lips and eyes close;
// - marks: moles, blemishes, freckles and an old face's age spots;
// - eyes: iris colours and patterns, the pupil, the sclera's tint, the age (a baby's, the arcus at 80), from the side;
// - teeth: an open smile at two tones (the gums), the shades and the ages;
// - even: the template's mottling on and off (unevenTone); wrinkles: the lines at rest by age and set; zero: an old
//   face's age spots by age and at 0.
// Out: single shots in docs/adam/phase-7/shots/ (not kept in git) and a contact sheet a set
// (docs/adam/phase-7/look-<set>.png), and shots.json. Exits non-zero on a page error.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4299, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4299/';
}
const out = here(opt('out', 'docs/adam/phase-7/shots'));
mkdirSync(out, { recursive: true });

const tones = [0.05, 0.25, 0.45, 0.6, 0.75, 0.88, 1.0];
const LOOK = {
  foundation: { color: null, amount: 0.5 }, blush: { color: [0.85, 0.44, 0.42], amount: 0.55 }, eyeshadow: { color: [0.42, 0.27, 0.36], amount: 0.8 },
  eyeliner: { color: [0.06, 0.05, 0.05], amount: 1 }, lips: { color: [0.66, 0.12, 0.17], amount: 0.85 },
};
const SETS = {
  tones: tones.map((m) => ({ id: `tone-${m}`, label: `melanin ${m}`, body: { age: 30, sex: 0.3 }, skin: { melanin: m } })),
  ages: [0.5, 4, 12, 30, 55, 80].map((a) => ({ id: `age-${a}`, label: `age ${a}`, body: { age: a, sex: 0.6 }, skin: { melanin: 0.75 } })),
  close: [[0.3, 25], [0.3, 75], [0.8, 25], [0.8, 75]].map(([m, a]) => ({ id: `close-${m}-${a}`, label: `melanin ${m} age ${a}`, body: { age: a, sex: 0.7 }, skin: { melanin: m }, close: true })),
  light: [7, 10, 17.5].map((h) => ({ id: `sun-${h}`, label: `sun ${h} h`, body: { age: 30, sex: 0.4 }, skin: { melanin: 0.7 }, hour: h })),
  hands: [0.3, 0.7, 0.95].map((m) => ({ id: `hands-${m}`, label: `melanin ${m}`, body: { age: 30, sex: 0.5 }, skin: { melanin: m }, framing: 'hands' })),
  makeup: [
    ...[0.2, 0.6, 0.92].map((m) => ({ id: `makeup-${m}`, label: `full look at melanin ${m}`, body: { age: 28, sex: 0.1 }, skin: { melanin: m, makeup: LOOK }, near: 0.75 })),
    { id: 'makeup-bare', label: 'bare at melanin 0.6', body: { age: 28, sex: 0.1 }, skin: { melanin: 0.6 }, near: 0.75 },
    { id: 'makeup-eyes', label: 'the eyes close', body: { age: 28, sex: 0.1 }, skin: { melanin: 0.35, makeup: LOOK }, near: 0.34, lift: 0.012 },
    { id: 'makeup-lips', label: 'the lips close', body: { age: 28, sex: 0.1 }, skin: { melanin: 0.35, makeup: LOOK }, near: 0.34, lift: -0.042 },
    { id: 'makeup-side', label: 'from the side', body: { age: 28, sex: 0.1 }, skin: { melanin: 0.6, makeup: LOOK }, near: 0.7, yaw: 0.9 },
  ],
  marks: [
    { id: 'marks-moles', label: 'moles 1 on the chest', body: { age: 30, sex: 0.6 }, skin: { melanin: 0.25, moles: { seed: 7, density: 1 } }, framing: 'body', near: 0.42, lift: 0.3 },
    { id: 'marks-moles-face', label: 'moles 1 on the face', body: { age: 30, sex: 0.6 }, skin: { melanin: 0.25, moles: { seed: 7, density: 1 } } },
    { id: 'marks-blem', label: 'blemishes 0.8', body: { age: 17, sex: 0.7 }, skin: { melanin: 0.45, blemishes: { seed: 3, density: 0.8 } } },
    { id: 'marks-freckles', label: 'freckles 0.7', body: { age: 25, sex: 0.3 }, skin: { melanin: 0.1, pheomelaninRatio: 0.8, freckles: 0.7 } },
    { id: 'marks-spots', label: 'age spots at 78', body: { age: 78, sex: 0.6 }, skin: { melanin: 0.3, ageDetail: 0.8 } },
    { id: 'marks-spots-hands', label: 'age spots on the hands', body: { age: 78, sex: 0.6 }, skin: { melanin: 0.3, ageDetail: 0.8 }, framing: 'hands' },
  ],
  // (Kobina, 27 Nov 2026) the template's mottling on and off, on a deep and a middle skin
  even: [0.92, 0.6].flatMap((m) => [true, false].map((on) => ({
    id: `even-${m}-${on ? 'uneven' : 'even'}`, label: `melanin ${m} ${on ? 'uneven (default)' : 'even'}`,
    body: { age: 35, sex: 0.7 }, skin: { melanin: m, pheomelaninRatio: 0.3, ...(on ? {} : { unevenTone: false }) }, framing: 'body', near: 0.42, lift: 0.3,
  }))),
  // the lines at rest: none, the age's, and set
  wrinkles: [
    { id: 'wr-30', label: 'age 30 by age (none)', age: 30 },
    { id: 'wr-30-60', label: 'age 30 wrinkles 0.6', age: 30, w: 0.6 },
    { id: 'wr-75', label: 'age 75 by age', age: 75 },
    { id: 'wr-75-0', label: 'age 75 wrinkles 0', age: 75, w: 0 },
    { id: 'wr-75-50', label: 'age 75 wrinkles 0.5', age: 75, w: 0.5 },
    { id: 'wr-75-100', label: 'age 75 wrinkles 1', age: 75, w: 1 },
    { id: 'wr-75-100-deep', label: 'age 75 wrinkles 1 melanin 0.9', age: 75, w: 1, m: 0.9 },
  ].map((x) => ({ id: x.id, label: x.label, body: { age: x.age, sex: 0.7 }, skin: { melanin: x.m ?? 0.35, ...(x.w == null ? {} : { wrinkles: x.w }) }, near: 0.8, yaw: 0.35 })),
  // zero means zero: an old face with no moles or freckles, its age spots by age and at 0
  zero: [
    { id: 'zero-78-age', label: 'age 78 spots by age', skin: { melanin: 0.3, ageDetail: 0.8 } },
    { id: 'zero-78-0', label: 'age 78 age spots 0', skin: { melanin: 0.3, ageDetail: 0.8, ageSpots: 0 } },
    { id: 'zero-78-hands-age', label: 'hands spots by age', skin: { melanin: 0.3, ageDetail: 0.8 }, framing: 'hands' },
    { id: 'zero-78-hands-0', label: 'hands age spots 0', skin: { melanin: 0.3, ageDetail: 0.8, ageSpots: 0 }, framing: 'hands' },
    { id: 'zero-40-1', label: 'age 40 age spots 1', body: { age: 40, sex: 0.6 }, skin: { melanin: 0.3, ageSpots: 1 } },
  ].map((x) => ({ body: { age: 78, sex: 0.6 }, ...x })),
};
// (the eyes' shots aim at the eyes themselves: `eyes` the distance (m) to both eyes' middle, or to the left eye's with `one`)
const EYE = { atEyes: 0.4 };
const ONE_EYE = { atEyes: 0.12, one: true };
SETS.eyes = [
  { id: 'eyes-brown', label: 'brown default', eyes: {} },
  { id: 'eyes-dark', label: 'dark brown limbal 0.9', eyes: { irisColor: [0.16, 0.09, 0.05], limbalRing: 0.9 }, skin: { melanin: 0.9 } },
  { id: 'eyes-blue', label: 'blue fine', eyes: { irisColor: [0.36, 0.52, 0.7], irisPattern: 'fine' }, skin: { melanin: 0.1 } },
  { id: 'eyes-green', label: 'green crypts', eyes: { irisColor: [0.36, 0.48, 0.3], irisPattern: 'crypts' }, skin: { melanin: 0.15, pheomelaninRatio: 0.8 } },
  { id: 'eyes-hazel', label: 'hazel central', eyes: { irisColor: [0.46, 0.4, 0.22], irisPattern: 'central' }, skin: { melanin: 0.35 } },
  { id: 'eyes-grey', label: 'grey furrowed', eyes: { irisColor: [0.5, 0.55, 0.58], irisPattern: 'furrowed' }, skin: { melanin: 0.2 } },
  { id: 'eyes-pupil', label: 'pupil 0.9', eyes: { pupil: 0.9 } },
  { id: 'eyes-sclera', label: 'sclera tint 0.8', eyes: { scleraTint: 0.8 } },
  { id: 'eyes-80', label: 'age 80 (the arcus)', body: { age: 80, sex: 0.6 }, eyes: { irisColor: [0.36, 0.52, 0.7] }, skin: { melanin: 0.3 } },
  { id: 'eyes-baby', label: 'a baby', body: { age: 0.5, sex: 0.5 }, eyes: { irisColor: [0.4, 0.5, 0.6] }, skin: { melanin: 0.4 }, atEyes: 0.3 },
  { id: 'eyes-side', label: 'from the side', eyes: { irisColor: [0.36, 0.52, 0.7] }, yaw: 0.7, atEyes: 0.25, one: true },
  { id: 'eye-brown', label: 'one eye brown', ...ONE_EYE },
  { id: 'eye-blue', label: 'one eye blue fine', eyes: { irisColor: [0.36, 0.52, 0.7], irisPattern: 'fine' }, skin: { melanin: 0.1 }, ...ONE_EYE },
  { id: 'eyes-look', label: 'looking left and up', eyes: { irisColor: [0.36, 0.48, 0.3] }, expr: { eyeLookOutLeft: 0.7, eyeLookInRight: 0.7, eyeLookUpLeft: 0.4, eyeLookUpRight: 0.4 } },
].map((x) => ({ ...EYE, body: { age: 30, sex: 0.4 }, skin: { melanin: 0.6 }, ...x }));
const SMILE = { jawOpen: 0.18, mouthSmileLeft: 0.8, mouthSmileRight: 0.8, mouthUpperUpLeft: 0.5, mouthUpperUpRight: 0.5, mouthLowerDownLeft: 0.4, mouthLowerDownRight: 0.4 };
SETS.teeth = [
  { id: 'teeth-fair', label: 'melanin 0.2 shade 0.3', skin: { melanin: 0.2 }, mouth: { teethColor: 0.3 } },
  { id: 'teeth-deep', label: 'melanin 0.9 shade 0.3', skin: { melanin: 0.9 }, mouth: { teethColor: 0.3 } },
  { id: 'teeth-white', label: 'shade 0', skin: { melanin: 0.55 }, mouth: { teethColor: 0 } },
  { id: 'teeth-yellow', label: 'shade 1', skin: { melanin: 0.55 }, mouth: { teethColor: 1 } },
  { id: 'teeth-70', label: 'age 70 shade 0.5', body: { age: 70, sex: 0.6 }, skin: { melanin: 0.55 } },
  { id: 'teeth-10', label: 'age 10 shade 0.5', body: { age: 10, sex: 0.6 }, skin: { melanin: 0.55 } },
].map((x) => ({ near: 0.3, lift: -0.052, expr: SMILE, body: { age: 30, sex: 0.6 }, ...x }));
const only = opt('sets', '').split(',').filter(Boolean);
for (const k of Object.keys(SETS)) if (only.length && !only.includes(k)) delete SETS[k];

const browser = await launchGpuBrowser({ uncapped: false });
const report = { sets: {}, errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`${m.type()}: ${m.text()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.waitForFunction(() => window.__human.editor.stage.skinJson != null, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.chm-view > :not(canvas) { visibility: hidden !important; }' });
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  const shapes = await page.evaluate(() => window.__human.editor.exprShapes());
  for (const [set, shots] of Object.entries(SETS)) {
    report.sets[set] = [];
    for (const s of shots) {
      const dna = { ...dna0, body: { ...dna0.body, ...s.body }, skin: { ...dna0.skin, ...s.skin }, eyes: { ...dna0.eyes, ...s.eyes }, mouth: { ...dna0.mouth, ...s.mouth } };
      // (the foundation's colour: the skin's own, as the panel offers it)
      if (dna.skin.makeup?.foundation && !dna.skin.makeup.foundation.color) {
        const c = await page.evaluate((sk) => window.__human.skinRgb(window.__human.editor.stage.skinJson, sk, true), dna.skin);
        dna.skin.makeup = { ...dna.skin.makeup, foundation: { color: c, amount: dna.skin.makeup.foundation.amount } };
      }
      await page.evaluate((d) => { window.__human.editor.preview(d); }, dna);
      await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 20000 });
      // (an expression: the shapes' weights by name; the carry comes with the bake that an expression asks for)
      const w = shapes.map((n) => s.expr?.[n] ?? 0);
      await page.evaluate((w) => { window.__human.editor.setExpression(w); }, w);
      if (s.expr) await page.waitForFunction(() => window.__human.editor.carry != null && window.__human.editor.stage.exprInfo.entries > 0, null, { timeout: 20000 });
      await page.evaluate((s) => {
        const st = window.__human.editor.stage;
        st.lighting = s.hour != null ? 'game' : 'studio';
        if (s.hour != null) st.hour = s.hour;
        // (a framing keeps the view's yaw: each shot starts from the front, or the yaws would add up shot to shot)
        st.view.yaw = 0;
        st.frame(s.framing ?? 'face', true);
        st.lens = s.close ? 100 : 85;
        if (s.close) { st.view.dist *= 0.3; st.view.yaw += 0.45; st.view.target.y -= 0.01; }
        if (s.near) { st.view.dist *= s.near; st.view.yaw += s.yaw ?? 0; st.view.target.y += s.lift ?? 0; }
        if (s.atEyes) {
          // (the eyes' part: the first group after the body's; each eye's vertices' mean)
          const g = st.body.geometry, gr = g.groups[1], idx = g.index.array, P = g.attributes.position.array;
          const c = [[0, 0, 0, 0], [0, 0, 0, 0]];
          for (let i = gr.start; i < gr.start + gr.count; i++) { const v = idx[i], k = P[3 * v] > 0 ? 0 : 1; c[k][0] += P[3 * v]; c[k][1] += P[3 * v + 1]; c[k][2] += P[3 * v + 2]; c[k][3]++; }
          const e = c.map((x) => x.slice(0, 3).map((y) => y / x[3]));
          const at = s.one ? e[0] : e[0].map((y, k) => (y + e[1][k]) / 2);
          st.view.target.set(at[0], at[1], at[2]);
          st.view.dist = s.atEyes;
          st.view.yaw = s.yaw ?? 0;
          st.view.pitch = 0;
          st.from = st.to = null;
        }
        st.invalidate();
      }, s);
      await page.waitForTimeout(600);
      const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const side = Math.min(box.width, box.height - 40);
      const clip = { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side };
      await page.screenshot({ path: `${out}/${s.id}.png`, clip });
      report.sets[set].push({ id: s.id, label: s.label });
    }
    const sheet = here(`docs/adam/phase-7/look-${set}.png`);
    const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), sheet, ...shots.map((s) => `${out}/${s.id}.png`),
      `--labels=${shots.map((s) => s.label).join(',')}`, `--cols=${Math.min(shots.length, 7)}`, '--thumb=300'], { stdio: 'inherit' });
    if (py.status === 0) console.log(`${set}: ${sheet}`);
  }
  writeFileSync(`${out}/shots.json`, `${JSON.stringify(report, null, 2)}\n`);
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
