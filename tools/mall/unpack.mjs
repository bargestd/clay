// A .glb whose buffers are packed (EXT_meshopt_compression), written out plain, for the Python readers (tools/trade/stands/glb.py). Only read apart: nothing in it is changed.
//   node tools/mall/unpack.mjs <in.glb> <out.glb>
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from '../../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
await MeshoptDecoder.ready;
const b = readFileSync(process.argv[2]), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), parts = []; let at = 0;
for (const v of j.bufferViews) {
  const e = v.extensions?.EXT_meshopt_compression; let d;
  if (e) { d = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(d, e.count, e.byteStride, new Uint8Array(bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength)), e.mode, e.filter); delete v.extensions; } else d = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const pad = (4 - (d.length % 4)) % 4; v.buffer = 0; v.byteOffset = at; v.byteLength = d.length; parts.push(d, new Uint8Array(pad)); at += d.length + pad;
}
j.buffers = [{ byteLength: at }]; for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].filter((x) => x !== 'EXT_meshopt_compression');
for (const t of j.textures ?? []) if (t.source === undefined) t.source = t.extensions?.EXT_texture_webp?.source;
let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - (s.length % 4)) % 4, 32)]); const h = Buffer.alloc(20), c = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + s.length + at, 8); h.writeUInt32LE(s.length, 12); h.write('JSON', 16); c.writeUInt32LE(at, 0); c.write('BIN\0', 4);
writeFileSync(process.argv[3], Buffer.concat([h, s, c, ...parts])); console.log(process.argv[3], at);
