// The station's shapes through Kobina's remesher (wasm/accra-train/examples/parts/thin.rs says how): node tools/train/thin.mjs <in> <out>, a share of them in each of four threads.
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
if (!isMainThread) {
  const { thin } = await import('../solids/thin.mjs'), out = [];
  for (const { key, t, err } of workerData) {
    const own = new Map(), P = [], idx = []; for (let k = 0; k < t.length; k += 3) { const q = `${Math.round(t[k] * 2e4)},${Math.round(t[k + 1] * 2e4)},${Math.round(t[k + 2] * 2e4)}`; let v = own.get(q); if (v === undefined) { own.set(q, v = P.length / 3); P.push(t[k], t[k + 1], t[k + 2]); } idx.push(v); }
    const good = []; for (let k = 0; k < idx.length; k += 3) if (idx[k] !== idx[k + 1] && idx[k + 1] !== idx[k + 2] && idx[k + 2] !== idx[k]) good.push(idx[k], idx[k + 1], idx[k + 2]);
    let m = null; try { m = thin(P, good, () => 0, err); } catch (e) { console.error('left as it is:', e.message); } if (m && m.tri.length < idx.length) out.push({ key, p: m.p, i: m.tri });
  }
  parentPort.postMessage(out);
} else {
  const b = readFileSync(process.argv[2]), n = b.readUInt32LE(0), jobs = [[], [], [], []]; let o = 4;
  for (let k = 0; k < n; k++) { const key = b.readBigUInt64LE(o), nt = b.readUInt32LE(o + 8), err = b.readFloatLE(o + 12); o += 16; const t = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + nt * 36)); o += nt * 36; jobs[k % 4].push({ key, t, err }); }
  const done = (await Promise.all(jobs.map((workerData) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData }); w.once('message', ok); w.once('error', no); })))).flat(), h = Buffer.alloc(4); h.writeUInt32LE(done.length);
  writeFileSync(process.argv[3], Buffer.concat([h, ...done.flatMap(({ key, p, i }) => { const q = Buffer.alloc(16); q.writeBigUInt64LE(key); q.writeUInt32LE(p.length / 3, 8); q.writeUInt32LE(i.length, 12); return [q, Buffer.from(p.buffer, p.byteOffset, p.byteLength), Buffer.from(i.buffer, i.byteOffset, i.byteLength)]; })]));
  console.log(`${n} shapes, ${done.length} of them lighter`);
}
