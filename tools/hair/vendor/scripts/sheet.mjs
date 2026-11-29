// Renders the README's contact sheets and the editor screenshot from a running viewer.
//   node scripts/sheet.mjs [url] [name,...]   (default http://localhost:5173/, every image; names: editor, styles-afro, styles-braids, styles, styles-facial)
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const wanted = (path) => !only || only.includes(path.replace(/^docs\/|\.png$/g, ''));
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
// A software renderer can take a while over one frame.
page.setDefaultTimeout(180000);
await page.goto(`${url}?fresh&look=reference`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120000 });
const settle = () => page.waitForFunction(() => document.getElementById('busy').hidden).then(() => page.waitForTimeout(500));

// Styles by section, as a tab of the library lists them.
const sections = (tab) => page.evaluate((t) => {
  const out = [];
  for (const h of document.querySelectorAll(`.lib-pane[data-lib=${t}] h3`)) {
    const items = [...h.nextElementSibling.querySelectorAll('.card')].map((b) => ({ id: b.dataset.id, name: b.querySelector('.name').textContent }));
    out.push({ title: h.textContent, items });
  }
  return out;
}, tab);
const groups = await sections('hair');
const beards = await sections('beard'), moustaches = await sections('moustache');

// The editor: a lined-up, bearded Curly Top Fade with the Hair tab open and a tool picked.
await page.evaluate(() => window.__hair.selectStyle('curly-top-fade'));
// Selects in closed panels are set directly (they are not visible to click).
const pick = (id, v) => page.evaluate(([i, value]) => {
  const el = document.getElementById(i);
  el.value = value;
  el.dispatchEvent(new Event('change'));
}, [id, v]);
await pick('hlPreset', 'lineup');
await pick('beardPreset', 'boxed');
await page.click('.panel.right .tabs button[data-tab=hair]');
await page.click('#tools button[data-tool=comb]');
await settle();
// The frame rate shown here is this script's software renderer, not a GPU's: leave it out.
await page.addStyleTag({ content: '.stats { visibility: hidden; }' });
if (wanted('docs/editor.png')) await page.screenshot({ path: 'docs/editor.png' });
await pick('hlPreset', 'natural');
await pick('beardPreset', 'none');
await page.click('#tools button[data-tool=orbit]');
await settle();

// Contact sheets: every style from the three-quarter view, long styles from further back.
await page.addStyleTag({ content: '.panel, .topbar, .stats, .toolbox, .editsbox, .busy { display: none !important; }' });
const shot = async (id) => {
  await page.evaluate((s) => window.__hair.selectStyle(s), id);
  const long = await page.evaluate(() => {
    const H = window.__hair, lines = H.lines();
    let low = 0;
    for (let i = 1; i < lines.points.length; i += 3) low = Math.min(low, lines.points[i]);
    const d = low < -0.16 ? 1.0 : 0.78, ty = low < -0.16 ? -0.07 : 0.0, a = (38 * Math.PI) / 180, e = (8 * Math.PI) / 180;
    H.controls.target.set(0, ty, 0);
    H.camera.position.set(Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
    H.controls.update();
    return low < -0.16;
  });
  await page.waitForTimeout(350);
  const buf = await page.screenshot({ clip: { x: 340, y: long ? 60 : 40, width: 600, height: 680 } });
  return `data:image/png;base64,${buf.toString('base64')}`;
};
const section = (...titles) => groups.filter((g) => titles.includes(g.title));
const sheets = [
  ['docs/styles-afro.png', section('Afro & coils', 'Ponytails, puffs, buns & knots')],
  ['docs/styles-braids.png', section('Braids, twists & locs')],
  ['docs/styles.png', section('Fades & short cuts', 'Medium', 'Long', 'More')],
];
const out = await browser.newPage({ viewport: { width: 1320, height: 400 }, deviceScaleFactor: 1 });
const figure = (src, name, w = 220, h = 249) => `<figure style="margin:0;position:relative"><img src="${src}" width="${w}" height="${h}" style="display:block;object-fit:cover"><figcaption style="position:absolute;left:0;right:0;bottom:6px;text-align:center"><span style="background:rgba(217,119,87,.82);padding:1px 7px;border-radius:9px">${name}</span></figcaption></figure>`;
const write = async (path, html) => {
  await out.setContent(`<body style="margin:0;background:#d97757;font:600 13px system-ui;color:#2b130b">${html}</body>`);
  writeFileSync(path, await out.screenshot({ fullPage: true }));
  console.log(path);
};
for (const [path, gs] of sheets) {
  if (!wanted(path)) continue;
  let html = '';
  for (const g of gs) {
    if (gs.length > 1) html += `<h2 style="margin:0;padding:14px 16px 4px;font-size:15px">${g.title}</h2>`;
    html += '<div style="display:grid;grid-template-columns:repeat(6,220px);gap:0;padding:0">';
    for (const s of g.items) html += figure(await shot(s.id), s.name);
    html += '</div>';
  }
  await write(path, html);
}

// Beard and moustache styles: each on a plain cropped head, the beards from a little further back.
if (wanted('docs/styles-facial.png')) {
  await page.evaluate(() => window.__hair.selectStyle('afro-taper'));
  await settle();
  const card = (tab, id) => page.evaluate(([t, i]) => document.querySelector(`.lib-pane[data-lib="${t}"] .card[data-id="${i}"]`).click(), [tab, id]);
  const look = (az, el, d, ty) => page.evaluate(([az, el, d, ty]) => {
    const H = window.__hair, a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    H.controls.target.set(0, ty, 0);
    H.camera.position.set(Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
    H.controls.update();
  }, [az, el, d, ty]);
  const face = async (tab, id) => {
    // A beard that is worn with a moustache brings it along: start each beard without one.
    if (tab === 'beard') await card('moustache', 'none');
    // So does a hybrid moustache its beard.
    if (tab === 'moustache') await card('beard', 'none');
    await card(tab, id);
    await page.waitForTimeout(700);
    const buf = await page.screenshot({ clip: { x: 390, y: 150, width: 500, height: 500 } });
    return `data:image/png;base64,${buf.toString('base64')}`;
  };
  let html = '';
  for (const [tab, title, gs, view] of [['beard', 'Beards', beards, [24, 0, 0.6, -0.07]], ['moustache', 'Moustaches', moustaches, [14, 0, 0.42, -0.052]]]) {
    await look(...view);
    if (tab === 'moustache') await card('beard', 'none');
    for (const g of gs) {
      html += `<h2 style="margin:0;padding:14px 16px 4px;font-size:15px">${title}: ${g.title}</h2><div style="display:grid;grid-template-columns:repeat(8,165px);gap:0;padding:0">`;
      for (const s of g.items) html += figure(await face(tab, s.id), s.name, 165, 165);
      html += '</div>';
    }
  }
  await card('moustache', 'none');
  await card('beard', 'none');
  await write('docs/styles-facial.png', html);
}
await browser.close();
