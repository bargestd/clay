// The sandbox's server side (a Vite plugin, for `npm run dev` and for the bench's preview server): what Clay's dev
// server does for the game, with every write sent to this repo and Clay's files served read-only.
//
//   GET  Clay's public folder (the packs, textures, edits) read in place, never copied (PROMPT.md §2.1 "Data"),
//        except:
//        /edits/world.json        Clay's live world.json with this repo's overlay laid over it: the keys Adam
//                                 owns (settings.humans), from data/edits/world.overlay.json. Every other key is
//                                 always Clay's live value, so Kobina's edits in Clay reach the sandbox
//                                 (folder-layout.md "Edits overlay", Phase 4)
//        /data/v1/npc/human/*     this repo's public/data/v1/npc/human/ (Adam's packs)
//   POST /__world                 checked as Clay's own endpoint checks it (tools/vite.world.ts); only the overlay's
//                                 keys are kept, in data/edits/world.overlay.json; the rest of the world is Clay's and
//                                 is not saved here (logged)
//   POST /__edits                 city edits are Clay's: answered, not saved (logged)
//   POST /__garment               the editor's importer's package (src/editor/human/wardrobe/importer.ts): a garment
//                                 under imported/ written into this repo's public/data/v1/npc/garments/<id>/, listed
//                                 in its index.json and credited in ATTRIBUTION.md (tools/human/wardrobe/library_files.mjs);
//                                 the names and the sizes checked, nothing else written
//   POST /__bespoke               the Make section's Save (ADR-0039; src/editor/human/wardrobe/MakePanel.tsx): a recipe
//                                 saved-<name> written to tools/human/bespoke/recipes/saved/ and packed by
//                                 tools/human/bespoke/pack.mjs on its bands, its first band first (the line's reference,
//                                 the QA, the index), as every recipe is: answered at once (202), the packing going on;
//                                 kept with the bands that passed, removed if none did. One pack at a time
//   GET  /__bespoke?job=<id>      that save's packing: each band's line as it lands, and whether it is done
//   GET  /__bespoke               the saved recipes, for the Make section's list
//   GET  /__partedit?what=…      the part editor (src/editor/human/partedit): `garments` the recipes with a copy; `copy&file=`
//                                a copy and its hand edits; `body&sex=` the reference body, at rest and in the QA's poses
//                                (tools/human/bespoke/partedit/bodies.mjs); `refs` and `ref&name=` the Blender model's
//                                reference renders; `job` the packing of the last save
//   POST /__partedit?what=save   a copy's hand edits (tools/human/bespoke/copies/hand/<file>.json); `what=pack` its recipes
//                                packed, one after another, under the shared GPU lock (.cache/gpu.lock)
//   POST /__shoefit               a placed shoe's fits from the Shoe fit section (src/editor/human/wardrobe/shoes.ts): every
//                                 stop's checked, written to tools/human/wardrobe/shoes/fits/<model>.json and the pack's
//                                 public/data/v1/npc/shoes/<model>/fits.json
//   POST /__levels                the Levels panel's budgets (src/editor/human/LevelsPanel.tsx): checked, written to
//                                 tools/human/levels.json, and the pack's levels made from them (tools/human/levels.mjs)
//   GET  /data/v1/npc/garments/*  this repo's public/data/v1/npc/garments/ (the Wardrobe's library)
//   GET  /data/v1/npc/fabrics/*   this repo's public/data/v1/npc/fabrics/ (Bespoke's fabrics, tools/human/bespoke/fabric.mjs)
//   GET  /data/v1/npc/shoes/*     this repo's public/data/v1/npc/shoes/ (the placed shoes, tools/human/wardrobe/shoes/import.mjs)
//   GET  /data/v1/npc/jewellery/* this repo's public/data/v1/npc/jewellery/ (the jewellery, tools/human/wardrobe/jewellery/import.mjs)
//   GET  /data/v1/npc/uniforms/*  this repo's public/data/v1/npc/uniforms/ (the Uniforms tab's list and prints, tools/human/wardrobe/uniforms/import.mjs)
//   any other /__* that writes (/__bake, /__carpack, /__cars, /__model, /__asset, /__blender, /__graphs, /__hair):
//        refused with 403. Each would write into Clay's tree; none is needed by the sandbox. An Adam editor
//        feature that needs one gets its own endpoint here, writing here.
//
// The index page is Clay's index.html (its head and body markup, read when served), with the sandbox's entry script
// in place of Clay's /src/main.ts.
import { createReadStream } from 'node:fs';
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { clay, here } from './clay.mjs';
import { GARMENTS, attribute, index } from './human/wardrobe/library_files.mjs';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ktx2': 'image/ktx2', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain',
};
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
export const SANDBOX_HEADERS = { 'Cache-Control': 'no-store', ...ISOLATE };

