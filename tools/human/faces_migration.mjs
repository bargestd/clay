// node tools/human/faces_migration.mjs [--base=<url>]
// ADR-0009, "The 16 faces": a PROPOSAL for Kobina, nothing kept. Clay's sixteen faces (src/npc/faces.ts,
// FACE_DEFAULTS; read as text, never run) mapped onto Adam's face, each baked in the Adam window's own page
// and pictured. Out: docs/adam/phase-5/faces-migration/ (proposal.json, sheet.png, face-NN.png). Clay's world
// edits hold no faces of their own (settings.faces is empty in data/), so FACE_DEFAULTS is what there is.
//
// What maps now (Sculpt's landmark offsets, ADR-0009): the eyes' width and height (about each eye's centre, along its
// corners and its lids) and lift; the brows' lift and arch; the lips' width (the corners out) and fullness (each lip
// away from the stomion). The iris tone goes to eyes.irisColor; a woman's lashes to the fullest lash card set.
// What waits: the brows' thickness and the beards (Clay's hair system, Phase 8), the lip tint and the eyeliner (skin
// and makeup, Phase 7). Every face starts from the mean face (no preset): Clay's faces are one head a sex, their own
// eyes, brows and lips on it. Each face's sex is its slot's (0 to 7 men's, 8 to 15 women's); the body is the default's.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

// ---- Clay's faces, as text
const SRC = 'src/npc/faces.ts';
const text = readFileSync(clay(SRC), 'utf8');
const block = text.slice(text.indexOf('export const FACE_DEFAULTS'), text.indexOf('];', text.indexOf('export const FACE_DEFAULTS')));
const NAMES = ['eyeW', 'eyeH', 'eyeLift', 'eyeTone', 'browThick', 'browLift', 'browArch', 'lipW', 'lipH', 'lipTint', 'beard', 'liner', 'lashes', 'shape', 'nose', 'chin', 'mouth'];
const faces = [...block.matchAll(/^\s*f\((.*)\),\s*$/gm)].map((m) => {
  const args = JSON.parse(`[${m[1].replace(/'/g, '"')}]`);
  return Object.fromEntries(NAMES.map((k, i) => [k, args[i]]).concat(args.length > 17 ? [['head', args[17]], ['forehead', args[18]]] : []));
});
if (faces.length !== 16) throw new Error(`${SRC}: ${faces.length} faces read, 16 expected`);
const BEARDS = ['None', 'Full', 'Goatee', 'Short'];
for (const [k, f] of faces.entries()) {
  if (f.shape !== 'As made' || f.nose !== 'As made' || f.chin !== 'As made' || f.mouth.some((x) => x !== 0) || f.head || f.forehead) {
    throw new Error(`face ${k}: a shape, nose, chin, mouth or head of its own; this tool maps only the eyes, brows and lips`);
  }
}

let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4297, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4297/';
}
const out = here('docs/adam/phase-5/faces-migration');
mkdirSync(out, { recursive: true });

const mix = (a, b, t) => a.map((x, i) => Math.round((x + (b[i] - x) * t) * 1000) / 1000);
const DARK_BROWN = [0.2, 0.12, 0.07], HAZEL = [0.45, 0.33, 0.15];
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const mul = (a, k) => a.map((x) => x * k);
const len = (a) => Math.hypot(...a);
const unit = (a) => mul(a, 1 / (len(a) || 1));

