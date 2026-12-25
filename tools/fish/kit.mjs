// The fish kit's own page, opened without a window (CC0 1.0: models/fish-kit/LICENSE.txt), for what it does to a fish as it is
// loaded: our packs are made from its prepared meshes, its pictures and the values its own actor sets, not from the files alone.
//
//   node tools/fish/kit.mjs prep <id,id>            models/fish-kit/prep/<id>.{json,bin}, <id>_map.rgba, <id>_{head,cover}.rgba   (ours: ownwhite ...)
//   node tools/fish/kit.mjs shot <out.png> <id,id> [--cols=4 --w=1600 --h=900 --yaw=0 --pitch=6 --motion=swim --t=3]
//
// Used by tools/fish/pack.mjs too (openKit).
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGpuBrowser } from '../lib.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), KIT = join(ROOT, 'models/fish-kit'), HERE = join(ROOT, 'tools/fish');
/** our own fish, made the kit's way (own/make.py): the kit's file is given a row for each, `own<id>`, as it is served */
const OWN = join(ROOT, 'models/fish-own/making/public/fish/v2'), { about: _, ...ROWS } = JSON.parse(readFileSync(join(HERE, 'own/species.json'), 'utf8'));
const OURS = Object.entries(ROWS).map(([id, { name, actor: { cm, ...a } }]) => ({ name, id: `own${id}`, en: name, lengthCm: cm, hoverPitch: 0, ...a }));
const HAND_OUT = `\nfor (const s of ${JSON.stringify(OURS)}) { FILES[s.id] = s.id; ALL_SPECIES.push(s); }\nrefreshFish();\nexport const KIT = { assets, SWIM_HEAD, SWIM_BODY, GAME_STYLE, MOUTH_BREATH, GILL_OPEN, PECT_MAP };\n`;
/** the kit keeps every piece but the body and the eyes off the body's place on the picture; the hammerhead's hammer (part 10) has its skin from there */
const FINS_ONLY = 'if (p !== 0 && p !== 6 && p !== 7 && uv.getY(i) < minV)';
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };

/** the one test page there is over all the sessions (docs/research/water-play/PLAN.md) is handed out by tools/look/turn.sh: these run inside a turn of
 *  it, or open nothing */
export async function takeLock() {
  if (process.env.ACCRA_TURN === '1') return;
  console.error('no page opened: run it in a turn, tools/look/turn.sh run fish <command...>');
  process.exit(75);
}
export function giveLock() { /* turn.sh gives it back, however this ends */ }
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

export async function openKit() {
  await takeLock();
  const server = createServer((req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const [base, rest] = p.startsWith('/kit/') ? [KIT, p.slice(5)] : p.startsWith('/three/') ? [join(ROOT, 'node_modules/three'), p.slice(7)] : [HERE, p === '/' ? 'kit.html' : p.slice(1)];
      const own = /^\/kit\/fish\/own([a-z]+)\.glb$/.exec(p)?.[1], f = own ? join(OWN, `${own}.glb`) : normalize(join(base, rest));
      if (!own && !f.startsWith(base)) throw new Error('outside');
      let b = readFileSync(f);
      if (p === '/kit/fish-kit.js') b = Buffer.concat([Buffer.from(b.toString().replace(FINS_ONLY, FINS_ONLY.replace('p !== 7', 'p !== 7 && p !== 10'))), Buffer.from(HAND_OUT)]);
      res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' });
      res.end(b);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const browser = await launchGpuBrowser(), page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => console.error('kit page:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('kit page:', m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
  return { page, close: async () => { await browser.close(); server.close(); giveLock(); } };
}

/** a kind's prepared mesh written down: the json says where each of a vertex's numbers is in the bin */
export async function prepare(page, id) {
  const dir = join(KIT, 'prep');
  mkdirSync(dir, { recursive: true });
  const r = await page.evaluate((k) => window.prep(k), id), h = await page.evaluate((k) => window.head(k), id);
  const parts = [], at = {};
  let o = 0;
  const put = (k, b, size) => { at[k] = { at: o, size, bytes: b.length }; parts.push(b); o += b.length; };
  for (const [k, v] of Object.entries(r.attrs)) put(k, Buffer.from(v.data, 'base64'), v.size);
  put('index', Buffer.from(r.index, 'base64'), 1);
  writeFileSync(join(dir, `${id}.bin`), Buffer.concat(parts));
  const pic = (tag, p) => { writeFileSync(join(dir, `${id}_${tag}.rgba`), Buffer.from(p.data, 'base64')); return [p.w, p.h]; };
  const { attrs, index, map, ...about } = r;
  const j = { ...about, at, pictures: { map: pic('map', map), ...(h ? { head: pic('head', h.head), cover: pic('cover', h.cover) } : {}) } };
  writeFileSync(join(dir, `${id}.json`), JSON.stringify(j));
  return j;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), [what, a, b] = args.filter((x) => !x.startsWith('--'));
  const k = await openKit();
  try {
    if (what === 'prep') for (const id of a.split(',')) { const j = await prepare(k.page, id); console.log(id, `${j.at.index.bytes / 12} triangles, ${j.at.position.bytes / 12} vertices, ${Object.keys(j.at).join(' ')}, picture ${j.pictures.map}`); }
    else if (what === 'shot') {
      const items = b.split(',').map((s) => { const [id, length] = s.split(':'); return { id, length: +length || undefined, yaw: +(opt.yaw ?? 0), pitch: +(opt.pitch ?? 6), motion: opt.motion, t: +(opt.t ?? 3) }; });
      writeFileSync(a, Buffer.from(await k.page.evaluate(([i, w, h, o]) => window.shot(i, w, h, o), [items, +(opt.w ?? 1600), +(opt.h ?? 900), { cols: +(opt.cols ?? 4) }]), 'base64'));
      console.log(a);
    }
  } finally { await k.close(); }
}
