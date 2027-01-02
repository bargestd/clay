// A loop that never ends, stopped (src/script/limit.ts): in the editor a script is brought in with a count in each of its loops, in JavaScript in
// its text and in Rust, Zig or C++ in what it was built to (wasm/clay-guard, which clay-host runs for an exported game: one of each, so what is tried here is
// what is played there). What is on the disk is as it was written.
// The files a script takes in (import './ease.js') come the same way, so one that is changed is taken up by those that use it.
import { bring, FILE, readScript, scriptsAt } from '../../script/files';
import { limitLoops } from '../../script/limit';

limitLoops(3);
let guard: Promise<typeof import('../../wasm/guard/clay_guard.js')> | null = null;
const counter = (): NonNullable<typeof guard> => guard ??= import('../../wasm/guard/clay_guard.js').then(async (g) => { await g.default(); return g; }).catch((e) => { guard = null; throw e; });

/** files that are taken in, as they are run now; and which take in which */
const made = new Map<string, Promise<string>>(), uses = new Map<string, Set<string>>();
class Plain extends Error {}
const own = (text: string, name: string): string => URL.createObjectURL(new Blob([`${text}\n//# sourceURL=${name}`], { type: 'text/javascript' }));
async function build(file: string, text: string, name: string, above: string[]): Promise<string> {
  const { withFiles, takesIn } = await import('../code/reads'), l = takesIn(text), to = new Map<string, string>(), base = new URL(name, location.href), root = scriptsAt();
  uses.set(file, new Set());
  // (what cannot be followed is run as it is written: found by a name worked out, or in a ring)
  if (!l) throw new Plain();
  for (const t of l) {
    const u = new URL(t.file, base), f = u.pathname.startsWith(root) ? u.pathname.slice(root.length) : '';
    if (u.origin !== base.origin || !FILE.test(f) || !f.endsWith('.js')) { to.set(t.file, u.href); continue; }
    if (above.includes(f)) throw new Plain();
    uses.get(file)!.add(f);
    let m = made.get(f);
    if (!m) { m = readScript(f).then((r) => build(f, r.text, u.href, [...above, f])); made.set(f, m); m.catch(() => { if (made.get(f) === m) made.delete(f); }); }
    to.set(t.file, await m);
  }
  const all = withFiles(text, l, (f) => to.get(f)!);
  // (what cannot be read to its end is run without)
  return own((await counter()).counted(all) ?? all, base.href);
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

// ---- what is built
let lineAt: ((section: Uint8Array, place: number) => number) | null = null;
bring.built = async (b) => {
  try {
    const g = await counter(), to = g.guard(new Uint8Array(b)) as Uint8Array<ArrayBuffer> | undefined;
    lineAt = g.lineAt;
    if (to) return to;
  } catch (e) { console.warn('the loops of a script that is built are not watched', e); }
  return b;
};
/** where in the module it was is what the browser says (`wasm-function[12]:0x1a3`), the innermost first: the first that is a line of the script's */
bring.line = (m, stack) => {
  const s = WebAssembly.Module.customSections(m, 'clay.lines')[0];
  if (s && lineAt) for (const [, at] of stack.matchAll(/wasm-function\[\d+\]:(0x[0-9a-f]+)/g)) { const l = lineAt(new Uint8Array(s), Number(at)); if (l) return l; }
  return 0;
};

/** a file is another than it was: it, and all that take it in, are to be read again */
export function changedWith(file: string): string[] {
  const l = [file];
  for (const f of l) { made.delete(f); for (const [by, of] of uses) if (of.has(f) && !l.includes(by)) l.push(by); }
  return l;
}
