// Phase I's flows (PROMPT §13 Phase I, I4): the Wardrobe tab driven in the Adam window by Playwright, as a person
// would: a garment imported (read, detected, computed, tried on, packaged), worn, posed; the presets dressing an adult
// and a child; a worn garment's sections (three colours, a print, the hem's width dragged by its handle in the
// picture); the overlays. Each step's state read back from the page, and the window shot.
//   node tools/human/wardrobe/checks/i_flows.mjs [--base=<url>] [--keep]
// The garment is Clay's Bucket Hat (models/clothing/Bucket Hat: its OBJ and textures, read, never run). Its package goes
// into the library (POST /__garment) as imported/bucket-hat-flow-test; after the run the library's index, the package
// and ATTRIBUTION.md are put back as they were, unless --keep.
// With no --base the sandbox's dev server is started here (Vite from Clay's node_modules, Adam's config).
// Writes docs/adam/wardrobe/phase-i/flows.json and the shots in phase-i/flows/. Exit 1 if a step fails.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { clay, here } from '../../../clay.mjs';
import { launchGpuBrowser } from '../../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const keep = argv.includes('--keep');
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4296, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4296/';
}
const OUT = here('docs/adam/wardrobe/phase-i');
const SHOTS = `${OUT}/flows`;
mkdirSync(SHOTS, { recursive: true });
const GARMENTS = here('public/data/v1/npc/garments');
const ID = 'imported/bucket-hat-flow-test';
const HAT = clay('models/clothing/Bucket Hat');
const FILES = ['model_0.obj', 'BowlerHat_Base_Triangles.png', 'BowlerHat_Normal_OpenGL.png', 'BowlerHat_Roughness.png'].map((f) => `${HAT}/${f}`);
// (what the run changes, put back after)
const saved = { index: readFileSync(`${GARMENTS}/index.json`, 'utf8'), attribution: readFileSync(here('ATTRIBUTION.md'), 'utf8') };

const results = { date: new Date().toISOString().slice(0, 10), steps: [], errors: [] };
const step = (name, ok, note = '') => {
  results.steps.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};

