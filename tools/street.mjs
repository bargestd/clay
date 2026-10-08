// Street-level screenshots (M4+): named poses on real roads, at standing eye level and from a few drone heights.
//   node tools/street.mjs M4                    (production build + vite preview, High preset)
//   node tools/street.mjs M4 --dev              (against the running dev server on :5173, no build)
//   node tools/street.mjs M4 --only=ring,oxford --q=low --qset=roadTex:uastc --tag=uastc
// Poses: x, y = a point on the road's centre line (local metres, pipeline frame), heading along the road (deg from
// north), side = metres to the left of the centre line, agl = camera height above ground, pitch in degrees.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, build, launchGpuBrowser, startPreview } from './lib.mjs';

export const POSES = [
  { id: 'ring', name: 'Ring Road Central', x: 1089.5, y: -4326.9, heading: 77, side: 0, agl: 1.7, pitch: -3 },
  { id: 'independence', name: 'Independence Avenue', x: 2861.5, y: -4987.0, heading: 208, side: -2, agl: 1.7, pitch: -3 },
  { id: 'oxford', name: 'Oxford Street, Osu', x: 4212.4, y: -5435.1, heading: 190, side: 3.2, agl: 1.7, pitch: -4 },
  { id: 'liberation', name: 'Liberation Road', x: 4405.0, y: -1712.4, heading: 192, side: 1.5, agl: 1.7, pitch: -2 },
  { id: 'knave', name: 'Kwame Nkrumah Avenue', x: 697.7, y: -5253.1, heading: 163, side: 2, agl: 1.7, pitch: -4 },
  { id: 'nima', name: 'Nii Abossey Lane, Nima', x: 3020.0, y: -1573.5, heading: 121, side: 1.8, agl: 1.7, pitch: -6 },
  { id: 'osu', name: 'Lokko Street, Osu', x: 4519.6, y: -6148.7, heading: 64, side: 1.6, agl: 1.7, pitch: -6 },
  { id: 'madina', name: 'Aye Street, Madina (laterite)', x: 5211.6, y: 8163.9, heading: 90, side: 0.5, agl: 1.7, pitch: -5 },
  { id: 'legon', name: 'Otele Avenue, East Legon', x: 7315.6, y: 2984.2, heading: 0, side: 1.5, agl: 1.7, pitch: -4 },
  { id: 'arrows', name: 'Signalised approach with lane arrows', x: 4210.8, y: -2307.3, heading: 124, side: 0, agl: 1.7, pitch: -7, back: 12 },
  { id: 'guardrail', name: 'Guardrail outside the built-up area', x: 4837.1, y: 1011.2, heading: 174, side: 3, agl: 1.7, pitch: -4, back: 15 },
  { id: 'gates', name: 'Open drain with slab crossings at gates', x: -102.3, y: -6820.1, heading: 324, side: -1.6, agl: 1.7, pitch: -14, back: 8 },
  { id: 'gates-drone', name: 'Drains and gate slabs from 8 m', x: -102.3, y: -6820.1, heading: 324, side: -1.6, agl: 8, pitch: -50, back: 6 },
  { id: 'ug-overpass', name: 'University of Ghana main entrance overpass, 70 m', x: 4430, y: 4495, heading: 20, side: 0, agl: 70, pitch: -38, back: 110 },
  { id: 'ug-overpass-street', name: 'UG main entrance overpass from the trunk road', x: 4444, y: 4497, heading: 2, side: 0, agl: 1.7, pitch: 3, back: 95 },
  { id: 'circle-drone', name: 'Kwame Nkrumah Circle, 40 m', x: 443, y: -4424, heading: 20, side: 0, agl: 40, pitch: -32, back: 90 },
  { id: 'osu-drone', name: 'Osu, 25 m', x: 4519.6, y: -6148.7, heading: 64, side: 0, agl: 25, pitch: -38, back: 40 },
  { id: 'cbd-air', name: 'CBD, 300 m', x: 697.7, y: -5253.1, heading: 340, side: 0, agl: 300, pitch: -30, back: 600 },
  { id: 'north-ridge', name: 'Looking north to Legon and the Akuapem hills, 250 m', x: 2500, y: -2000, heading: 10, side: 0, agl: 250, pitch: -6, back: 0 },
  { id: 'west-ridge', name: 'Weija and the western ridge, 300 m', x: -9000, y: -6500, heading: 300, side: 0, agl: 300, pitch: -10, back: 0 },
  { id: 'legon-hill', name: 'Legon hill from the airport, 120 m', x: 5500, y: -500, heading: 330, side: 0, agl: 120, pitch: -5, back: 0 },
];

const args = process.argv.slice(2);
const milestone = args.find((a) => !a.startsWith('--')) ?? 'M4';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const dev = args.includes('--dev');
const preset = args.find((a) => a.startsWith('--q='))?.slice(4) ?? 'high';
const qset = args.find((a) => a.startsWith('--qset='))?.slice(7);
const tag = args.find((a) => a.startsWith('--tag='))?.slice(6);
const night = args.includes('--night');
const W = 1600, H = 900;

if (!dev && !args.includes('--no-build')) build();
const server = dev ? { url: 'http://localhost:5173/', stop() {} } : await startPreview();
const browser = await launchGpuBrowser();
const outDir = join(ROOT, 'docs/screens', `${milestone}-street${tag ? '-' + tag : ''}${night ? '-night' : ''}`);
await mkdir(outDir, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${server.url}?harness=1&q=${preset}${qset ? '&qset=' + qset : ''}${night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  console.log(`GPU: ${await page.evaluate(() => window.__accra.gpu)}  road textures: ${await page.evaluate(() => window.__accra.roadTextures)}`);
  for (const p of POSES.filter((q) => !only || only.includes(q.id))) {
    const n = POSES.indexOf(p) + 1;                    // stable file names whatever --only picks
    const h = (p.heading * Math.PI) / 180;
    const nx = -Math.cos(h), ny = Math.sin(h);          // left of the heading
    const back = p.back ?? 0;
    const x = p.x + nx * p.side - Math.sin(h) * back, y = p.y + ny * p.side - Math.cos(h) * back;
    const t0 = Date.now();
    await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
    const ok = await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(400);
    const file = join(outDir, `${String(n).padStart(2, '0')}-${p.id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    const s = await page.evaluate(() => window.__accra.stats());
    console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${((Date.now() - t0) / 1000).toFixed(1)}s  ${s.calls} draws, ` +
      `${(s.tris / 1e6).toFixed(2)} M tris, roads ${s.layers.roads.ready}, detail ${s.layers.detail.ready}, props ${s.props}`);
  }
} finally {
  await browser.close();
  server.stop();
}
