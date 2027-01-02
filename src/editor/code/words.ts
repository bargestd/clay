// What can be done to the text that is picked (IntelliJ's String Manipulation plugin): one table, listed by the code box's right click, by its
// "Change the text" key and by Find action. The work itself is wasm/clay-text, fetched at the first use; here is only what it is given and where
// its answer goes. Two are the browser's own: the forms of Unicode, and lines found by a pattern.
import { EditorSelection, type ChangeSpec, type SelectionRange } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

/** what it works on where nothing is picked: the name at the caret, its line, or (`file`) the whole file; `lines`: always whole lines, and they have to be picked */
type On = 'name' | 'line' | 'lines' | 'file';
export interface Way { id: string; name: string; group: string; on: On; /** what is asked for first, and what stands there */ ask?: [string, string]; /** put after what is picked, which stays */ after?: string }
const set = (group: string, on: On, l: readonly (readonly [string, string, On?, [string, string]?, string?])[]): Way[] => l.map(([id, name, o, ask, after]) => ({ id, name, group, on: o ?? on, ask, after }));
export const WAYS: Way[] = [
  ...set('Case', 'name', [['cycle', 'Next way of writing it'], ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['scream', 'SCREAMING_SNAKE_CASE'], ['kebab', 'kebab-case'], ['kebabup', 'KEBAB-UPPERCASE'], ['capsnake', 'Capitalized_Snake_Case'], ['dot', 'dot.case'],
    ['words', 'words in small letters'], ['first', 'First word with a capital'], ['capital', 'Every Word With A Capital'], ['lower', 'small letters'], ['upper', 'CAPITALS'], ['invert', 'Small for capital, capital for small']]),
  ...set('Quotes', 'line', [['quotes', 'In quotes, then the next kind of quote'], ['swapquotes', 'Single for double, double for single'], ['straight', 'Straight quotes'], ['curly', 'Curly quotes']]),
  ...set('Escape', 'line', [['escape', 'Escape for code or JSON'], ['unescape', 'Take the escapes out'], ['html', 'Escape for HTML or XML'], ['unhtml', 'Take the HTML escapes out'], ['sql', 'Escape for SQL'], ['unsql', 'Take the SQL escapes out'],
    ['units', 'Other letters as \\u0000'], ['ununits', '\\u0000 as letters'], ['accents', 'Letters without their accents'], ['NFC', 'Unicode NFC'], ['NFD', 'Unicode NFD'], ['NFKC', 'Unicode NFKC'], ['NFKD', 'Unicode NFKD']]),
  ...set('Encode', 'line', [['url', 'To a web address'], ['unurl', 'From a web address'], ['base64', 'To Base64'], ['unbase64', 'From Base64'], ['hex', 'To hex'], ['unhex', 'From hex'], ['md5', 'MD5'], ['sha1', 'SHA-1'], ['sha256', 'SHA-256'], ['sha512', 'SHA-512'], ['sha3256', 'SHA3-256'], ['sha3512', 'SHA3-512'],
    ['iso', 'Milliseconds to a date'], ['epoch', 'A date to milliseconds']]),
  ...set('Numbers', 'line', [['more', 'Every number one up'], ['less', 'Every number one down'], ['moreafter', 'Again below, one up', 'line', undefined, 'more'], ['lessafter', 'Again below, one down', 'line', undefined, 'less'], ['sequence', 'Count on from the first'], ['twins', 'Count on where one comes twice']]),
  ...set('Sort', 'lines', [['sort', 'A to Z'], ['sortback', 'Z to A'], ['sortcase', 'A to Z, capitals first'], ['sortcaseback', 'Z to A, capitals last'], ['short', 'Shortest first'], ['long', 'Longest first'], ['sorthex', 'As hex numbers'], ['sortdeep', 'With what is set in under each'],
    ['sorttokens', 'The parts of a line', 'line', ['What stands between the parts', ',']], ['sortjson', 'JSON by its names', 'file'], ['turn', 'The other way round'], ['mix', 'Mixed up'], ['mixletters', 'Letters mixed up', 'name']]),
  ...set('Line up', 'lines', [['line up', 'The carets, one under the other', 'line'], ['columns', 'In columns', 'lines', ['What stands between the columns', '=']], ['left', 'To the left'], ['centre', 'In the middle'], ['right', 'To the right']]),
  ...set('Lines and spaces', 'lines', [['keep', 'Keep the lines that have…', 'lines', ['Keep the lines that have (a word or a pattern)', '']], ['leave', 'Leave out the lines that have…', 'lines', ['Leave out the lines that have (a word or a pattern)', '']], ['part', 'The lines that have… first', 'lines', ['First the lines that have (a word or a pattern)', '']],
    ['once', 'Each line once'], ['twice', 'Only lines that come twice'], ['trim', 'No spaces at either end'], ['trimend', 'No spaces at the end', 'file'], ['trimstart', 'No spaces at the start'], ['onespace', 'One space for many'], ['nospace', 'No spaces'], ['full', 'No empty lines'], ['oneempty', 'One empty line for many', 'file'], ['oneline', 'All on one line'], ['minify', 'JSON made small', 'file']]),
  ...set('Other', 'name', [['backwards', 'Letters backwards'], ['swap', 'Swap what is picked', 'line'], ['swapwords', 'Swap two words', 'line'], ['slashes', '/ for \\, \\ for /', 'line']]),
];

