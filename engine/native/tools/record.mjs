// One frame of the city taken down whole, for the native trial (docs/research/targets): tools/recorder.js in the page, what it finds in a folder.
//   node engine/native/tools/record.mjs --to=<folder> [--q=high] [--at=makola]       (needs npm run build:host; 2 GB free)
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { arg, openCity, take } from './open.mjs';
if (!arg('to', '')) { console.log('--to=<folder>'); process.exit(2); }
const to = resolve(arg('to')), q = arg('q', 'high'), at = arg('at', 'makola'), c = await openCity(q, at, to);
try {
  console.log(await take(c.p, c.put, { q, at })); const m = JSON.parse(await readFile(join(to, 'frame.json'), 'utf8')), poor = m.textures.map((t, i) => [i, t]).filter(([, t]) => t.none || t.why || !t.parts?.length);
  console.log(`${JSON.parse(await readFile(join(to, 'steps.json'), 'utf8')).length} steps, ${m.programs.length} programs, ${m.textures.length} textures, ${m.buffers} buffers, ${(c.bytes() / 1e6).toFixed(0)} MB`); if (poor.length) console.log('not read:', JSON.stringify(poor).slice(0, 1500));
} finally { await c.close(); }