const browser = await launchGpuBrowser({ uncapped: false });
let page = null;
let at = 'the start';
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => results.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') results.errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) results.errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 90000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready', null, { timeout: 60000 });
  await page.waitForTimeout(800);
  // the camera, framed now (a drawn frame forced: a page out of view draws none)
  await page.evaluate(() => {
    window.__draw = () => { const s = window.__human.editor.stage, c = s.renderer.domElement; s.redraw(); s.draw(c.clientWidth, c.clientHeight, 0); };
    window.__look = (f, yaw, k = 1, pitch = 0.05) => { const s = window.__human.editor.stage; s.frame(f, true); s.view.yaw = yaw; s.view.pitch = pitch; s.view.dist *= k; s.from = s.to = null; s.needsDraw = true; window.__draw(); };
  });
  const shot = async (name, look) => {
    if (look) await page.evaluate((l) => window.__look(...l), look);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__draw());
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  const worn = () => page.evaluate(() => window.__human.editor.stage.garments.children.map((c) => c.name.replace(/^garment /, '')));
  const waitWorn = (ids) => page.waitForFunction((want) => { const g = window.__human.editor.stage.garments.children.map((c) => c.name.replace(/^garment /, '')); return want.every((w) => g.includes(w)) && g.length === want.length; }, ids, { timeout: 60000 });
  // the dock's Wardrobe tab (the bottom-left group, beside Presets: Kobina's)
  // (a rail tab toggles its group: clicked only when it isn't the group's shown tab)
  const dockTab = async (name) => {
    const all = page.locator(`button.dock-rail-tab[aria-label="${name}"]`);
    for (let i = 0; i < await all.count(); i++) {
      const t = all.nth(i), b = await t.boundingBox();
      if (!b || b.x >= 320 || b.y <= 300) continue;
      if ((await t.getAttribute('aria-pressed')) !== 'true') await t.click();
      await page.waitForTimeout(300);
      return (await t.getAttribute('aria-pressed')) === 'true';
    }
    return false;
  };

  // ---- the import
  step('the Wardrobe tab opens in the bottom-left dock', await dockTab('Wardrobe'));
  await page.getByRole('tab', { name: 'Import', exact: true }).click();
  await page.locator('input[type=file][accept*=".obj"]').setInputFiles(FILES);
  await page.getByText('model_0.obj · OBJ').waitFor({ timeout: 30000 });
  const read = await page.locator('.chm-wd-drop p').innerText();
  step('the OBJ and its textures are read', /1,843 vertices/.test(read), read);
  await page.getByLabel('The garment\'s name').fill('Bucket Hat (flow test)');
  await page.getByLabel('Category').selectOption('headwear.hat');
  await page.getByRole('group', { name: 'The ages it is made for' }).getByLabel('adult').check();
  await page.getByLabel('Licence').fill('as bought');
  await page.getByLabel('Author').fill('Clay models folder');
  await page.getByLabel('Source').fill('models/clothing/Bucket Hat/model_0.obj');
  await page.getByRole('button', { name: 'Detect', exact: true }).click();
  await page.getByRole('button', { name: 'Compute the levels' }).waitFor({ timeout: 60000 });
  const aligned = await page.evaluate(() => document.querySelector('.chm-wd-drop')?.closest('.chm-panel, [class*=panel]')?.innerText ?? document.body.innerText);
  step('detect: a hat, its rim, its brim rigid; moved with its own front kept', /headwear\.hat/.test(aligned) && /rim/.test(aligned) && /brim/.test(aligned) && /keeps the file's front/.test(aligned),
    (/Aligned\n([^\n]+)/.exec(aligned)?.[1] ?? '').slice(0, 160));
  await shot('1-detect');
  await page.getByRole('button', { name: 'Compute the levels' }).click();
  await page.getByRole('button', { name: 'Try on', exact: true }).waitFor({ timeout: 120000 });
  const levels = await page.locator('text=/triangles · \\d+ KB/').allInnerTexts();
  step('compute: five levels', levels.length === 5, levels.join('; '));
  await page.getByRole('button', { name: 'Try on', exact: true }).click();
  await page.locator('.chm-wd-verdict').waitFor({ timeout: 180000 });
  const verdict = await page.locator('.chm-wd-verdict').innerText();
  await page.waitForFunction(() => document.querySelectorAll('.chm-wd-grid img').length >= 6, null, { timeout: 60000 }).catch(() => {});
  const tiles = await page.locator('.chm-wd-grid img').count();
  step('try on: the QA passes on the adult targets, its grid drawn', /PASS/.test(verdict) && tiles >= 6, `${verdict.trim()}; ${tiles} pictures`);
  await page.locator('.chm-wd-verdict').scrollIntoViewIfNeeded();
  await shot('2-try-on');
  await page.locator('.chm-wd-pack button').first().click();
  await page.getByText('is in the library').waitFor({ timeout: 60000 });
  const files = existsSync(`${GARMENTS}/${ID}`) ? readFileSync(`${GARMENTS}/index.json`, 'utf8').includes(ID) : false;
  step('package: into the library and its index', files, `${GARMENTS.replace(here() + '/', '')}/${ID}`);
  // the package byte for byte the tool's (the artist garment's levels, imported by library.mjs from the same file)
  const same = ['editor', 'close', 'near', 'middle', 'far'].every((l) => {
    const a = `${GARMENTS}/artist/bucket-hat/bucket-hat.${l}.hgld`, b = `${GARMENTS}/${ID}/bucket-hat-flow-test.${l}.hgld`;
    return existsSync(a) && existsSync(b) && Buffer.compare(readFileSync(a), readFileSync(b)) === 0;
  });
  step('the browser\'s levels are the tool\'s, byte for byte', same, 'artist/bucket-hat (tools/human/wardrobe/library.mjs) against the package');
  await page.getByRole('button', { name: 'Wear it' }).click();
  await waitWorn([ID]);
  step('wear: the hat on the character', true, (await worn()).join(', '));
  await page.waitForTimeout(1500);
  await shot('3-worn-front', ['face', 0, 1.6, 0.1]);
  await shot('3-worn-side', ['face', Math.PI / 2, 1.6, 0.1]);
  await shot('3-worn-back', ['face', Math.PI, 1.6, 0.1]);

  // ---- the presets: an adult's casual and smart, a child's casual over the base layer
  const preset = async (hint) => {
    at = `the preset ${hint}`;
    await dockTab('Presets');
    await page.getByRole('tab', { name: 'Clothing', exact: true }).click();
    const b = page.locator(`button.chm-wd-preset[title^="${hint}"]`).first();
    // (a preset waits while the last outfit is being fitted)
    await page.waitForFunction((h) => { const e = [...document.querySelectorAll('button.chm-wd-preset')].find((x) => x.title.startsWith(h)); return e && !e.disabled; }, hint, { timeout: 60000 });
    const title = await b.getAttribute('title');
    await b.scrollIntoViewIfNeeded();
    await b.click();
    return title;
  };
  let t = await preset('A T-shirt, jeans or trousers');
  // (the casual preset's picks since the imported clothes left the library, 28 Nov: the recipes' crew tee and jeans, a placed shoe)
  await waitWorn(['bespoke/adult/men-tee-crew', 'bespoke/adult/men-jeans', 'shoes/cebo']).catch(() => {});
  step('the casual preset dresses the adult', (await worn()).length === 3, `${t}: ${(await worn()).join(', ')}`);
  await page.waitForTimeout(1500);
  for (const [n, y] of [['front', 0], ['side', Math.PI / 2], ['back', Math.PI]]) await shot(`4-casual-${n}`, ['body', y]);

  // ---- a worn garment's sections (Kobina, 21 Nov): the colours' count, a print, an opening's handles in the picture
  // (the dock's tab toggles its group: clicked until the Wardrobe's own tabs show)
  at = 'the Wardrobe tab';
  await dockTab('Wardrobe');
  await page.getByRole('tab', { name: 'Outfit', exact: true }).click();
  at = 'the colours';
  const tee = 'bespoke/adult/men-tee-crew';
  const item = () => page.evaluate((id) => window.__human.useHuman.getState().dna.wardrobe?.find((w) => w.id === id) ?? null, tee);
  const sectionOf = (title) => page.locator('.section', { has: page.locator('button.section-title', { hasText: title }) }).first();
  await page.getByRole('radiogroup', { name: 'Tee, crew neck (adult): how many colours' }).getByRole('radio', { name: '3', exact: true }).click();
  await page.getByLabel('Tee, crew neck (adult): Trims').fill('#c0392b');
  await page.getByLabel('Tee, crew neck (adult): Sleeves').fill('#1f4e8c');
  await page.waitForTimeout(800);
  let it = await item();
  step('colours: three on the tee, each its own', it?.colours?.count === 3 && !!it.colours.trim && !!it.colours.limbs, JSON.stringify(it?.colours ?? null));
  at = 'the print';
  {
    const sec = sectionOf('Print');
    await sec.locator('button.section-title').click();
    await sec.getByRole('radio', { name: 'Star', exact: true }).click();
  }
  await page.waitForTimeout(800);
  it = await item();
  step('a print on the tee\'s front', it?.art?.image === 'print:star' && it.art.side === 'front', JSON.stringify(it?.art ?? null));
  await shot('4-casual-zones-print', ['body', 0]);
  at = 'the hem\'s handles';
  {
    const sec = sectionOf('Hem (bottom edge)');
    await sec.locator('button.section-title').click();
    await sec.getByRole('button', { name: /Edit in the picture/ }).click();
  }
  await page.waitForTimeout(800);
  const handle = await page.evaluate(() => {
    const st = window.__human.editor.stage, z = st.panelTool, r = st.canvas.getBoundingClientRect();
    const h = z?.handles?.find((x) => x.kind === 'width'), c = z?.handles?.find((x) => x.kind === 'move');
    if (!h || !c) return null;
    const a = st.toScreen(h.at), b = st.toScreen(c.at);
    return { tool: z.constructor.name, x: a.x + r.left, y: a.y + r.top, cx: b.x + r.left, cy: b.y + r.top };
  });
  if (handle) {
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x + (handle.x - handle.cx) * 0.25, handle.y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
  }
  it = await item();
  step('the hem\'s width dragged in the picture', !!handle && (it?.rings?.hem?.[7] ?? 1) > 1.1, `${handle?.tool ?? 'no handles'}: width ${((it?.rings?.hem?.[7] ?? 1) * 100).toFixed(0)} %`);
  await shot('4-casual-hem-gizmo', ['body', 0]);

  t = await preset('A long-sleeved shirt tucked in');
  // (the smart preset's shirt is the library's best long-sleeved shirt for the age: the MakeHuman shirt and tie now)
  await page.waitForFunction(() => { const H = window.__human, w = H.useHuman.getState().dna.wardrobe ?? []; return w.some((x) => x.tucked === true) && H.editor.stage.garments.children.length === w.length; }, null, { timeout: 60000 }).catch(() => {});
  const tucked = await page.evaluate(() => window.__human.useHuman.getState().dna.wardrobe?.some((w) => w.slot === 'inner' && w.tucked === true) === true);
  step('the smart preset: the shirt tucked (Q7)', tucked, `${t}`);
  await page.waitForTimeout(1500);
  await shot('5-smart-front', ['body', 0]);
  // the overlays (the Wardrobe's Fit view): strain, then the garments as made
  at = 'the overlays';
  await dockTab('Wardrobe');
  await page.getByRole('tab', { name: 'Fit', exact: true }).click();
  // (the colours' radios are in the window's toolbar and the Fit view alike: the Fit view's)
  const fit = page.getByRole('tabpanel').filter({ has: page.getByText('Inside the skin') }).first();
  const radio = async (name) => { const r = (await fit.count()) ? fit.getByRole('radio', { name, exact: true }) : page.getByRole('radio', { name, exact: true }).first(); await r.first().click(); };
  await radio('Strain');
  const strainOn = await page.evaluate(() => window.__human.editor.stage.garments.children.some((g) => (Array.isArray(g.material) ? g.material : [g.material]).some((m) => m.vertexColors)));
  step('the strain overlay drawn on the garments', strainOn, strainOn ? 'the garments drawn by their strain' : 'no garment drawn by its strain');
  await shot('5-smart-strain', ['body', 0]);
  await radio('Materials');
  // a child (6 y): its own garments, over the base layer
  at = 'the child';
  await page.evaluate(async () => { const H = window.__human, d = H.useHuman.getState().dna; await H.editor.commit('Age 6', { ...d, body: { ...d.body, age: 6 }, wardrobe: [] }); });
  await page.waitForTimeout(3000);
  t = await preset('A T-shirt, jeans or trousers');
  // (the recipes' child tee and jeans since the fixtures' clothes left the editor's lists, 28 Nov; the fixture's shoes)
  await waitWorn(['bespoke/child/unisex-tee-crew', 'bespoke/child/unisex-jeans', 'fixture/child/shoes']).catch(() => {});
  const child = await worn();
  step('a child is dressed from the child\'s garments', child.length === 3 && child.every((g) => g.includes('/child/')), child.join(', '));
  await page.waitForTimeout(1500);
  await shot('6-child-front', ['body', 0]);
  await shot('6-child-back', ['body', Math.PI * 0.8]);

  // ---- the pose: the Pose tab's T pose, the garments following
  at = 'the pose';
  // (the tee's positions: its sleeves go up with the arms)
  const teePos = () => page.evaluate(() => { const g = window.__human.editor.stage.garments.children.find((c) => /tee/.test(c.name)) ?? window.__human.editor.stage.garments.children[0]; return Array.from(g.geometry.attributes.position.array); });
  const before = await teePos();
  {
    // (the dock's Pose tab, clicked only when its group doesn't show it: a rail tab toggles its group)
    const tab = page.locator('button.dock-rail-tab[aria-label="Pose"]').first();
    if ((await tab.count()) && (await tab.getAttribute('aria-pressed')) !== 'true') await tab.click();
    await page.getByRole('button', { name: 'T pose', exact: true }).first().waitFor({ timeout: 10000 });
  }
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'T pose', exact: true }).first().click();
  await page.waitForTimeout(2500);
  const after = await teePos();
  let moved = 0;
  for (let i = 0; i + 2 < Math.min(before.length, after.length); i += 3) moved = Math.max(moved, Math.hypot(after[i] - before[i], after[i + 1] - before[i + 1], after[i + 2] - before[i + 2]));
  step('the T pose: the garments follow the body', moved > 0.01, `the tee's vertices moved up to ${(moved * 1000).toFixed(0)} mm`);
  await shot('7-child-t-pose', ['body', 0.4]);

  const errs = results.errors.filter((e) => !/favicon/.test(e));
  step('no page errors, no failed requests', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) {
  step('the flow ran to its end', false, `at ${at}: ${String(e.message ?? e).split('\n')[0]}`);
  await page?.screenshot({ path: `${SHOTS}/failed.png` }).catch(() => {});
} finally {
  await browser.close();
  await server?.close();
  if (!keep) {
    rmSync(`${GARMENTS}/${ID}`, { recursive: true, force: true });
    writeFileSync(`${GARMENTS}/index.json`, saved.index);
    writeFileSync(here('ATTRIBUTION.md'), saved.attribution);
  }
}
writeFileSync(`${OUT}/flows.json`, `${JSON.stringify(results, null, 1)}\n`);
const failed = results.steps.filter((s) => !s.ok);
console.log(`${results.steps.length - failed.length} of ${results.steps.length} steps pass; ${OUT}/flows.json, ${SHOTS}/`);
process.exit(failed.length ? 1 : 0);