let kernel: Promise<typeof import('../../wasm/words/clay_text.js')> | null = null;
const load = (): NonNullable<typeof kernel> => kernel ??= import('../../wasm/words/clay_text.js').then(async (k) => { await k.default(); return k; }).catch((e: unknown) => { kernel = null; throw e; });
const FORMS = new Set(['NFC', 'NFD', 'NFKC', 'NFKD']);

function rangesOf(v: EditorView, on: On): SelectionRange[] | string {
  const s = v.state, l = s.selection.ranges, d = s.doc;
  if (on === 'lines' || on === 'file') {
    if (l.every((r) => r.empty)) return on === 'file' ? [EditorSelection.range(0, d.length)] : 'Pick the lines first';
    const out: { from: number; to: number }[] = [];
    // (picked to the start of a line: that line is not in it)
    for (const r of l) { const a = d.lineAt(r.from), e = d.lineAt(r.to), b = e.from === r.to && e.number > a.number ? d.line(e.number - 1) : e, was = out[out.length - 1]; if (was && a.from <= was.to + 1) was.to = Math.max(was.to, b.to); else out.push({ from: a.from, to: b.to }); }
    return out.map((r) => EditorSelection.range(r.from, r.to));
  }
  const out: SelectionRange[] = [];
  for (const r of l) {
    let n = r;
    if (r.empty && on === 'name') n = s.wordAt(r.head) ?? r;
    else if (r.empty) { const x = d.lineAt(r.head), pad = /^\s*/.exec(x.text)![0].length; n = EditorSelection.range(x.from + pad, x.from + x.text.trimEnd().length < x.from + pad ? x.from + pad : x.from + x.text.trimEnd().length); }
    if (!out.length || n.from > out[out.length - 1].to || (n.from === n.to && n.from >= out[out.length - 1].to)) out.push(n);
  }
  return out;
}
/** done to what is picked, and left picked; what there is to say where it cannot be */
export async function turned(v: EditorView, w: Way, arg = ''): Promise<string> {
  const state = v.state, d = state.doc;
  let changes: ChangeSpec[], l: SelectionRange[], out: string[];
  if (w.id === 'line up') {
    l = [...state.selection.ranges];
    if (new Set(l.map((r) => d.lineAt(r.from).number)).size < 2) return 'Put a caret on two lines or more first';
    out = (await load()).change(w.id, l.map((r) => d.sliceString(d.lineAt(r.from).from, r.from)), '');
    if (v.state !== state) return '';
    changes = l.map((r, i) => ({ from: r.from, insert: out[i] }));
    v.dispatch({ changes, userEvent: 'input', scrollIntoView: true }); v.focus();
    return '';
  }
  const at = rangesOf(v, w.on);
  if (typeof at === 'string') return at;
  l = at;
  const parts = l.map((r) => d.sliceString(r.from, r.to));
  if (parts.every((p) => !p)) return 'There is nothing there to change';
  try {
    if (w.id === 'keep' || w.id === 'leave' || w.id === 'part') {
      if (!arg) return '';
      const p = new RegExp(arg, 'iu'), yes = (x: string): boolean => p.test(x), no = (x: string): boolean => !p.test(x);
      out = parts.map((t) => { const x = t.split('\n'); return (w.id === 'keep' ? x.filter(yes) : w.id === 'leave' ? x.filter(no) : [...x.filter(yes), '', ...x.filter(no)]).join('\n'); });
    } else if (FORMS.has(w.id)) out = parts.map((p) => p.normalize(w.id));
    else if (w.id === 'accents') out = parts.map((p) => p.normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC'));
    else out = (await load()).change(w.after ?? w.id, parts, w.id.startsWith('mix') ? String(Math.random()) : arg);
  } catch (e) { return e instanceof SyntaxError ? 'That pattern cannot be read' : typeof e === 'string' ? e : 'It could not be done'; }
  // (typed in while it was fetched: what was picked is not there any more)
  if (v.state !== state) return '';
  if (w.after) {
    // (a line goes under itself as it is set in; a piece of one goes after it)
    const rows = l.map((r, i) => { const x = d.lineAt(r.from), own = state.selection.ranges.some((q) => q.empty && d.lineAt(q.head).number === x.number); return own ? { from: x.to, insert: `\n${/^\s*/.exec(x.text)![0]}${out[i]}` } : { from: r.to, insert: out[i] }; });
    const c = state.changes(rows);
    v.dispatch({ changes: c, selection: EditorSelection.create(rows.map((r, i) => { const end = c.mapPos(r.from, 1); return EditorSelection.range(end - out[i].length, end); })), userEvent: 'input', scrollIntoView: true });
  } else {
    const c = state.changes(l.map((r, i) => ({ from: r.from, to: r.to, insert: out[i] })));
    v.dispatch({ changes: c, selection: EditorSelection.create(l.map((r, i) => { const a = c.mapPos(r.from, -1); return EditorSelection.range(a, a + out[i].length); })), userEvent: 'input', scrollIntoView: true });
  }
  v.focus();
  return '';
}
