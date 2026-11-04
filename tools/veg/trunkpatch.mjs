// The trunks in public/veg/models.bin turned right side out, once, without running spiderbench again. Every trunk was
// baked inside out: spiderbench's tubes and the palms' stems (tools/veg/palms.mjs) wound their faces towards the axis,
// and spiderbench's normals pointed there too. Drawn one-sided, the near wall was culled and the inside of the far one
// showed, so a trunk's foot was the far half of its ring, an arch rising at the middle (Kobina, 4 Nov 2026: "concave
// instead of a circle"), and a tree's bark was lit from the wrong side. bake.mjs and palms.mjs now make them outward
// and bake.mjs marks the file `trunksOut`; this does the same to the file as it is and marks it, and refuses a marked one.
//   node tools/veg/trunkpatch.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const ROOT = new URL('../..', import.meta.url).pathname;
const FILE = join(ROOT, 'public/veg/models.bin');
const DT = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, f32: Float32Array };

const raw = gunzipSync(readFileSync(FILE));
if (raw.readUInt32LE(0) !== 0x31524341) throw new Error('models.bin is not an ACR1 container');
const hlen = raw.readUInt32LE(4), meta = JSON.parse(raw.subarray(8, 8 + hlen).toString());
if (meta.trunksOut) { console.log('models.bin: its trunks are outward already'); process.exit(0); }
const base = 8 + hlen + ((8 - ((8 + hlen) % 8)) % 8);
const sections = {};
for (const [name, s] of Object.entries(meta.sections)) {
  const b = raw.subarray(base + s.offset, base + s.offset + s.length);
  sections[name] = new DT[s.dtype](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
delete meta.sections;

// (the palms' normals are their own, outward already: only their order turns)
const done = [];
for (const name of Object.keys(sections).filter((n) => /_trunk(Near|Mid|Far)_idx$/.test(n))) {
  const key = name.slice(0, -4), I = sections[name];
  for (let t = 0; t < I.length; t += 3) { const b = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = b; }
  if (!key.startsWith('palm_') && !key.startsWith('royal_')) {
    const N = sections[`${key}_nrm`];
    for (let i = 0; i < N.length; i += 4) for (let k = 0; k < 3; k++) N[i + k] = -N[i + k];
  }
  done.push(key);
}
meta.trunksOut = true;

// (the container as tools/veg/bake.mjs writes it)
const NAMES = new Map(Object.entries(DT).map(([k, v]) => [v, k]));
const table = {}, blobs = [];
let off = 0;
for (const [name, a] of Object.entries(sections)) {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8;
  table[name] = { offset: off, length: b.length, dtype: NAMES.get(a.constructor), count: a.length };
  blobs.push(b, Buffer.alloc(pad));
  off += b.length + pad;
}
const header = Buffer.from(JSON.stringify({ ...meta, sections: table }));
const hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
len.writeUInt32LE(header.length);
writeFileSync(FILE, gzipSync(Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]), { level: 9 }));
console.log(`models.bin: ${done.length} trunks turned outward (${done.join(', ')})`);
