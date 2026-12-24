// The motion capture bake.mjs cuts its clips from, downloaded again into src/ (git-ignored): only the takes CLIPS uses,
// and the parkour takes' obstacles. Where they are from and their licences: SOURCES.md.
//
//   node tools/npc/mocap/fetch.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { CLIPS } from './bake.mjs';
import { SRC } from './load.mjs';

const HF = 'https://huggingface.co/datasets/codepawl';
const URLS = {
  cmu: (n) => [[`cmu/${n}.bvh`, `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${n.split('_')[0].padStart(3, '0')}/${n}.bvh`]],
  style100: (n) => [[`style100/${n}.glb`, `${HF}/100style-glb/resolve/main/skeleton/${n}/${n}_skeleton.glb`]],
  rocketbox: (n) => [[`rocketbox/${n}.glb`, `${HF}/rocketbox-motions-glb/resolve/main/engine/${n}/${n}.glb`]],
  // (the flips have no obstacle)
  parkour: (n) => [[`parkour/${n}.glb`, `${HF}/parkour-mocap-glb/resolve/main/skeleton/${n}/${n}_skeleton.glb`], ...(/flip-1/.test(n) ? [] : [[`parkour/terrain/${n}.glb`, `${HF}/parkour-mocap-glb/resolve/main/terrain/${n}/${n}_terrain.glb`]])],
};

const dry = process.argv.includes('--dry'), want = new Map();
for (const c of CLIPS) for (const [to, url] of URLS[c.from[0]]?.(c.from[1]) ?? []) want.set(to, url);
for (const [to, url] of want) {
  const file = path.join(SRC, to);
  if (fs.existsSync(file)) continue;
  console.log(`${dry ? 'would get' : 'getting'} ${to}  ${url}`);
  if (dry) continue;
  const r = await fetch(url);
  if (!r.ok) { console.error(`  ${r.status}`); process.exitCode = 1; continue; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
console.log(`${want.size} files`);
