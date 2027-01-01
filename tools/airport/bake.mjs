// The check-in hall's light (its lamps' own and what the walls give back, and the sky through its glass), traced natively from the hall as its page makes it, into public/data/v1/airport/light.bin;
// then the pictures its polish shows, into shine.bin.   node tools/airport/bake.mjs [--gap=1] [--paths=128] [--light [--only=arrivals-]] [--shine [--place=arrivals|airside]]     after any change to walls, colours or lamps
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => process.argv.includes(`--${k}`), place = arg('place', 'hall'), base = arg('base', 'http://localhost:5431'), OUT = 'public/data/v1/airport'; fs.mkdirSync(OUT, { recursive: true });
const b = await launchGpuBrowser(), open = async (q) => { const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); }); await p.route('**/__world**', (r) => r.abort()); await p.goto(`${base}/playground/airport.html?ui=0&hold=1&dpr=1&q=${q}&place=${place}`); await Promise.race([p.waitForFunction(() => window.__airport, null, { timeout: 40000 }), new Promise((_, no) => { p.on('pageerror', no); })]); return p; };
const bytes = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
try {
  if (!has('shine')) {
    const p = await open('low'), [t, d, s, volumes] = await p.evaluate(async () => { const s = __airport.scene(), u = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([s.corners, s.colours, s.defs])); }); return [s.colours.length / 3, s.defs.length, u, s.volumes]; }); await p.close();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hall-')), own = bytes(s); execFileSync('cargo', ['build', '--release', '--quiet', '--example', 'volume'], { cwd: 'wasm/accra-bounce' });
    for (const { file, box } of volumes.filter((v) => arg('only', v.file) === v.file)) { const head = Buffer.alloc(32); head.writeUInt32LE(t, 0); head.writeUInt32LE(d, 4); [box[0], box[2], -box[4], box[3], box[5], -box[1]].forEach((v, k) => head.writeFloatLE(v, 8 + k * 4)); fs.writeFileSync(`${dir}/scene.bin`, Buffer.concat([head, own]));
      console.log(file || 'hall', execFileSync('cargo', ['run', '--release', '--quiet', '--example', 'volume', '--', `${dir}/scene.bin`, path.resolve(OUT, `${file}light.bin`), file === 'bridges-' ? '1x0.5' : arg('gap', '1') /* (a bridge slopes through the levels: a point under its floor must not darken what is above it) */, arg('paths', '128'), 'all', ...(file === 'bridges-' ? ['bleed=3'] : [])], { cwd: 'wasm/accra-bounce', encoding: 'utf8' })); } fs.rmSync(dir, { recursive: true, force: true });
  }
  if (!has('light')) { const p = await open('high'), side = Number(arg('side', 256)); const a = bytes(await p.evaluate(async (side) => { const a = __airport.takeShine(side); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([a])); }); }, side)); fs.writeFileSync(`${OUT}/${place === 'hall' ? '' : `${place}-`}shine.bin`, a); console.log(a.readUInt32LE(0), 'places', side, 'px', (a.length / 1e6).toFixed(1), 'MB'); }
} finally { await b.close(); }
