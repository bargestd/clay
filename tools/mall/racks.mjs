// The pictures of the mall's racks (src/mall/racks.ts): every design of wasm/accra-mall racks.rs taken in the mall's own page, into
// public/textures/mall_racks{,_in}{,_small}.ktx2.   node tools/mall/racks.mjs [--png=<folder>]     after a change to the goods, or to what a rack is made of
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { launchGpuBrowser } from '../lib.mjs';
/** a PNG of the page's bytes */
function png(b64) { const b = Buffer.from(b64, 'base64'), w = b.readUInt32LE(0), h = b.readUInt32LE(4), rows = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) b.copy(rows, y * (w * 4 + 1) + 1, 8 + y * w * 4, 8 + (y + 1) * w * 4); const part = (n, d) => { const t = Buffer.concat([Buffer.from(n), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length, 0); o.writeUInt32BE(crc32(t), 4); return Buffer.concat([o.subarray(0, 4), t, o.subarray(4)]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 1 })), part('IEND', Buffer.alloc(0))]); }
const own = path.resolve('pipeline/cache/mall/racks'), basisu = path.resolve('pipeline/cache/tools/basis_universal/bin/basisu'), run = promisify(execFile), b = await launchGpuBrowser(), files = { colour: [], inside: [] }; fs.mkdirSync(own, { recursive: true });
try {
  const p = await b.newPage(); await p.route('**/__world', (r) => r.abort()); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); });
  await p.goto(`${process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5411'}/playground/mall.html?ui=0&hold=1&dpr=1&q=high&racks=0`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => { __mall.draw(2); });
  const keys = await p.evaluate(() => __mall.racks.keys());
  for (let k = 0; k < keys.length; k += 10) for (const [i, q] of (await p.evaluate((some) => __mall.racks.take(some), keys.slice(k, k + 10))).entries()) for (const n of ['colour', 'inside']) { const f = path.join(own, `${n}${String(k + i).padStart(2, '0')}.png`); fs.writeFileSync(f, png(q[n])); files[n].push(f); }
} finally { await b.close(); }
// (the pictures of a rack from the side and what is in it, a layer a design; the small ones are the large ones halved)
const to = (n) => `public/textures/mall_racks${n}.ktx2`, list = (f) => f.flatMap((q) => ['-file', q]), all = ['-ktx2', '-mipmap', '-mip_smallest', '12', '-tex_type', '2darray', '-no_multithreading'];
await Promise.all([['', files.colour, 1], ['_small', files.colour, 0.5], ['_in', files.inside, 1], ['_in_small', files.inside, 0.5]].map(([n, f, s]) => run(basisu, [...all.slice(0, -1), ...(f === files.colour ? ['-q', '200', '-comp_level', '2', '-srgb'] : ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.6', '-linear']), ...(s < 1 ? ['-resample_factor', String(s)] : []), ...list(f), '-output_file', to(n)], { maxBuffer: 1 << 26 })));
console.log(files.colour.length, 'designs', ['', '_small', '_in', '_in_small'].map((n) => `${n || 'colour'} ${(fs.statSync(to(n)).size / 1024).toFixed(0)} KB`).join(', '));
