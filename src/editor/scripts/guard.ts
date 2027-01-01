// A loop that never ends, stopped. In the editor a script is brought in with a count in each of its loops, in JavaScript in its text
// (../code/reads.ts) and in Rust in what it was built to (wasm/clay-guard): one that
// has held the page for three seconds is thrown out of, and its script is stopped like any other that goes wrong. About a nanosecond a
// turn of a loop (docs/research/script-editor). An exported game runs the scripts as they are written, and has nothing of this.
// The files a script takes in (import './ease.js') come the same way, so one that is changed is taken up by those that use it.
import { bring, FILE, Placed, readScript } from '../../script/files';

const LIMIT = 3000;
let since = 0;
// (the page gets round to this as soon as whatever runs has ended, which a loop that never ends does not)
const turn = new MessageChannel(); turn.port1.onmessage = () => { since = 0; };
const held = (): void => {
  const t = performance.now();
  if (!since) { since = t; turn.port2.postMessage(0); } else if (t - since > LIMIT) throw new Error(`this loop did not end: it was stopped after ${LIMIT / 1000} seconds`);
};
(globalThis as unknown as Record<symbol, () => void>)[Symbol.for('clay.loop')] = held;
/** whoever held the page was stopped: the others are not to answer for it */
export const heldNoMore = (): void => { since = 0; };

/** files that are taken in, as they are run now; and which take in which */
const made = new Map<string, Promise<string>>(), uses = new Map<string, Set<string>>();
class Plain extends Error {}
const own = (text: string, name: string): string => URL.createObjectURL(new Blob([`${text}\n//# sourceURL=${name}`], { type: 'text/javascript' }));
async function build(file: string, text: string, name: string, above: string[]): Promise<string> {
  const { guarded, takesIn } = await import('../code/reads'), l = takesIn(text), to = new Map<string, string>(), base = new URL(name, location.href);
  uses.set(file, new Set());
  // (what cannot be followed is run as it is written: found by a name worked out, or in a ring)
  if (!l) throw new Plain();
  for (const t of l) {
    const u = new URL(t.file, base), f = u.pathname.slice(u.pathname.lastIndexOf('/') + 1);
    if (u.origin !== base.origin || u.pathname !== new URL(f, base).pathname || !FILE.test(f) || !f.endsWith('.js')) { to.set(t.file, u.href); continue; }
    if (above.includes(f)) throw new Plain();
    uses.get(file)!.add(f);
    let m = made.get(f);
    if (!m) { m = readScript(f).then((r) => build(f, r.text, u.href, [...above, f])); made.set(f, m); m.catch(() => { if (made.get(f) === m) made.delete(f); }); }
    to.set(t.file, await m);
  }
  return own(guarded(text, (f) => to.get(f)!), base.href);
}
bring.js = async (file, url) => {
  const { text } = await readScript(file), plain = async (): Promise<Record<string, unknown>> => await import(/* @vite-ignore */ url) as Record<string, unknown>;
  let at = '';
  try { at = await build(file, text, url, [file]); return { m: await import(/* @vite-ignore */ at) as Record<string, unknown>, text }; } catch (e) {
    // (not read by the browser either way: what it says of the file as it is written is what is shown)
    if (e instanceof Plain || e instanceof SyntaxError) return { m: await plain(), text };
    throw e;
  } finally { if (at) URL.revokeObjectURL(at); }
};

// ---- in Rust
/** a module's table takes only what came out of a module: one that takes in a function of a number (the loop's line) and gives it out again */
const PASS = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 1, 127, 0, 2, 7, 1, 1, 109, 1, 102, 0, 0, 7, 5, 1, 1, 102, 0, 0]);
let stop: WebAssembly.ExportValue | null = null;
bring.rust = async (b) => {
  try {
    const g = await import('../../wasm/guard/clay_guard.js'); await g.default();
    const to = g.guard(new Uint8Array(b)) as Uint8Array<ArrayBuffer> | undefined;
    if (to) return to;
  } catch (e) { console.warn('the loops of a script in Rust are not watched', e); }
  return b;
};
bring.made = (of) => {
  const t = of['clay.loop']; if (!(t instanceof WebAssembly.Table)) return;
  stop ??= new WebAssembly.Instance(new WebAssembly.Module(PASS), { m: { f: (line: number) => { try { held(); } catch (e) { throw new Placed('', line, (e as Error).message); } } } }).exports.f;
  t.set(0, stop);
};

/** a file is another than it was: it, and all that take it in, are to be read again */
export function changedWith(file: string): string[] {
  const l = [file];
  for (const f of l) { made.delete(f); for (const [by, of] of uses) if (of.has(f) && !l.includes(by)) l.push(by); }
  return l;
}
