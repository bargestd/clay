// A public folder for the clothing session's dev server (docs/worklog/clothing-session.md): links to everything in
// `public`, except the people pack (people.json, people.bin, people0.bin, people00.bin), which is the staged one in
// models/clothes-stage/npc (written by `pack_models.py --people --out=models/clothes-stage/npc`). Run again after
// files are added to public. With --live the people pack links to the live one too (the "before" of an A/B).
//   node tools/npc/clothes_stage.mjs [--live] [--stage=<models/ folder>]
import { mkdirSync, readdirSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';

const live = process.argv.includes('--live');
// (--stage=<name>: another session's staged pack in models/<name>/npc, served from models/<name>/public; the fingers'
// on 12 Nov 2026)
const stage = process.argv.find((a) => a.startsWith('--stage='))?.slice(8) || 'clothes-stage';
const pub = join(ROOT, 'public'), out = join(ROOT, `models/${stage}/public`), npcOut = join(ROOT, `models/${stage}/npc`);
const PACK = new Set(['people.json', 'people.bin', 'people0.bin', 'people00.bin', 'faces.webp', 'faces_n.webp']);
rmSync(out, { recursive: true, force: true });
// (a folder on the way to the people pack is made; everything else in it is a link)
const deep = { '': 'data', data: 'v1', 'data/v1': 'npc' };
function fill(rel) {
  mkdirSync(join(out, rel), { recursive: true });
  for (const name of readdirSync(join(pub, rel))) {
    const r = rel ? `${rel}/${name}` : name;
    if (deep[rel] === name) { fill(r); continue; }
    const staged = rel === 'data/v1/npc' && PACK.has(name) && !live && existsSync(join(npcOut, name));
    symlinkSync(staged ? join(npcOut, name) : join(pub, r), join(out, r));
  }
}
fill('');
console.log(`${out}: people pack ${live ? 'live' : existsSync(join(npcOut, 'people.json')) ? 'staged' : 'live (none staged yet)'}`);
