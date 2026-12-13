// node tools/human/hair_shots.mjs [--base=<url>] [--out=<dir>] [--sets=slots,styles,...]
// Phase 8's look-check of the hair (ADR-0012) in the Adam window's own page, on the stage's own hair: the
// acceptance is "hair fits any head in shots", so every style is shown on a different head (age, sex, build, tone,
// face preset), three-quarters from the front, and the long ones from the back too.
// - slots: Clay's sixteen street slots (s0..s15), each on its own head;
// - styles: more of his library's styles, across the textures;
// - children: a baby's and a toddler's own styles (ours), and older children in his;
// - back: the long styles from behind (the nape, the shoulders);
// - face: beards, moustaches, brows and the lashes;
// - body: body hair by age, sex and region (the age's defaults, and the DNA's own);
// - minors: the base layer every character under 18 wears (PROMPT §2);
// - lod: one character at the body's levels (the handshake: hair/lod.ts).
// Out: single shots in docs/adam/phase-8/shots/ (not kept in git), a contact sheet a set
// (docs/adam/phase-8/look-<set>.png), and shots.json with the hair's counts a shot. Exits non-zero on a page
// error or a hair error.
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
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4298, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4298/';
}
const out = here(opt('out', 'docs/adam/phase-8/shots'));
mkdirSync(out, { recursive: true });

// heads: [age, sex, melanin, weight, height, the face preset's index] (a preset by index: the pack's list)
const HEADS = [
  [26, 0.95, 0.85, 0.5, 0.6, 0], [41, 0.9, 0.62, 0.78, 0.5, 1], [19, 0.85, 0.95, 0.35, 0.7, 2], [33, 1, 0.45, 0.55, 0.4, 3],
  [52, 0.8, 0.75, 0.65, 0.5, 4], [24, 0.7, 0.9, 0.3, 0.8, 5], [37, 0.95, 0.2, 0.6, 0.55, 6], [29, 0.6, 0.7, 0.45, 0.5, 7],
  [22, 0.05, 0.88, 0.45, 0.45, 8], [34, 0.1, 0.55, 0.7, 0.4, 9], [27, 0, 0.97, 0.35, 0.6, 10], [45, 0.15, 0.8, 0.6, 0.5, 11],
  [20, 0.1, 0.35, 0.4, 0.55, 12], [31, 0.2, 0.68, 0.5, 0.35, 13], [60, 0.3, 0.92, 0.55, 0.5, 14], [25, 0, 0.12, 0.4, 0.6, 15],
];
const head = (i, more = {}) => {
  const [age, sex, melanin, weight, height, preset] = HEADS[i % HEADS.length];
  return { body: { age, sex, weight, height }, skin: { melanin }, preset, ...more };
};
const HEAD = { near: 1.45, yaw: 0.55, lift: 0.035 };
const LONG = { near: 2.1, yaw: 0.55, lift: -0.07 };
const SLOT_NAMES = ['buzz cut', 'afro taper', 'curly top fade', '360 waves', 'sponge twists', 'high top fade', 'short locs fade', 'afro',
  'afro puff', 'high bun, bangs', 'TWA', 'box braids', 'feed-in cornrows', 'short ponytail', 'curly afro', 'silk press'];
// (the women's slots on women's heads)
const SLOT_HEADS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const LONG_SLOTS = new Set([11, 13, 15]);