const DATA = here('data/edits');
const OVERLAY = join(DATA, 'world.overlay.json');
/** the settings keys Adam owns: saved here, laid over Clay's world */
export const OWNED = ['humans'];
/** a saved DNA's largest JSON text (PROMPT.md §3 asks ≤ 4 KB for a typical one; the schema caps a record) */
const DNA_MAX = 64 << 10;
const HUMAN = '/data/v1/npc/human/';
const GARMENT_URL = '/data/v1/npc/garments/';
const FABRIC_URL = '/data/v1/npc/fabrics/';
const SHOES_URL = '/data/v1/npc/shoes/';
const JEWELLERY_URL = '/data/v1/npc/jewellery/';
const UNIFORMS_URL = '/data/v1/npc/uniforms/';
/** what the editor's importer may write: a garment of its own (never the fixtures' or the artist samples'), its files
 *  by plain names, a level or a texture (garment.json and qa-report.json are written here from the request) */
const IMPORTED_ID = /^imported\/[a-z0-9][a-z0-9-]{0,63}$/;
const GARMENT_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\.(hgld|png|jpg|jpeg|webp)$/;
const GARMENT_MAX = 96 << 20;
/** the Make section's saves (ADR-0039): a recipe's id, its size, where it is kept, and the packer's time limit */
const SAVED_ID = /^saved-[a-z0-9][a-z0-9-]{0,63}$/;
const RECIPE_MAX = 64 << 10;
const SAVED = here('tools/human/bespoke/recipes/saved');
/** the placed shoes' fits (shoes/fit.mjs makes them, the editor's Shoe fit saves them): the source and the pack's copy */
const SHOE_FITS = here('tools/human/wardrobe/shoes/fits'), SHOES = here('public/data/v1/npc/shoes');
const SHOE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHOE_STOPS = ['14', '20', '30', '45', '65', '85'];
/** Kobina's fits of the jewellery (jewel.ts JewelFits: each piece's seat at the spots he fitted it, for everyone), in
 *  the source and in the pack (the Jewellery tab's Save) */