const browser = await launchGpuBrowser({ uncapped: false });
const proposal = { tool: 'tools/human/faces_migration.mjs', source: `clay/${SRC} (FACE_DEFAULTS, read as text)`, status: 'proposal: nothing is kept or retired without Kobina\'s word', faces: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.waitForTimeout(500);
  // (the pictures are the face alone: the gizmo, the toolbox and the other overlays hidden)
  await page.addStyleTag({ content: '.chm-view > :not(canvas) { visibility: hidden !important; }' });
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  const ids = await page.evaluate(() => window.__human.editor.face.landmarks.map((l) => l.id));
  const bake = (dna) => page.evaluate(async (dna) => {
    const r = await window.__human.editor.client.ask({ type: 'bake', dna: JSON.stringify(dna) });
    if (r.type !== 'bake') throw new Error(JSON.stringify(r).slice(0, 300));
    return { landmarks: Array.from(r.bake.landmarks), face: r.report.face, issues: r.report.issues };
  }, dna);
  const canonical = (dna) => page.evaluate(async (dna) => (await window.__human.editor.client.ask({ type: 'canonical', dna: JSON.stringify(dna) })).dna, dna);

  // ---- the mean face of each sex: where its landmarks are, and the face's scale
  const at = {};
  for (const sex of [1, 0]) {
    const b = await bake({ ...dna0, body: { ...dna0.body, sex }, face: { presetBlend: [], regionBlends: {}, sculpt: {}, asymmetry: 0 } });
    at[sex] = { p: Object.fromEntries(ids.map((id, i) => [id, b.landmarks.slice(3 * i, 3 * i + 3)])), k: b.face.faceScale };
  }

  for (const [k, f] of faces.entries()) {
    const sex = k < 8 ? 1 : 0, { p, k: scale } = at[sex];
    const move = {};
    const put = (id, d) => { move[id] = add(move[id] ?? [0, 0, 0], d); };
    for (const s of ['l', 'r']) {
      // the eye: about its centre, the corners along their line, the lids along theirs; then lifted
      const inner = p[`eye-inner-${s}`], outer = p[`eye-outer-${s}`], up = p[`lid-upper-${s}`], lo = p[`lid-lower-${s}`];
      const u = unit(sub(outer, inner)), w = len(sub(outer, inner)), v = unit(sub(up, lo)), h = len(sub(up, lo));
      put(`eye-outer-${s}`, mul(u, ((f.eyeW - 1) * w) / 2));
      put(`eye-inner-${s}`, mul(u, (-(f.eyeW - 1) * w) / 2));
      put(`lid-upper-${s}`, mul(v, ((f.eyeH - 1) * h) / 2));
      put(`lid-lower-${s}`, mul(v, (-(f.eyeH - 1) * h) / 2));
      for (const e of ['eye-inner', 'eye-outer', 'lid-upper', 'lid-lower']) put(`${e}-${s}`, [0, f.eyeLift / 1000, 0]);
      // the brows: lifted, the middle more for the arch
      for (const b of ['brow-inner', 'brow-mid', 'brow-outer']) put(`${b}-${s}`, [0, f.browLift / 1000, 0]);
      put(`brow-mid-${s}`, [0, f.browArch / 1000, 0]);
    }
    // the lips: the corners out along the mouth's line, each lip away from the stomion
    const cl = p['mouth-corner-l'], cr = p['mouth-corner-r'], m = unit(sub(cl, cr)), mw = len(sub(cl, cr));
    put('mouth-corner-l', mul(m, ((f.lipW - 1) * mw) / 2));
    put('mouth-corner-r', mul(m, (-(f.lipW - 1) * mw) / 2));
    put('upper-lip', mul(sub(p['upper-lip'], p.stomion), f.lipH - 1));
    put('lower-lip', mul(sub(p['lower-lip'], p.stomion), f.lipH - 1));
    // the offsets: the move over the face's scale, in the DNA's metres, the zero ones left out
    const sculpt = {};
    for (const [id, d] of Object.entries(move)) {
      const o = d.map((x) => Math.round(Math.max(-0.03, Math.min(0.03, x / scale)) * 1e6) / 1e6);
      if (o.some((x) => Math.abs(x) > 1e-6)) sculpt[id] = o;
    }
    const name = `Clay face ${String(k).padStart(2, '0')} (${sex ? 'man' : 'woman'})`;
    const dna = JSON.parse(await canonical({
      ...dna0, name, body: { ...dna0.body, sex }, face: { presetBlend: [], regionBlends: {}, sculpt, asymmetry: 0 },
      eyes: { ...dna0.eyes, irisColor: mix(DARK_BROWN, HAZEL, f.eyeTone) },
      eyelashes: { ...dna0.eyelashes, cards: f.lashes ? 'lashes-04' : 'lashes-01' },
    }));
    const b = await bake(dna);
    // the picture: the face in the window, framed
    await page.evaluate((d) => { const ed = window.__human.editor; ed.preview(d); }, dna);
    await page.waitForFunction(() => { const s = window.__human.useHuman.getState(); return s.baked === s.dna; }, null, { timeout: 20000 });
    await page.evaluate(() => { const st = window.__human.editor.stage; st.frame('face', true); st.lens = 85; st.invalidate(); });
    await page.waitForTimeout(450);
    const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const side = Math.min(box.width, box.height - 70);
    const file = `face-${String(k).padStart(2, '0')}.png`;
    await page.screenshot({ path: `${out}/${file}`, clip: { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side } });
    proposal.faces.push({
      slot: k, name, sex: sex ? 'man' : 'woman', picture: file, clay: f,
      mapped: {
        sculpt: Object.keys(sculpt).length, irisColor: dna.eyes.irisColor, eyelashes: dna.eyelashes.cards,
        sculptMissMm: +b.face.sculptMissMm.toFixed(2), identityD: +b.face.identityD.toFixed(2), pushed: b.face.pushed, validator: b.issues.length,
      },
      waits: [
        f.browThick !== 1 && { field: 'browThick', value: f.browThick, to: 'Clay\'s hair system: the brows\' thickness (Phase 8)' },
        f.beard !== 0 && { field: 'beard', value: BEARDS[f.beard], to: 'Clay\'s hair system: its beards and their presets (Phase 8)' },
        f.lipTint !== 0 && { field: 'lipTint', value: f.lipTint, to: 'skin and makeup: the lips (Phase 7)' },
        f.liner && { field: 'liner', value: true, to: 'makeup: eyeliner (Phase 7)' },
      ].filter(Boolean),
      dna,
    });
    console.log(`${name}: ${Object.keys(sculpt).length} landmarks, miss ${b.face.sculptMissMm.toFixed(2)} mm, identity ${b.face.identityD.toFixed(2)}${b.face.pushed ? ' (pushed)' : ''}`);
  }
  proposal.errors = errors;
  writeFileSync(`${out}/proposal.json`, `${JSON.stringify(proposal, null, 2)}\n`);
  // ---- the sheet: four by four, each with its slot and what waits
  execFileSync('node', [here('tools/py.mjs'), here('tools/human/faces_sheet.py'), out], { stdio: 'inherit' });
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