const SETS = {
  slots: SLOT_NAMES.map((n, k) => ({ id: `slot-s${k}`, label: `s${k} ${n}`, ...head(SLOT_HEADS[k]), hair: { slot: `s${k}` }, ...(LONG_SLOTS.has(k) ? LONG : HEAD) })),
  styles: [
    ['textured-quiff', 3], ['middle-part-flow', 6], ['surfer-layers', 7], ['slick-back-undercut', 1], ['frohawk', 2], ['freeform-locs', 5],
    ['long-wavy-side-part', 15], ['blunt-bob', 12], ['long-curly', 13], ['curly-bob', 9], ['bantu-knots', 10], ['long-locs', 14],
    ['two-puffs', 8], ['long-straight-centre', 12],
  ].map(([style, h]) => ({ id: `style-${style}`, label: style.replace(/-/g, ' '), ...head(h), hair: { slot: style }, ...(/long|bob|curly-bob/.test(style) ? LONG : HEAD) })),
  children: [
    { id: 'child-0.3', label: '4 months (the default fuzz)', body: { age: 0.3, sex: 0.5 }, skin: { melanin: 0.8 }, preset: 0 },
    { id: 'child-1.5', label: '18 months (default curls)', body: { age: 1.5, sex: 0.3 }, skin: { melanin: 0.9 }, preset: 1 },
    { id: 'child-2.5', label: '2.5 (default wisps)', body: { age: 2.5, sex: 0.7 }, skin: { melanin: 0.2 }, preset: 2 },
    { id: 'child-3-curls', label: '3, baby curls asked', body: { age: 3, sex: 0.6 }, skin: { melanin: 0.4 }, preset: 3, hair: { slot: 'baby-curls' } },
    { id: 'child-6', label: '6, curly afro (s14)', body: { age: 6, sex: 0.8 }, skin: { melanin: 0.85 }, preset: 4, hair: { slot: 's14' } },
    { id: 'child-9', label: '9, two puffs', body: { age: 9, sex: 0.1 }, skin: { melanin: 0.75 }, preset: 5, hair: { slot: 'two-puffs' } },
    { id: 'child-12', label: '12, box braids (s11)', body: { age: 12, sex: 0 }, skin: { melanin: 0.95 }, preset: 6, hair: { slot: 's11' }, ...LONG },
    { id: 'child-14', label: '14, high top fade (s5)', body: { age: 14, sex: 0.9 }, skin: { melanin: 0.6 }, preset: 7, hair: { slot: 's5' } },
  ].map((x) => ({ ...HEAD, near: 1.3, ...x })),
  back: [
    ['s11', 9, 'box braids'], ['s15', 15, 'silk press'], ['long-locs', 14, 'long locs'], ['long-straight-centre', 12, 'long straight'],
    ['s12', 10, 'feed-in cornrows'], ['s3', 0, '360 waves'], ['s6', 6, 'short locs fade'], ['s13', 13, 'short ponytail'],
  ].map(([slot, h, n]) => ({ id: `back-${slot}`, label: `${n} from behind`, ...head(h), hair: { slot }, ...LONG, yaw: Math.PI - 0.5 })),
  face: [
    ['full', 0, 'full beard'], ['boxed', 2, 'short boxed'], ['goatee', 3, 'goatee'], ['stubble', 6, 'stubble'],
    ['chinstrap', 4, 'chinstrap'], ['big', 1, 'big beard'], ['beardstache', 7, 'beardstache'], ['vanDyke', 5, 'pointed chin'],
  ].map(([b, h, n]) => ({ id: `beard-${b}`, label: n, ...head(h), hair: { slot: 's0' }, facialHair: { slot: b }, near: 1.05, yaw: 0.45 })),
};
SETS.face.push(
  ...['thick', 'thin', 'natural'].map((b, k) => ({ id: `brows-${b}`, label: `brows ${b}`, ...head(8 + k * 3), hair: { slot: 's10' }, eyebrows: { slot: b }, near: 0.55, lift: 0.04, yaw: 0.25 })),
  { id: 'lashes', label: 'the lashes (strands)', ...head(13), hair: { slot: 's9' }, atEyes: 0.13, one: true, yaw: 0.6 },
  { id: 'lashes-front', label: 'the lashes from the front', ...head(9), hair: { slot: 's15' }, atEyes: 0.3 },
);
const HAIRY = { chest: { density: 1, length: 0.7 }, abdomen: { density: 0.9, length: 0.6 }, arms: { density: 0.8, length: 0.5 }, forearms: { density: 1, length: 0.6 }, legs: { density: 1, length: 0.6 } };
const BODY = { framing: 'body', near: 0.4, lift: 0.4, yaw: 0.35 };
SETS.body = [
  { id: 'body-man-35', label: 'a man of 35, the age\'s', ...head(0, { body: { age: 35, sex: 1, weight: 0.5 } }), hair: { slot: 's0' } },
  { id: 'body-man-hairy', label: 'a man of 45, hairy', ...head(6, { body: { age: 45, sex: 1, weight: 0.65 } }), hair: { slot: 's3' }, bodyHair: HAIRY, colorFromHair: true },
  { id: 'body-man-coily', label: 'coily, melanin 0.9', ...head(2, { body: { age: 30, sex: 1, muscle: 0.7 } }), hair: { slot: 's7' }, bodyHair: { chest: { density: 0.8, length: 0.4 }, abdomen: { density: 0.7, length: 0.4 } } },
  { id: 'body-man-75', label: 'a man of 75 (greying)', ...head(4, { body: { age: 75, sex: 1 } }), hair: { slot: 's0' } },
  { id: 'body-woman-30', label: 'a woman of 30: the legs', ...head(9, { body: { age: 30, sex: 0 } }), framing: 'body', near: 0.45, lift: -0.55, yaw: 0.3 },
  { id: 'body-forearm', label: 'the forearm close', ...head(6, { body: { age: 45, sex: 1 } }), bodyHair: HAIRY, framing: 'hands', near: 0.6, lift: 0.05, yaw: 0.3 },
  { id: 'body-legs', label: 'the legs', ...head(1, { body: { age: 40, sex: 1 } }), bodyHair: HAIRY, framing: 'body', near: 0.45, lift: -0.55, yaw: 0.3 },
].map((x) => ({ ...BODY, ...x }));
SETS.minors = [
  { id: 'minor-8', label: '8: the base layer', body: { age: 8, sex: 0.6 }, skin: { melanin: 0.8 }, preset: 2, hair: { slot: 's1' } },
  { id: 'minor-8-back', label: '8 from behind', body: { age: 8, sex: 0.6 }, skin: { melanin: 0.8 }, preset: 2, hair: { slot: 's1' }, yaw: Math.PI },
  { id: 'minor-15f', label: '15: the base layer', body: { age: 15, sex: 0 }, skin: { melanin: 0.6 }, preset: 9, hair: { slot: 's13' } },
  { id: 'minor-15f-side', label: '15 from the side', body: { age: 15, sex: 0 }, skin: { melanin: 0.6 }, preset: 9, hair: { slot: 's13' }, yaw: 1.35 },
  { id: 'minor-16m', label: '16: the base layer', body: { age: 16, sex: 1 }, skin: { melanin: 0.4 }, preset: 3, hair: { slot: 's2' } },
  { id: 'adult-18', label: '18: none (adult)', body: { age: 18, sex: 1 }, skin: { melanin: 0.4 }, preset: 3, hair: { slot: 's2' } },
].map((x) => ({ framing: 'body', yaw: 0, ...x }));
const LOD_DNA = { ...head(1, { body: { age: 38, sex: 1, weight: 0.55 } }), hair: { slot: 's7' }, facialHair: { slot: 'boxed' }, bodyHair: { chest: { density: 0.9, length: 0.6 }, forearms: { density: 1, length: 0.6 } } };
// (each level from the same place, to see what changes; then at its own distance (PROMPT §11.1: close within 5-7 m,
// near 13-20 m, middle 30-70 m), to see that it holds there)
const LEVEL_AT = { editor: 1.6, close: 5, near: 15, middle: 45, far: 85 };
SETS.lod = Object.keys(LEVEL_AT).flatMap((level) => [
  { id: `lod-${level}`, label: level, ...LOD_DNA, level, framing: 'body', near: 0.42, lift: 0.42, yaw: 0.45 },
]).concat(Object.entries(LEVEL_AT).map(([level, d]) => ({ id: `lod-${level}-at`, label: `${level} at ${d} m`, ...LOD_DNA, level, framing: 'body', dist: d, toHead: true, yaw: 0.45 })));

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
  const presets = await page.evaluate(() => window.__human.useHuman.getState().manifest.presets.map((p) => p.id));
  console.log(`${presets.length} face presets`);
  for (const [set, shots] of Object.entries(SETS)) {
    report.sets[set] = [];
    for (const s of shots) {
      const dna = {
        ...dna0, body: { ...dna0.body, ...s.body }, skin: { ...dna0.skin, ...s.skin },
        face: s.preset != null && presets.length ? { ...dna0.face, presetBlend: [{ presetId: presets[s.preset % presets.length], weight: 1 }], regionBlends: {} } : dna0.face,
        hair: { slot: '', ...s.hair }, facialHair: s.facialHair ?? { slot: '' }, eyebrows: { slot: '', ...s.eyebrows }, eyelashes: { slot: '' },
        bodyHair: s.bodyHair ?? {}, colorFromHair: s.colorFromHair ?? true,
      };
      await page.evaluate((level) => { window.__human.editor.setLevel(level); }, s.level ?? 'editor');
      await page.evaluate((d) => { window.__human.editor.preview(d); }, dna);
      await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 30000 });
      // (the hair: the worker's grow for this DNA, then its fit to the body baked; twice idle in a row, a frame apart)
      await page.waitForTimeout(250);
      await page.waitForFunction(() => {
        const h = window.__human.editor.stage.hair, idle = !h.growing;
        const was = window.__hairIdle ?? false;
        window.__hairIdle = idle;
        return idle && was;
      }, null, { timeout: 60000, polling: 200 });
      await page.evaluate((s) => {
        const st = window.__human.editor.stage;
        st.lighting = 'studio';
        st.view.yaw = 0;
        st.frame(s.framing ?? 'face', true);
        st.lens = 85;
        if (s.near) { st.view.dist *= s.near; st.view.target.y += s.lift ?? 0; }
        // (the eyes: the eyes' part, the first group after the body's; each eye's vertices' mean)
        const eyes = () => {
          const g = st.body.geometry, gr = g.groups[1], idx = g.index.array, P = g.attributes.position.array;
          const c = [[0, 0, 0, 0], [0, 0, 0, 0]];
          for (let i = gr.start; i < gr.start + gr.count; i++) { const v = idx[i], k = P[3 * v] > 0 ? 0 : 1; c[k][0] += P[3 * v]; c[k][1] += P[3 * v + 1]; c[k][2] += P[3 * v + 2]; c[k][3]++; }
          return c.map((x) => x.slice(0, 3).map((y) => y / x[3]));
        };
        // (a level at its own distance is aimed at the head, where the hair is)
        if (s.dist) { st.view.dist = s.dist; st.view.pitch = 0; if (s.toHead) st.view.target.y = eyes()[0][1]; }
        st.view.yaw += s.yaw ?? 0;
        if (s.atEyes) {
          const e = eyes();
          const at = s.one ? e[0] : e[0].map((y, k) => (y + e[1][k]) / 2);
          st.view.target.set(at[0], at[1], at[2]);
          st.view.dist = s.atEyes;
          st.view.yaw = s.yaw ?? 0;
          st.view.pitch = 0;
          st.from = st.to = null;
        }
        st.invalidate();
      }, s);
      await page.waitForTimeout(700);
      const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const side = Math.min(box.width, box.height - 40);
      const clip = { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side };
      await page.screenshot({ path: `${out}/${s.id}.png`, clip });
      const hair = await page.evaluate(() => {
        const st = window.__human.editor.stage, h = st.hair.status;
        return { style: h.style, strands: h.strands, face: h.face, cardTris: h.cardTris, body: h.body, error: h.error, level: st.bodyLevel, baseLayer: st.baseLayer };
      });
      if (hair.error) report.errors.push(`${s.id}: hair: ${hair.error}`);
      report.sets[set].push({ id: s.id, label: s.label, hair });
      console.log(`  ${s.id}: ${hair.style ?? '-'} strands ${hair.strands} face ${hair.face} cards ${hair.cardTris} body ${hair.body}${hair.baseLayer ? ' (base layer)' : ''}`);
    }
    await page.evaluate(() => { window.__human.editor.setLevel('editor'); });
    const sheet = here(`docs/adam/phase-8/look-${set}.png`);
    const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), sheet, ...shots.map((s) => `${out}/${s.id}.png`),
      `--labels=${shots.map((s) => s.label.replace(/,/g, ';')).join(',')}`, `--cols=${set === 'lod' ? 5 : Math.min(shots.length, shots.length > 8 ? 6 : 4)}`, '--thumb=300'], { stdio: 'inherit' });
    if (py.status === 0) console.log(`${set}: ${sheet}`);
  }
  writeFileSync(`${out}/shots.json`, `${JSON.stringify(report, null, 2)}\n`);
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
