// A loop that never ends, stopped: in the editor after three seconds (src/editor/scripts/guard.ts), in an exported game after ten (src/player), as
// somebody's machine may be far slower than the one it was made on. Each loop of a script has a count put in it, which asks here every 256 turns
// (wasm/clay-guard: by the editor as it brings a script in, by clay-host as it exports). What has held the page for so long is thrown out of, and
// its script is stopped like any other that goes wrong. Only what holds the page counts: a loop that gets out in time, and one that awaits, go on.
import { bring, Placed } from './files';

let since = 0, limit = Infinity;
// (the page gets round to this as soon as whatever runs has ended, which a loop that never ends does not)
const turn = new MessageChannel(); turn.port1.onmessage = () => { since = 0; };
const held = (): void => {
  const t = performance.now();
  if (!since) { since = t; turn.port2.postMessage(0); } else if (t - since > limit) throw new Error(`this loop did not end: it was stopped after ${limit / 1000} seconds`);
};
/** whoever held the page was stopped: the others are not to answer for it */
export const heldNoMore = (): void => { since = 0; };

/** a module's table takes only what came out of a module: one that takes in a function of a number (the loop's line) and gives it out again */
const PASS = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 1, 127, 0, 2, 7, 1, 1, 109, 1, 102, 0, 0, 7, 5, 1, 1, 102, 0, 0]);
/** from now on: no script holds the page for longer than so many seconds */
export function limitLoops(seconds: number): void {
  limit = seconds * 1000;
  (globalThis as unknown as Record<symbol, () => void>)[Symbol.for('clay.loop')] = held;
  let stop: WebAssembly.ExportValue | null = null;
  bring.made = (of) => {
    const t = of['clay.loop']; if (!(t instanceof WebAssembly.Table)) return;
    stop ??= new WebAssembly.Instance(new WebAssembly.Module(PASS), { m: { f: (line: number) => { try { held(); } catch (e) { throw new Placed('', line, (e as Error).message); } } } }).exports.f;
    t.set(0, stop);
  };
}