const JEWEL_FITS = here('tools/human/wardrobe/jewellery/fits.json'), JEWELS = here('public/data/v1/npc/jewellery');
const JEWEL_SPOTS = ['finger', 'wrist', 'lobe', 'helix', 'nostril', 'septum', 'brow', 'lip', 'navel', 'neck'];
const PACK_MS = 10 * 60e3;
let packing = Promise.resolve();
let levelling = Promise.resolve();
/** each save's packing, by its recipe's id: its bands, each band's line as pack.mjs prints it, done or not */
const jobs = new Map();
/** a band's line of pack.mjs ("ok  bespoke/<band>/<id>: …", its QA's status, or FAIL and why) */
const bandRow = (id, l) => (l.includes(`/${id}`) ? { ok: l.startsWith('ok') || l.startsWith('warn'), band: /bespoke\/(\w+)\//.exec(l)?.[1] ?? '', line: l } : null);
/** a saved recipe packed (tools/human/bespoke/pack.mjs), each band's line put in its job as it lands */
const packSaved = (job) => new Promise((ok) => {
  const p = spawn(process.execPath, [here('tools/human/bespoke/pack.mjs'), job.id], { cwd: here() });
  const kill = setTimeout(() => p.kill(), PACK_MS);
  let rest = '';
  const read = (c) => {
    const ls = (rest + c.toString('utf8')).split('\n');
    rest = ls.pop() ?? '';
    for (const l of ls) { const r = bandRow(job.id, l); if (r) job.rows.push(r); else if (l.trim()) job.log.push(l); }
  };
  p.stdout.on('data', read);
  p.stderr.on('data', read);
  p.on('close', () => { clearTimeout(kill); if (rest) read('\n'); ok(); });
});
/** the part editor's files: the copies and their hand edits, the bodies it draws, the Blender model's renders */
const COPIES = here('tools/human/bespoke/copies'), RECIPES = here('tools/human/bespoke/recipes'), PARTEDIT_CACHE = here('.cache/partedit');
const COPY_FILE = /^[a-z0-9][a-z0-9._-]{0,95}$/, RENDERS = '/Volumes/Arx 1T/police-shadas/deliver/renders', RENDER_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\.png$/;
const GPU_LOCK = here('.cache/gpu.lock');
/** the part editor's packs: one at a time, each under the GPU lock other runs share (a pack, shots, a GPU browser) */
const partPack = { state: 'idle', ids: [], rows: [], log: [], t0: 0, ms: 0 };
let partPacking = Promise.resolve();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function locked(run) {
  await mkdir(here('.cache'), { recursive: true });
  for (;;) { try { await mkdir(GPU_LOCK); break; } catch (e) { if (e.code !== 'EEXIST') throw e; partPack.log.push('waiting for the GPU lock'); await sleep(5000); } }
  try { return await run(); } finally { await rmdir(GPU_LOCK).catch(() => {}); }
}
const packOne = (id) => new Promise((ok) => {
  const p = spawn(process.execPath, [here('tools/human/bespoke/pack.mjs'), id, '--band', 'adult', '--force-with-report'], { cwd: here() });
  const kill = setTimeout(() => p.kill(), PACK_MS);
  let rest = '';
  const read = (c) => {
    const ls = (rest + c.toString('utf8')).split('\n');
    rest = ls.pop() ?? '';
    for (const l of ls) { const r = bandRow(id, l); if (r) partPack.rows.push({ id, ...r }); else if (l.trim()) partPack.log.push(l); }
  };
  p.stdout.on('data', read); p.stderr.on('data', read);
  p.on('close', (code) => { clearTimeout(kill); if (rest) read('\n'); ok(code); });
});
let bodiesMade = null;
/** the part editor's bodies, made once (bodies.mjs) */
const partBodies = () => (bodiesMade ??= new Promise((ok, bad) => {
  const p = spawn(process.execPath, [here('tools/human/bespoke/partedit/bodies.mjs'), PARTEDIT_CACHE], { cwd: here() });
  let err = '';
  p.stderr.on('data', (c) => { err += c.toString('utf8'); });
  p.on('close', (code) => { if (code === 0) ok(); else { bodiesMade = null; bad(new Error(`bodies.mjs: ${err.slice(-400)}`)); } });
}));
/** where the hair library's thumbnails are served (src/editor/human/HairPanel.tsx: <tab>/<id>.png) */
const HAIR_THUMBS = '/__hair-thumbs/';
const WRITERS = ['/__bake', '/__carpack', '/__carpreview', '/__cars', '/__model', '/__asset', '/__blender', '/__graphs', '/__hair', '/__edits', '/__world'];

/** a file sent with Range support (the game reads some packs in parts), or false when there is none */
async function sendFile(req, res, path, headers) {
  let st;
  try { st = await stat(path); } catch { return false; }
  if (!st.isFile()) return false;
  const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Last-Modified', st.mtime.toUTCString());
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0, end = st.size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = +range[1]; if (range[2]) end = Math.min(+range[2], end); } else start = Math.max(0, st.size - +range[2]);
    if (start > end) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${st.size}`); res.end(); return true; }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`);
  } else res.statusCode = 200;
  res.setHeader('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') { res.end(); return true; }
  createReadStream(path, { start, end }).pipe(res);
  return true;
}

const exists = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };

/** POST body as JSON, size-capped */
const body = (req, cap) => new Promise((ok, bad) => {
  let s = '';
  req.on('data', (c) => { s += c.toString('utf8'); if (s.length > cap) { req.destroy(); bad(new Error('too large')); } });
  req.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { bad(e); } });
  req.on('error', bad);
});
const isObj = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);
async function put(path, json) {
  await mkdir(DATA, { recursive: true });
  await writeFile(`${path}.tmp`, JSON.stringify(json, null, 1) + '\n');
  await rename(`${path}.tmp`, path);
}

/** the middleware, shared by the dev server and the preview server */
/** `inClay` (6 Dec 2026, Adam moved into Clay: Clay's own dev server, tools/vite.adam.ts): only Adam's own
 *  routes (its packs and libraries, the Wardrobe's saves); the world, the city edits, Clay's writers and Clay's public
 *  folder are Clay's own server's, so they go on to it */
