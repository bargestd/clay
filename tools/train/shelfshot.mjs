// The pictures of what is on a station's shelves (src/rail/shelves.ts), taken in the train's page, into public/models/train/shelves{,_in}{,_small}.ktx2.
//   node tools/train/shelfshot.mjs [--base=http://localhost:5419]     after station.mjs, when station.rs's shelves, station.mjs's VEND or the mall's goods change
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { launchGpuBrowser } from '../lib.mjs';
function png(b64) { const b = Buffer.from(b64, 'base64'), w = b.readUInt32LE(0), h = b.readUInt32LE(4), rows = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) b.copy(rows, y * (w * 4 + 1) + 1, 8 + y * w * 4, 8 + (y + 1) * w * 4); const part = (n, d) => { const t = Buffer.concat([Buffer.from(n), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length, 0); o.writeUInt32BE(crc32(t), 4); return Buffer.concat([o.subarray(0, 4), t, o.subarray(4)]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 3 })), part('IEND', Buffer.alloc(0))]); }
const own = 'pipeline/cache/train/shelves', basisu = 'pipeline/cache/tools/basis_universal/bin/basisu', run = promisify(execFile), told = JSON.parse(fs.readFileSync('pipeline/cache/train/station/shelves.json')), b = await launchGpuBrowser(), files = { colour: [], inside: [] }; fs.mkdirSync(own, { recursive: true });
try {
  const p = await b.newPage(); await p.route('**/__world', (r) => r.abort()); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.text().startsWith('shelves')) console.log(m.text().slice(0, 900)); });
  await p.goto(`${process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5419'}/playground/train.html?ui=0&hold=1&dpr=1&q=high`); await p.waitForFunction(() => window.__train?.renderer, null, { timeout: 60000 }); await p.evaluate(() => Promise.race([__train.ready.catch(() => 0), new Promise((r) => setTimeout(r, 15000))]));
  const all = await p.evaluate(async (told) => { const { shoot } = await import('/tools/train/shelves.page.ts'); return shoot(__train.renderer, told); }, told);
  all.forEach((q, i) => { for (const n of ['colour', 'inside']) { const f = `${own}/${n}${i}.png`; fs.writeFileSync(f, png(q[n])); files[n].push(f); } });
} finally { await b.close(); }
await Promise.all([['', 'colour', 1], ['_small', 'colour', 0.5], ['_in', 'inside', 1], ['_in_small', 'inside', 0.5]].map(([n, f, s]) => run(basisu, ['-ktx2', '-mipmap', '-mip_smallest', '12', '-tex_type', '2darray', ...(f === 'colour' ? ['-q', '235', '-comp_level', '2', '-srgb'] : ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.6', '-linear']), ...(s < 1 ? ['-resample_factor', String(s)] : []), ...files[f].flatMap((q) => ['-file', q]), '-output_file', `public/models/train/shelves${n}.ktx2`], { maxBuffer: 1 << 26 })));
console.log(['', '_small', '_in', '_in_small'].map((n) => `${n || 'colour'} ${(fs.statSync(`public/models/train/shelves${n}.ktx2`).size / 1024).toFixed(0)} KB`).join(', '));
