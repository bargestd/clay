// The page's end of the wash's worker (wash.worker.ts). A frame's numbers go there once the page's own part of the frame is done, and what comes back is taken
// over at the start of the next: the wash is the page's own to the bit, a frame later than the waves that make it (tools/sea/washapart.mjs: half its nodes
// under a centimetre from where they would be, the fastest edges some 6 cm at 60 a second, half that at 120). Setting the worker's waves a frame ahead
// was tried and left: its steps are then other ones, and the water goes its own way (half a metre at the edges after a minute). The buffers that go
// back and forth are handed over, not copied, and used again.
import type { CoastGrid } from '../../gen/terrainSampler';

/** numbers of a frame, of the head (wasm/accra-sea lib.rs HEAD), of the wash's texels, of the sea block (chain.rs BLOCK, asked of the module) */
export const washSizes = { input: 209, head: 8, texels: 64 * 160 * 4 };
export interface WashStart { heights: Float32Array; size: number; grid: [number, number, number]; coast: Pick<CoastGrid, 'bounds' | 'res' | 'w' | 'h' | 'rows' | 'data'> }
/** `frames` frames' numbers one after another; the last one's wash comes back in `out` */
export interface WashFrame { input: ArrayBuffer; frames: number; out: ArrayBuffer | null; asked: boolean; origin: readonly [number, number] | null; beach: Float64Array | null }
interface Answer { input: ArrayBuffer; out: ArrayBuffer | null; asked?: boolean }

/** an answer that has not come in so many frames, once there was one, does not come any more: a worker the browser ended says nothing */
const GIVEN_UP = 240;
/** where no wash is drawn, so many frames go over together: a message costs the page more than all else there */
const MOST = 16;

export class WashLink {
  private readonly w: Worker;
  private readonly inputs: ArrayBuffer[] = [];
  private readonly outs: ArrayBuffer[] = [];
  /** what came last and was not taken yet; whether the sea block is in it */
  private got: Answer | null = null;
  private origin: readonly [number, number] | null = null;
  private beach: Float64Array | null = null;
  failed = false;
  /** frames asked for since the last answer; whether there ever was one */
  private waited = 0;
  private answered = false;

  constructor(start: WashStart, block: number) {
    for (let i = 0; i < 3; i++) this.outs.push(new ArrayBuffer(washSizes.head * 8 + (washSizes.texels + block) * 4));
    this.w = new Worker(new URL('./wash.worker.ts', import.meta.url), { type: 'module', name: 'wash' });
    this.w.onmessage = (e: MessageEvent<Answer>) => {
      const a = e.data;
      this.inputs.push(a.input);
      if (!a.out) return;
      this.waited = 0;
      this.answered = true;
      if (this.got) this.outs.push(this.got.out!);
      this.got = a;
    };
    this.w.onerror = (e) => { console.warn('the wash\'s worker stopped, the page does it:', e.message); this.failed = true; };
    this.w.postMessage(start);
  }
  /** (what was gathered was of the time before it) */
  setOrigin(at: readonly [number, number]): void { this.post(false, false); this.origin = at; }
  setBeach(row: Float64Array): void { this.post(false, false); this.beach = row; }
  /** the frames gathered and not sent yet */
  private gathered = new Float64Array(washSizes.input * MOST);
  private frames = 0;

  /** the newest there is, once: `head`, texels and block as they lie in one buffer (the block only if `asked`); null: nothing new */
  take(): Answer | null { const a = this.got; this.got = null; return a; }
  /** and back, when it has been read */
  give(a: Answer): void { this.outs.push(a.out!); }

  /** this frame's numbers; `drawn`: there is a wash to be seen */
  send(numbers: Float64Array, asked: boolean, drawn: boolean): void {
    this.gathered.set(numbers, this.frames++ * washSizes.input);
    if (drawn || asked || this.frames === MOST) this.post(asked, drawn || asked);
  }
  private post(asked: boolean, answer: boolean): void {
    if (!this.frames) return;
    const input = this.gathered.buffer as ArrayBuffer, frames = this.frames, out = answer ? this.outs.pop() ?? null : null, { origin, beach } = this;
    this.frames = 0;
    if (answer && ++this.waited > GIVEN_UP && this.answered) { console.warn('the wash\'s worker does not answer, the page does it'); this.failed = true; }
    this.gathered = new Float64Array(this.inputs.pop() ?? new ArrayBuffer(washSizes.input * MOST * 8));
    this.w.postMessage({ input, frames, out, asked, origin, beach } satisfies WashFrame, out ? [input, out] : [input]);
    this.origin = this.beach = null;
  }
  dispose(): void { this.w.terminate(); }
}
