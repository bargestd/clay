// The mall's bounced light baked: the mall as the playground makes it, traced natively (wasm/accra-bounce examples/volume.rs) into public/data/v1/mall/light.bin.
//   node tools/mall/bake.mjs [--gap=1] [--paths=192]      after any change to the mall's walls, colours or lamps
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser(), tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mall-')), 'scene.bin');
try {
  const p = await b.newPage(); await p.route('**/__world**', (r) => r.abort());
  await p.goto(`${arg('base', 'http://localhost:5411')}/playground/mall.html?ui=0&hold=1&q=low`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  const [t, d, s] = await p.evaluate(async () => { const s = __mall.scene(), whole = new Blob([s.corners, s.colours, s.defs]), u = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(whole); }); return [s.colours.length / 3, s.defs.length, u.slice(u.indexOf(',') + 1)]; });
  // (three's axes: east, up, south; the building and a little round it, and upstairs from its floor to its halls' ceilings)
  [[-119, -2.4, -127, 92, 8.6, 106], [-12, 4.75, -14, 54, 12.75, 62]].forEach((box, i) => {
    const head = Buffer.alloc(8 + 24); head.writeUInt32LE(t, 0); head.writeUInt32LE(d, 4); box.forEach((v, k) => head.writeFloatLE(v, 8 + k * 4)); fs.writeFileSync(`${tmp}${i}`, Buffer.concat([head, Buffer.from(s, 'base64')]));
  });
} finally { await b.close(); }
fs.mkdirSync('public/data/v1/mall', { recursive: true });
for (const [i, n] of ['light', 'light-up'].entries()) { if (process.argv.includes('--only-up') && !i) continue; console.log(execFileSync('cargo', ['run', '--release', '--quiet', '--example', 'volume', '--', `${tmp}${i}`, path.resolve(`public/data/v1/mall/${n}.bin`), arg('gap', '1'), arg('paths', '128'), 'all'], { cwd: 'wasm/accra-bounce', encoding: 'utf8' })); }

fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
