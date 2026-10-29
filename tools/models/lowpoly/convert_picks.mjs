// The picks' exports (export.py -> models/lowpoly-export) through tools/models/convert.mjs as the catalogue's cars are
// converted (--lods=0,4000,1500, at their real length), each into a folder of its own (models/lowpoly-converted/<id>,
// with its own index.json), so that several run at once without writing over each other's index.
//   node tools/models/lowpoly/convert_picks.mjs [--jobs=4] [ids...]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const jobs = Number(argv.find((a) => a.startsWith('--jobs='))?.slice(7) ?? 4);
const only = argv.filter((a) => !a.startsWith('--'));
const picks = JSON.parse(readFileSync(join(HERE, 'picks.json'), 'utf8')).cars.filter((c) => !c.hold && (!only.length || only.includes(c.id)));

function run(c) {
  return new Promise((res) => {
    const a = [join(ROOT, 'tools/models/convert.mjs'), join(ROOT, 'models/lowpoly-export', `${c.id}.glb`), `--out=models/lowpoly-converted/${c.id}`,
      '--lods=0,4000,1500', `--name=${c.id}`, `--length=${c.length}`, '--jobs=1',
      // (export.py already put its front at +x; a turn of 360 stops convert.mjs guessing from the mirrors, which a flatbed
      // wider than its cab fools)
      ...(c.turn ? [`--turn=${c.turn}`] : [])];
    const p = spawn('node', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => { res({ id: c.id, code, tail: out.trim().split('\n').slice(-3).join('\n') }); });
  });
}

let next = 0;
await Promise.all(Array.from({ length: Math.min(jobs, picks.length) }, async () => {
  while (next < picks.length) {
    const c = picks[next++];
    const t0 = Date.now();
    const r = await run(c);
    console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${c.id} ${Math.round((Date.now() - t0) / 1000)} s\n${r.tail}\n`);
  }
}));
