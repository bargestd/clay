// The wash on the beach, worked out off the page (Quality.seaWorker; Kobina, 24 Dec 2026: "Move it"). It holds a second instance of the sea's
// kernel (wasm/accra-sea lib.rs `apart` 2) that gets what the page's own gets, frame by frame and in the same order, and does nothing but the wash:
// the way the waves stand at its foot, its water, its foam. Not one frame is left out: the two instances trace the shore by the
// same steps, and a place along it is the same number in both.
import init, { Sea, SeaNoise } from '../../wasm/sea/accra_sea.js';
import { washSizes, type WashStart, type WashFrame } from './washLink';

const page = self as unknown as { onmessage: ((e: MessageEvent<WashStart | WashFrame>) => void) | null; postMessage(m: unknown, move: Transferable[]): void };
let k: Sea | null = null, memory: WebAssembly.Memory, last: Promise<void> | null = null;

async function start(m: WashStart): Promise<void> {
  memory = (await init()).memory;
  const noise = new SeaNoise(m.size), n = m.size * m.size, c = m.coast;
  for (let i = 0; i < m.heights.length / n; i++) noise.field(i, m.heights.subarray(i * n, (i + 1) * n));
  const s = new Sea(noise, m.grid[0], m.grid[1], m.grid[2]);
  s.set_coast(c.bounds[0], c.bounds[3], c.res, c.w, c.h, c.rows, c.data.length / 4);
  for (let o = 0; o < c.data.length; o += 1 << 18) s.coast_texels(c.data.subarray(o, o + (1 << 18)));
  s.surf_on(1);
  s.apart(2);
  k = s;
}

function frame(m: WashFrame): void {
  const s = k!;
  if (m.origin) s.origin(m.origin[0], m.origin[1]);
  if (m.beach) s.surf_beach(m.beach);
  const block = s.ask_block(m.asked);
  for (let i = 0; i < m.frames; i++) {
    new Float64Array(memory.buffer, s.in_ptr(), washSizes.input).set(new Float64Array(m.input, i * washSizes.input * 8, washSizes.input));
    s.frame();
  }
  if (!m.out) { page.postMessage({ input: m.input, out: null }, [m.input]); return; }
  new Float64Array(m.out, 0, washSizes.head).set(s.wash_out());
  const to = new Float32Array(m.out), at = washSizes.head * 2;
  to.set(new Float32Array(memory.buffer, s.wash_ptr(), washSizes.texels), at);
  if (m.asked) to.set(new Float32Array(memory.buffer, s.block_ptr(), block), at + washSizes.texels);
  page.postMessage({ input: m.input, out: m.out, asked: m.asked }, [m.input, m.out]);
}

/** (an error in a promise does not reach the page by itself: thrown from a timer it does, and the page takes the wash back) */
const broke = (e: unknown): void => { k = null; setTimeout(() => { throw e; }); };

page.onmessage = (e) => {
  const m = e.data;
  if ('heights' in m) { last = start(m).then(() => { last = null; }).catch(broke); return; }
  // (those that come while the module is still loading wait for it, in their order)
  if (last) last = last.then(() => { if (k) frame(m); }).catch(broke); else if (k) frame(m);
};
