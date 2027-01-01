// The pictures of the racks in the stations' shops (src/fuel/shelves.ts), into public/models/fuel/shelves{,_in}{,_small}.ktx2, and their goods as they are made, goods.bin.
//   node tools/fuel/shelves.mjs [--base=http://127.0.0.1:5421]     after a change to the mall's goods or racks, or to SHELVES
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { launchGpuBrowser } from '../lib.mjs';
/** a PNG of the page's bytes: width, height, four a pixel */
function png(b64) {
  const b = Buffer.from(b64, 'base64'), w = b.readUInt32LE(0), h = b.readUInt32LE(4), rows = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) b.copy(rows, y * (w * 4 + 1) + 1, 8 + y * w * 4, 8 + (y + 1) * w * 4);
  const part = (n, d) => { const t = Buffer.concat([Buffer.from(n), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length, 0); o.writeUInt32BE(crc32(t), 4); return Buffer.concat([o.subarray(0, 4), t, o.subarray(4)]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 3 })), part('IEND', Buffer.alloc(0))]);
}
const own = 'pipeline/cache/fuel/shelves', to = 'public/models/fuel', basisu = 'pipeline/cache/tools/basis_universal/bin/basisu', run = promisify(execFile), b = await launchGpuBrowser(), files = { colour: [], inside: [] };
for (const d of [own, to]) fs.mkdirSync(d, { recursive: true });
try {
  const p = await b.newPage(); await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`${process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5421'}/playground/services.html?ui=0&q=high`); await p.waitForFunction(() => window.__sv?.renderer, null, { timeout: 60000 });
  await p.evaluate(() => Promise.race([__sv.ready, new Promise((r) => setTimeout(r, 30000))]));
  const all = await p.evaluate(async () => { const { shoot } = await import('/tools/fuel/shelves.page.ts'); return shoot(__sv.renderer); });
  fs.writeFileSync(`${to}/goods.bin`, Buffer.from(all.bin, 'base64')); console.log(all.said, `goods ${(fs.statSync(`${to}/goods.bin`).size / 1024).toFixed(0)} KB`);
  all.pictures.forEach((q, i) => { for (const n of ['colour', 'inside']) { const f = `${own}/${n}${i}.png`; fs.writeFileSync(f, png(q[n])); files[n].push(f); } });
} finally { await b.close(); }
await Promise.all([['', 'colour', 1], ['_small', 'colour', 0.5], ['_in', 'inside', 1], ['_in_small', 'inside', 0.5]].map(([n, f, s]) => run(basisu, ['-ktx2', '-mipmap', '-mip_smallest', '12', '-tex_type', '2darray',
  ...(f === 'colour' ? ['-q', '235', '-comp_level', '2', '-srgb'] : ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.6', '-linear']), ...(s < 1 ? ['-resample_factor', String(s)] : []), ...files[f].flatMap((q) => ['-file', q]), '-output_file', `${to}/shelves${n}.ktx2`], { maxBuffer: 1 << 26 })));
console.log(['', '_small', '_in', '_in_small'].map((n) => `${n || 'colour'} ${(fs.statSync(`${to}/shelves${n}.ktx2`).size / 1024).toFixed(0)} KB`).join(', '));
