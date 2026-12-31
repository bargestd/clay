// The recordings the game's sound bank is cut from (tools/sound/sources.json: Freesound, CC0 or CC BY, chosen 27 Oct
// 2026), fetched as Freesound's public previews (128 kbps MP3, no account needed) into tools/sound/src (not in git),
// one at a time, those already there skipped. Then `cd pipeline && uv run python ../tools/sound/bank.py`.
//   node tools/sound/fetch.mjs [another list.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('./src/', import.meta.url);
mkdirSync(dir, { recursive: true });
// (another list by its path: the mall's own is tools/mall/sounds/sources.json)
const list = JSON.parse(readFileSync(process.argv[2] ?? new URL('./sources.json', import.meta.url)));
let got = 0;
for (const s of list) {
  const to = new URL(`${s.id}.mp3`, dir);
  if (existsSync(to)) continue;
  const r = await fetch(s.preview);
  if (!r.ok) { console.log(`${s.id} ${s.title}: HTTP ${r.status}`); continue; }
  writeFileSync(to, Buffer.from(await r.arrayBuffer()));
  got++;
  await new Promise((res) => setTimeout(res, 500));
}
console.log(`${got} fetched, ${list.length} listed`);
