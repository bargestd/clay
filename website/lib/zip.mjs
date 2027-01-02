// A folder's text files as a zip, with nothing but Node. The same files give the same bytes.
import { crc32, deflateRawSync } from 'node:zlib';
/** `files`: [name in the zip, its bytes] */
export function zip(files) {
  const body = [], list = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), d = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(26);
    // (version 2.0, names in UTF-8, deflated, 1 January 2027)
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE((47 << 9) | (1 << 5) | 1, 8); h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(d.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
    list.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), h, tail, n); body.push(Buffer.from([0x50, 0x4b, 3, 4]), h, n, d); at += 30 + n.length + d.length;
  }
  const mid = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(mid.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, mid, end]);
}
