// A frame's folder drawn in Chrome over WebGPU, and a picture of it: node engine/native/tools/page.mjs <folder> <picture.png> [<how many of its steps>,…]
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { launchGpuBrowser } from '../../../tools/lib.mjs';
import { mid, serve, webgpu } from './open.mjs';
const to = resolve(process.argv[2]), [w, h] = JSON.parse(await readFile(join(to, 'frame.json'), 'utf8')).size, box = await serve(to), b = await launchGpuBrowser({ uncapped: true });
try { const g = await webgpu(b, box.put, w, h); await g.turn(60); for (const k of (process.argv[4] ?? '1000').split(',')) console.log(`${k} ${mid(await g.turn(100, +k)).toFixed(2)} ms a frame`); await g.w.screenshot({ path: process.argv[3] }); } finally { await b.close(); box.close(); }