export function sandboxMiddleware({ headers = SANDBOX_HEADERS, log = () => {}, inClay = false } = {}) {
  const publicDir = clay('public');
  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const path = decodeURIComponent(url.pathname);
    try {
      // saves: the overlay's keys, into this repo
      if (path === '/__world' && !inClay) {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, 8e6);
        if (j.v !== 1 || !isObj(j.settings) || !isObj(j.blocks) || !isObj(j.landmarks)) throw new Error('not world edits');
        const settings = {};
        for (const k of OWNED) {
          const v = j.settings[k];
          if (v === undefined) continue;
          if (!isObj(v)) throw new Error(`settings.${k} is not an object`);
          for (const [id, dna] of Object.entries(v)) {
            if (typeof dna !== 'string' || dna.length > DNA_MAX) throw new Error(`settings.${k}.${id} is not a DNA's JSON text`);
            JSON.parse(dna);
          }
          settings[k] = v;
        }
        await put(OVERLAY, { v: 1, settings });
        log(`saved ${OVERLAY.replace(here() + '/', '')} (${OWNED.map((k) => `settings.${k}: ${Object.keys(settings[k] ?? {}).length}`).join(', ')}); the rest of the world is Clay's and was not saved`);
        res.statusCode = 200; res.end('ok');
        return;
      }
      if (path === '/__garment') {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, GARMENT_MAX);
        const m = j.manifest, qa = j.qa, files = j.files;
        if (!isObj(m) || !isObj(qa) || !isObj(files)) throw new Error('not a garment: { manifest, qa, files }');
        if (typeof m.id !== 'string' || !IMPORTED_ID.test(m.id)) throw new Error(`the editor's importer writes imported/<name> garments only, not ${String(m.id)}`);
        if (!isObj(m.license) || !m.license.licence || !m.license.author || !m.license.source) throw new Error('no licence: every garment names its source, author and licence (I8)');
        if (!Array.isArray(m.lods) || !m.lods.length || !Array.isArray(m.materials)) throw new Error('the manifest has no levels or materials');
        const bytes = {};
        for (const [name, b64] of Object.entries(files)) {
          if (!GARMENT_FILE.test(name) || typeof b64 !== 'string') throw new Error(`a garment's file is a level or a texture by a plain name, not ${name}`);
          bytes[name] = Buffer.from(b64, 'base64');
        }
        for (const l of m.lods) if (!bytes[l.file]) throw new Error(`the level ${l.file} is not sent`);
        for (const mat of m.materials) for (const k of ['map', 'normalMap', 'roughnessMap']) if (mat[k] && !bytes[mat[k]]) throw new Error(`the texture ${mat[k]} is not sent`);
        const dir = join(GARMENTS, ...m.id.split('/'));
        await mkdir(dir, { recursive: true });
        for (const [name, b] of Object.entries(bytes)) await writeFile(join(dir, name), b);
        await writeFile(join(dir, 'garment.json'), `${JSON.stringify(m, null, 1)}\n`);
        // (a pass packed over a failed one leaves no report of the failure behind)
        if (qa.status !== 'pass') await writeFile(join(dir, 'qa-report.json'), JSON.stringify(qa, null, 1));
        else await rm(join(dir, 'qa-report.json'), { force: true });
        index(m, qa);
        attribute(m);
        log(`packed ${m.id} into ${dir.replace(here() + '/', '')} (${Object.keys(bytes).length + 1} files, QA ${String(qa.status)})`);
        res.statusCode = 200; res.end('ok');
        return;
      }
      if (path === '/__bespoke') {
        if (req.method === 'GET') {
          const id = url.searchParams.get('job');
          let out;
          if (id) out = jobs.get(id) ?? null;
          else {
            const files = await readdir(SAVED).catch(() => []);
            out = await Promise.all(files.filter((f) => f.endsWith('.json')).map(async (f) => JSON.parse(await readFile(join(SAVED, f), 'utf8'))));
          }
          for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = out === null ? 404 : 200; res.end(JSON.stringify(out));
          return;
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, RECIPE_MAX);
        const r = j.recipe;
        if (!isObj(r) || r.schema !== 1 || typeof r.id !== 'string' || !SAVED_ID.test(r.id)) throw new Error('not a saved recipe: { recipe } with an id saved-<name>');
        if (!Array.isArray(r.bands) || !r.bands.length) throw new Error('a recipe has its bands');
        // (a save started from a variant is the user's own garment: listed under its kind, not the variants')
        delete r.variantOf;
        if (jobs.get(r.id)?.state === 'packing') { res.statusCode = 409; res.end(JSON.stringify(jobs.get(r.id))); return; }
        const job = { id: r.id, name: r.name, bands: r.bands, state: 'waiting', rows: [], log: [], t0: Date.now(), ms: 0 };
        jobs.set(r.id, job);
        // (one pack at a time: each reads and writes the library's index)
        packing = packing.then(async () => {
          const file = join(SAVED, `${r.id}.json`), had = await readFile(file, 'utf8').catch(() => null);
          job.state = 'packing';
          try {
            await mkdir(SAVED, { recursive: true });
            await writeFile(file, `${JSON.stringify(r, null, 1)}\n`);
            await packSaved(job);
            const packed = job.rows.filter((x) => x.ok).map((x) => x.band);
            if (!packed.length) { if (had) await writeFile(file, had); else await rm(file, { force: true }); }
            else if (packed.length < r.bands.length) await writeFile(file, `${JSON.stringify({ ...r, bands: r.bands.filter((b) => packed.includes(b)) }, null, 1)}\n`);
            job.state = packed.length ? 'done' : 'failed';
          } catch (e) { job.state = 'failed'; job.log.push(String(e)); }
          job.ms = Date.now() - job.t0;
          log(`saved ${r.id}: packed on ${job.rows.filter((x) => x.ok).map((x) => x.band).join(', ') || 'no band'} in ${Math.round(job.ms / 1000)} s`);
        });
        for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
        res.setHeader('Content-Type', 'application/json');
        res.statusCode = 202; res.end(JSON.stringify(job));
        return;
      }
      if (path === '/__partedit') {
        const what = url.searchParams.get('what') ?? '';
        const send = (code, out) => { for (const [k, v] of Object.entries(headers)) res.setHeader(k, v); res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.statusCode = code; res.end(JSON.stringify(out)); };
        if (req.method === 'GET' && what === 'garments') {
          const files = (await readdir(RECIPES)).filter((f) => f.endsWith('.json'));
          const out = [];
          // (with its look: its fabric, its colours and the copy's looks by kind, for the Fabric tab's view)
          for (const f of files) {
            const r = JSON.parse(await readFile(join(RECIPES, f), 'utf8'));
            if (r.copy?.file) out.push({ id: r.id, name: r.name, line: r.line, file: r.copy.file, uniform: r.uniform ?? null, look: { fabric: r.fabric ?? null, pattern: r.pattern ?? null, fabricScale: r.fabricScale ?? null, fabricColours: r.fabricColours ?? null, tints: r.tints ?? null, looks: r.copy.looks ?? [] } });
          }
          send(200, out.sort((a, b) => a.id.localeCompare(b.id)));
          return;
        }
        if (req.method === 'GET' && what === 'copy') {
          const file = url.searchParams.get('file') ?? '';
          if (!COPY_FILE.test(file)) throw new Error('not a copy\'s file');
          const copy = JSON.parse(gunzipSync(await readFile(join(COPIES, `${file}.json.gz`))).toString('utf8'));
          const hand = await readFile(join(COPIES, 'hand', `${file}.json`), 'utf8').then((t) => JSON.parse(t)).catch(() => null);
          send(200, { copy, hand });
          return;
        }
        if (req.method === 'GET' && what === 'body') {
          const sex = url.searchParams.get('sex');
          if (sex !== 'men' && sex !== 'women') throw new Error('a body is the men\'s or the women\'s');
          const f = join(PARTEDIT_CACHE, `partedit-body.${sex}.bin`);
          if (!await exists(f)) await partBodies();
          if (!await sendFile(req, res, f, { ...headers, 'Cache-Control': 'no-store' })) { res.statusCode = 404; res.end('no body'); }
          return;
        }
        if (req.method === 'GET' && what === 'refs') { send(200, (await readdir(RENDERS).catch(() => [])).filter((f) => RENDER_FILE.test(f)).sort()); return; }
        if (req.method === 'GET' && what === 'ref') {
          const name = url.searchParams.get('name') ?? '';
          if (!RENDER_FILE.test(name) || !await sendFile(req, res, join(RENDERS, name), headers)) { res.statusCode = 404; res.end('no such render'); }
          return;
        }
        if (req.method === 'GET' && what === 'job') { send(200, { ...partPack, ms: partPack.state === 'packing' ? Date.now() - partPack.t0 : partPack.ms }); return; }
        if (req.method === 'POST' && what === 'save') {
          const j = await body(req, 64 << 20), hand = j.hand;
          if (!isObj(hand) || hand.version !== 1 || typeof hand.file !== 'string' || !COPY_FILE.test(hand.file) || !Array.isArray(hand.levels) || !Array.isArray(hand.removed)) throw new Error('not a copy\'s hand edits: { hand: { version 1, file, levels, removed } }');
          if (!await exists(join(COPIES, `${hand.file}.json.gz`))) throw new Error(`no copy ${hand.file}`);
          const dir = join(COPIES, 'hand');
          await mkdir(dir, { recursive: true });
          await writeFile(join(dir, `${hand.file}.json.tmp`), JSON.stringify(hand));
          await rename(join(dir, `${hand.file}.json.tmp`), join(dir, `${hand.file}.json`));
          log(`part editor: saved the hand edits of ${hand.file}`);
          send(200, { ok: true });
          return;
        }
        if (req.method === 'POST' && what === 'forget') {
          const j = await body(req, 1e4), file = j.file;
          if (typeof file !== 'string' || !COPY_FILE.test(file)) throw new Error('{ file }');
          const f = join(COPIES, 'hand', `${file}.json`);
          if (await exists(f)) { await mkdir(PARTEDIT_CACHE, { recursive: true }); await rename(f, join(PARTEDIT_CACHE, `forgotten-${file}-${Date.now()}.json`)); }
          log(`part editor: the hand edits of ${file} put aside`);
          send(200, { ok: true });
          return;
        }
        if (req.method === 'POST' && what === 'pack') {
          const j = await body(req, 1e5), ids = j.ids;
          if (!Array.isArray(ids) || !ids.length || ids.some((x) => typeof x !== 'string' || !/^[a-z0-9][a-z0-9-]{0,95}$/.test(x))) throw new Error('{ ids: [recipe ids] }');
          for (const id of ids) if (!await exists(join(RECIPES, `${id}.json`))) throw new Error(`no recipe ${id}`);
          if (partPack.state === 'packing' || partPack.state === 'waiting') { send(409, partPack); return; }
          Object.assign(partPack, { state: 'waiting', ids, rows: [], log: [], t0: Date.now(), ms: 0 });
          partPacking = partPacking.then(() => locked(async () => {
            partPack.state = 'packing';
            for (const id of ids) { partPack.log.push(`packing ${id}`); await packOne(id); }
          })).then(() => { partPack.state = 'done'; }, (e) => { partPack.state = 'failed'; partPack.log.push(String(e)); }).finally(() => { partPack.ms = Date.now() - partPack.t0; log(`part editor: packed ${ids.join(', ')} in ${Math.round(partPack.ms / 1000)} s`); });
          send(202, partPack);
          return;
        }
        res.statusCode = 405; res.end();
        return;
      }
      if (path === '/__shoefit') {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, 2e5);
        const fits = j.fits, num = (x) => typeof x === 'number' && Number.isFinite(x), v3 = (x) => Array.isArray(x) && x.length === 3 && x.every(num);
        if (!isObj(fits) || fits.version !== 1 || typeof fits.model !== 'string' || !SHOE_ID.test(fits.model) || !isObj(fits.stops)) throw new Error('not a shoe\'s fits: { fits: { version 1, model, stops } }');
        if (!await exists(join(SHOES, fits.model, 'shoe.json'))) throw new Error(`no packed shoe ${fits.model}`);
        for (const [age, f] of Object.entries(fits.stops)) {
          if (!SHOE_STOPS.includes(age)) throw new Error(`${age} is not an age stop (${SHOE_STOPS.join(', ')})`);
          if (!isObj(f) || !num(f.size) || !v3(f.stretch) || !v3(f.at) || !v3(f.turn) || !isObj(f.foot) || !num(f.foot.pitch) || !num(f.foot.lift) || !num(f.squeeze) || typeof f.auto !== 'boolean') throw new Error(`the fit at ${age} is not a fit`);
        }
        const text = `${JSON.stringify({ version: 1, model: fits.model, stops: fits.stops }, null, 1)}\n`;
        await mkdir(SHOE_FITS, { recursive: true });
        await writeFile(join(SHOE_FITS, `${fits.model}.json`), text);
        await writeFile(join(SHOES, fits.model, 'fits.json'), text);
        log(`saved the fits of ${fits.model} (${Object.entries(fits.stops).filter(([, f]) => !f.auto).map(([a]) => a).join(', ') || 'none'} by hand)`);
        res.statusCode = 200; res.end('ok');
        return;
      }
      if (path === '/__jewelfit') {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, 2e5);
        const fits = j.fits, num = (x) => typeof x === 'number' && Number.isFinite(x), v3 = (x) => Array.isArray(x) && x.length === 3 && x.every(num);
        if (!isObj(fits) || fits.version !== 1 || !isObj(fits.pieces)) throw new Error('not the jewellery\'s fits: { fits: { version 1, pieces } }');
        const pieces = {};
        for (const [id, spots] of Object.entries(fits.pieces)) {
          if (!SHOE_ID.test(id) || !await exists(join(JEWELS, id, 'piece.json'))) throw new Error(`no packed piece ${id}`);
          if (!isObj(spots)) throw new Error(`${id}'s fits are not by spot`);
          for (const [spot, f] of Object.entries(spots)) {
            if (!JEWEL_SPOTS.includes(spot)) throw new Error(`${spot} is not a spot (${JEWEL_SPOTS.join(', ')})`);
            if (!isObj(f) || Object.keys(f).some((k) => !['at', 'turn', 'tilt', 'size', 'skin'].includes(k)) || (f.at !== undefined && !v3(f.at)) || (f.turn !== undefined && !v3(f.turn))
              || [f.tilt, f.size, f.skin].some((x) => x !== undefined && !num(x)) || (f.size !== undefined && !(f.size > 0))) throw new Error(`${id}'s fit at ${spot} is not a seat`);
          }
          if (Object.keys(spots).length) pieces[id] = spots;
        }
        const text = `${JSON.stringify({ version: 1, pieces }, null, 1)}\n`;
        await writeFile(JEWEL_FITS, text);
        await writeFile(join(JEWELS, 'fits.json'), text);
        log(`saved the jewellery's fits (${Object.entries(pieces).map(([id, sp]) => `${id}: ${Object.keys(sp).join(', ')}`).join('; ') || 'none'})`);
        res.statusCode = 200; res.end('ok');
        return;
      }
      // the Levels panel's Save: the budgets written, and the pack's levels made from them (tools/human/levels.mjs)
      if (path === '/__levels') {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const j = await body(req, 2e4), parts = ['head', 'hands', 'feet', 'body', 'eyes', 'teeth', 'tongue', 'lashes', 'face'];
        const num = (x, most) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= most;
        const file = { _: 'The street levels\' budgets in triangles (lashes are one set; face is how many times finer the face is kept; hair the head\'s cards): the Adam window\'s Levels panel writes them, tools/human/levels.mjs makes the pack\'s levels.bin from them' };
        for (const l of ['close', 'near', 'middle', 'far']) {
          if (!isObj(j.spec?.[l]) || !parts.every((p) => num(j.spec[l][p], 40000))) throw new Error(`not the levels' budgets: ${l}`);
          file[l] = Object.fromEntries(parts.map((p) => [p, Math.round(j.spec[l][p])]));
        }
        if (!isObj(j.hair) || !['editor', 'close', 'street'].every((k) => num(j.hair[k], 200000) && j.hair[k] > 0)) throw new Error('not the hair\'s budgets');
        file.hair = { editor: Math.round(j.hair.editor), close: Math.round(j.hair.close), street: Math.round(j.hair.street) };
        // (one after another: two saves never write the pack together; a cut that fails leaves the budgets as they were)
        const run = levelling.then(async () => {
          const at = here('tools/human/levels.json'), was = await readFile(at, 'utf8');
          await writeFile(at, `${JSON.stringify(file, null, 1)}\n`);
          const [code, out] = await new Promise((ok) => {
            const p = spawn(process.execPath, [here('tools/human/levels.mjs')], { cwd: here() });
            let t = '';
            p.stdout.on('data', (c) => { t += c; }); p.stderr.on('data', (c) => { t += c; });
            p.on('close', (c) => ok([c, t]));
          });
          if (code !== 0) { await writeFile(at, was); throw new Error(`levels.mjs: ${out.slice(-400)}`); }
          log(`the levels cut and saved:\n${out.trim()}`);
        });
        levelling = run.catch(() => {});
        await run;
        res.statusCode = 200; res.end('ok');
        return;
      }
      if (path === '/__edits' && !inClay) {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        await body(req, 8e6);
        log('city edits are Clay\'s: not saved in the sandbox');
        res.statusCode = 200; res.end('ok (not saved: city edits are Clay\'s)');
        return;
      }
      if (!inClay && WRITERS.some((w) => path === w || path.startsWith(w + '/') || path.startsWith(w + '?'))) {
        if (req.method === 'GET' || req.method === 'HEAD') { res.statusCode = 404; res.end('the sandbox has no ' + path); return; }
        log(`refused ${req.method} ${path}: it would write into Clay`);
        res.statusCode = 403; res.end(`Adam sandbox: ${path} writes into Clay's tree and is refused here`);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') { next(); return; }
      // Clay's world with the overlay laid over it
      if (path === '/edits/world.json' && !inClay && await exists(OVERLAY)) {
        const world = JSON.parse(await readFile(join(publicDir, 'edits/world.json'), 'utf8'));
        const over = JSON.parse(await readFile(OVERLAY, 'utf8'));
        world.settings = { ...(isObj(world.settings) ? world.settings : {}), ...(isObj(over.settings) ? over.settings : {}) };
        const text = JSON.stringify(world);
        for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Length', String(Buffer.byteLength(text)));
        res.statusCode = 200;
        res.end(req.method === 'HEAD' ? undefined : text);
        return;
      }
      // the hair library's thumbnails (Clay's hair tool renders them: tools/hair/vendor/public/thumbs), read in place
      if (path.startsWith(HAIR_THUMBS)) {
        const root = clay('tools/hair/vendor/public/thumbs');
        const p = normalize(join(root, path.slice(HAIR_THUMBS.length)));
        if (p.startsWith(root + '/') && p.endsWith('.png') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(GARMENT_URL)) {
        const p = normalize(join(here('public'), path));
        if (p.startsWith(GARMENTS + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(SHOES_URL)) {
        const p = normalize(join(here('public'), path));
        if (p.startsWith(SHOES + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(JEWELLERY_URL)) {
        const root = here('public/data/v1/npc/jewellery');
        const p = normalize(join(here('public'), path));
        if (p.startsWith(root + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(UNIFORMS_URL)) {
        const root = here('public/data/v1/npc/uniforms');
        const p = normalize(join(here('public'), path));
        if (p.startsWith(root + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(FABRIC_URL)) {
        const root = here('public/data/v1/npc/fabrics');
        const p = normalize(join(here('public'), path));
        if (p.startsWith(root + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      if (path.startsWith(HUMAN)) {
        const p = normalize(join(here('public'), path));
        if (p.startsWith(here('public') + '/') && await sendFile(req, res, p, headers)) return;
        res.statusCode = 404; res.end(); return;
      }
      // Clay's public folder, read in place (in Clay, Clay's own server serves it)
      if (inClay) { next(); return; }
      const p = normalize(join(publicDir, path));
      if (p.startsWith(publicDir + '/') && await sendFile(req, res, p, headers)) return;
    } catch (e) {
      if (!res.headersSent) { res.statusCode = 400; res.end(String(e)); }
      return;
    }
    next();
  };
}

/** Clay's index.html, with the sandbox's entry in place of Clay's */
export async function clayIndex(html) {
  const src = await readFile(clay('index.html'), 'utf8');
  const head = /<head>([\s\S]*?)<\/head>/.exec(src)?.[1] ?? '';
  const bodyHtml = (/<body>([\s\S]*?)<\/body>/.exec(src)?.[1] ?? '').replace(/<script type="module" src="\/src\/main\.ts"><\/script>\s*/, '');
  if (bodyHtml.includes('<script')) throw new Error('Clay index.html has a script the sandbox does not know: check tools/sandbox-server.mjs');
  return html.replace('<!--clay:head-->', head.trim()).replace('<!--clay:body-->', bodyHtml.trim());
}

/** the Vite plugin */
export function claySandbox() {
  return {
    name: 'adam-sandbox',
    transformIndexHtml: { order: 'pre', handler: (html) => (html.includes('<!--clay:body-->') ? clayIndex(html) : html) },
    configureServer(server) {
      server.middlewares.use(sandboxMiddleware({ log: (m) => server.config.logger.info(`[sandbox] ${m}`) }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(sandboxMiddleware({ headers: ISOLATE, log: (m) => server.config.logger.info(`[sandbox] ${m}`) }));
    },
  };
}
