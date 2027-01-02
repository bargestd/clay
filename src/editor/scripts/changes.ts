// What changed, as it is laid out to be read: git's own text of it (`git diff`), in blocks of lines that are the same and lines that are not, one file
// after another. Nothing is compared here: git did that. With the long stretches that did not change folded.
export interface Ln { /** its number before and after */ a?: number; b?: number; text: string; /** its place among its side's lines, for its colours */ ia?: number; ib?: number; /** the piece of it that is other: from, how many */ mark?: [number, number] }
export type Block = { t: 'file' | 'gap' | 'note'; text: string; f: number } | { /** the room that makes the next file begin level on both sides */ t: 'pad'; a: number; b: number; f: number } | { t: 'fold'; n: number; key: string; f: number } | { t: 'same'; lines: Ln[]; key: string; f: number } | { t: 'change'; dels: Ln[]; adds: Ln[]; n: number; f: number };
export interface Changed { files: { path: string; lang: string; /** all there is of each side, for its colours */ a: string[]; b: string[] }[]; blocks: Block[]; changes: number }

const LANG: Record<string, string> = { js: 'js', mjs: 'js', ts: 'ts', tsx: 'ts', rs: 'rs', zig: 'zig', cpp: 'cpp', hpp: 'cpp', h: 'cpp', c: 'cpp', json: 'json' };
export const langOf = (p: string): string => LANG[p.slice(p.lastIndexOf('.') + 1).toLowerCase()] ?? '';
/** tabs as the spaces they stand for, so that a place in a line is a place on the screen */
const flat = (t: string): string => { if (!t.includes('\t')) return t; let o = ''; for (const c of t) o += c === '\t' ? ' '.repeat(4 - (o.length % 4)) : c; return o; };
/** where two lines part and meet again, to whole words; none where they have too little in common */
function marked(a: Ln, b: Ln): void {
  const x = a.text, y = b.text, m = Math.min(x.length, y.length), word = (c: string | undefined): boolean => !!c && /[\w$]/.test(c);
  let i = 0; while (i < m && x[i] === y[i]) i++;
  let j = 0; while (j < m - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
  while (i > 0 && word(x[i - 1]) && (word(x[i]) || word(y[i]))) i--;
  while (j > 0 && word(x[x.length - j]) && (word(x[x.length - j - 1]) || word(y[y.length - j - 1]))) j--;
  if (x.slice(0, i).trim().length + x.slice(x.length - j).trim().length < 0.3 * Math.min(x.trim().length, y.trim().length)) return;
  if (x.length - i - j > 0) a.mark = [i, x.length - i - j];
  if (y.length - i - j > 0) b.mark = [i, y.length - i - j];
}
/** a commit's text of changes, cut into its files */
export interface Part { path: string; text: string; kind: 'new' | 'changed' | 'gone' | 'moved' }
export function partsOf(t: string): Part[] {
  return t.split(/^(?=diff --git )/m).flatMap((text): Part[] => {
    const d = /^diff --git a\/.* b\/(.*)$/m.exec(text); if (!d) return [];
    const at = text.search(/^@@ /m), head = at < 0 ? text : text.slice(0, at);
    return [{ path: d[1], text, kind: /^new file/m.test(head) ? 'new' : /^deleted file/m.test(head) ? 'gone' : /^rename /m.test(head) ? 'moved' : 'changed' }];
  });
}
export function changesOf(t: string, one = ''): Changed {
  const out: Changed = { files: [], blocks: [], changes: 0 }; let a = 0, b = 0, head = true, parts = 0, f = -1;
  const file = (path: string): void => { f = out.files.push({ path, lang: langOf(path), a: [], b: [] }) - 1; parts = 0; out.blocks.push({ t: 'file', text: path, f }); };
  const last = (): Block | undefined => out.blocks[out.blocks.length - 1];
  if (one) { file(one); out.blocks.pop(); }
  for (const l of t.replace(/\n$/, '').split('\n')) {
    const at = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(l);
    if (at) { a = +at[1]; b = +at[2]; head = false; if (parts++ || a > 1 || b > 1) out.blocks.push({ t: 'gap', text: at[3], f }); continue; }
    const d = /^diff --git a\/.* b\/(.*)$/.exec(l); if (d) { head = true; if (!one) file(d[1]); continue; }
    if (l.startsWith('\\ No newline')) continue;
    if (l.startsWith('\\ ') || /^Binary files /.test(l)) { out.blocks.push({ t: 'note', text: l.startsWith('\\') ? l.slice(2) : 'Not text: nothing to show line by line', f }); continue; }
    if (head || f < 0) continue;
    const text = flat(l.slice(1).replace(/\r$/, '')), F = out.files[f];
    if (l[0] === '+' || l[0] === '-') {
      let c = last(); if (c?.t !== 'change') { c = { t: 'change', dels: [], adds: [], n: out.changes++, f }; out.blocks.push(c); }
      if (l[0] === '+') c.adds.push({ b: b++, text, ib: F.b.push(text) - 1 }); else c.dels.push({ a: a++, text, ia: F.a.push(text) - 1 });
    } else { let c = last(); if (c?.t !== 'same') { c = { t: 'same', lines: [], key: `${f} ${b}`, f }; out.blocks.push(c); } c.lines.push({ a: a++, b: b++, text, ia: F.a.push(text) - 1, ib: F.b.push(text) - 1 }); }
  }
  for (const c of out.blocks) if (c.t === 'change') for (let i = 0; i < Math.min(c.dels.length, c.adds.length); i++) marked(c.dels[i], c.adds[i]);
  return out;
}
const NEAR = 4;
/** the long stretches that did not change put away, but for those opened */
export function folded(blocks: readonly Block[], open: ReadonlySet<string>): Block[] {
  return blocks.flatMap((c, i): Block[] => {
    if (c.t !== 'same' || open.has(c.key) || open.has('*')) return [c];
    const before = blocks[i - 1]?.t === 'change' ? NEAR : 0, after = blocks[i + 1]?.t === 'change' ? NEAR : 0, n = c.lines.length - before - after;
    if (n < 4) return [c];
    return [...(before ? [{ ...c, lines: c.lines.slice(0, before) }] : []), { t: 'fold', n, key: c.key, f: c.f }, ...(after ? [{ ...c, lines: c.lines.slice(-after) }] : [])];
  });
}
