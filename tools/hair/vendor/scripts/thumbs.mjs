// Renders the library's thumbnails from a running viewer: one PNG per preset, into
// public/thumbs/<tab>/<id>.png (hair, beard, moustache, sideburns, brows).
// The PNGs have no background: every preset is shot on black and on white, and the
// difference between the two is its transparency. The library shows them on whatever
// backdrop the viewer has, so a change of backdrop needs no new thumbnails.
//   node scripts/thumbs.mjs [url] [tab,...] [id,...]   (default http://localhost:5173/, every tab, every preset)
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const ids = process.argv[4] ? process.argv[4].split(',') : null;
const SIZE = 224;
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
// A software renderer can take a while over one frame.
page.setDefaultTimeout(180000);
await page.goto(`${url}?fresh&look=reference`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120000 });
await page.addStyleTag({ content: '.panel, .topbar, .stats, .toolbox, .editsbox, .busy { display: none !important; }' });
const settle = () => page.waitForFunction(() => document.getElementById('busy').hidden).then(() => page.waitForTimeout(450));
const shrink = await browser.newPage();

// What each tab's thumbnail looks at: camera azimuth and elevation (degrees), distance and target height (m).
const VIEWS = {
  beard: [28, 0, 0.5, -0.065],
  moustache: [16, 0, 0.36, -0.05],
  sideburns: [72, 2, 0.42, -0.03],
  brows: [14, 2, 0.3, 0.012],
};
const camera = (az, el, d, ty) => page.evaluate(([az, el, d, ty]) => {
  const H = window.__hair, a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  H.controls.target.set(0, ty, 0);
  H.camera.position.set(Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
  H.controls.update();
}, [az, el, d, ty]);

const tabs = await page.evaluate(() => [...document.querySelectorAll('.lib-pane')].map((p) => ({ id: p.dataset.lib, items: [...p.querySelectorAll('.card')].map((c) => c.dataset.id) })));
for (const tab of tabs) {
  if (only && !only.includes(tab.id)) continue;
  mkdirSync(`public/thumbs/${tab.id}`, { recursive: true });
  // Facial presets are shown on a plain cropped head, each from a clean start.
  if (tab.id !== 'hair') {
    await page.evaluate(() => window.__hair.selectStyle('afro-taper'));
    await settle();
  }
  const first = tab.items[0];
  for (const id of tab.items) {
    if (ids && !ids.includes(id)) continue;
    // A beard that is worn with a moustache brings it along: start each beard without one.
    if (tab.id === 'beard') await page.evaluate(() => document.querySelector('.lib-pane[data-lib="moustache"] .card[data-id="none"]').click());
    // So does a hybrid moustache its beard: start each moustache clean shaven.
    if (tab.id === 'moustache') await page.evaluate(() => document.querySelector('.lib-pane[data-lib="beard"] .card[data-id="none"]').click());
    await page.evaluate(([t, i]) => document.querySelector(`.lib-pane[data-lib="${t}"] .card[data-id="${i}"]`).click(), [tab.id, id]);
    await settle();
    if (tab.id === 'hair') {
      // Frame by how far the hair hangs.
      const low = await page.evaluate(() => {
        const lines = window.__hair.lines();
        let low = 0;
        for (let i = 1; i < lines.points.length; i += 3) low = Math.min(low, lines.points[i]);
        return low;
      });
      if (low < -0.16) await camera(36, 6, 1.22, -0.075);
      else await camera(36, 8, 0.92, 0.0);
    } else await camera(...VIEWS[tab.id]);
    await page.waitForTimeout(350);
    const clip = { x: 90, y: 60, width: 720, height: 720 };
    const on = async (hex) => {
      await page.evaluate((h) => window.__hair.setBackground(h), hex);
      await page.waitForTimeout(120);
      return `data:image/png;base64,${(await page.screenshot({ clip })).toString('base64')}`;
    };
    const black = await on(0x000000), white = await on(0xffffff);
    const small = await shrink.evaluate(async ([onBlack, onWhite, size]) => {
      const load = async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, c.width, c.height);
      };
      const b = await load(onBlack), w = await load(onWhite);
      // A pixel that is the same on both backdrops is solid; one that takes the backdrop's colour is empty.
      const out = new ImageData(b.width, b.height);
      for (let i = 0; i < b.data.length; i += 4) {
        const diff = (w.data[i] - b.data[i] + w.data[i + 1] - b.data[i + 1] + w.data[i + 2] - b.data[i + 2]) / 765;
        let a = 1 - diff;
        a = a > 0.985 ? 1 : a < 0.015 ? 0 : a;
        for (let k = 0; k < 3; k++) out.data[i + k] = a > 0 ? Math.min(255, b.data[i + k] / a) : 0;
        out.data[i + 3] = Math.round(a * 255);
      }
      const full = document.createElement('canvas');
      full.width = b.width;
      full.height = b.height;
      full.getContext('2d').putImageData(out, 0, 0);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(full, 0, 0, size, size);
      return c.toDataURL('image/png').split(',')[1];
    }, [black, white, SIZE]);
    writeFileSync(`public/thumbs/${tab.id}/${id}.png`, Buffer.from(small, 'base64'));
  }
  // Leave the feature as it started (the first preset of each tab is its default or "none").
  if (tab.id !== 'hair') await page.evaluate(([t, i]) => document.querySelector(`.lib-pane[data-lib="${t}"] .card[data-id="${i}"]`).click(), [tab.id, tab.id === 'sideburns' ? 'classic' : tab.id === 'brows' ? 'natural' : first]);
  if (tab.id === 'beard') await page.evaluate(() => document.querySelector('.lib-pane[data-lib="moustache"] .card[data-id="none"]').click());
  if (tab.id === 'moustache') await page.evaluate(() => document.querySelector('.lib-pane[data-lib="beard"] .card[data-id="none"]').click());
  console.log(`${tab.id}: ${tab.items.length}`);
}
await browser.close();
