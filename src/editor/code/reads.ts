// What Clay looks up in a script in JavaScript, in the tree CodeMirror's own parser makes of it (no parser of ours): where a script sets what
// it holds, what those start as, where its loops are and which files it takes in. Asked for by the values beside the code (./live.ts), by
// what a saved script goes on with (../scripts/keep.ts) and by the guard against a loop that never ends (../scripts/guard.ts).
import { javascriptLanguage } from '@codemirror/lang-javascript';

type Tree = ReturnType<typeof javascriptLanguage.parser.parse>;
type Node = Tree['topNode'];
export const treeOf = (text: string): Tree => javascriptLanguage.parser.parse(text);
/** a text as it can be asked for pieces: a string's, or a document's in CodeMirror */
export type Cut = (from: number, to: number) => string;
const cutOf = (text: string): Cut => (a, b) => text.slice(a, b);

/** the body of the script itself: its class's, or for a block the object of that name */
export function bodyOf(tree: Tree, cut: Cut, name?: string): Node | null {
  const named = (n: Node): string => { const d = n.getChild('VariableDefinition'); return d ? cut(d.from, d.to) : ''; };
  for (const x of tree.topNode.getChildren('ExportDeclaration')) {
    if (name) { const v = x.getChild('VariableDeclaration'); if (v && named(v) === name) return v.getChild('CallExpression')?.getChild('ArgList')?.getChild('ObjectExpression') ?? null; continue; }
    if (!x.getChild('default')) continue;
    const c = x.getChild('ClassDeclaration') ?? x.getChild('ClassExpression'), by = x.getChild('VariableName');
    if (c) return c.getChild('ClassBody');
    // (export default Door, with the class further up)
    if (by) return tree.topNode.getChildren('ClassDeclaration').find((k) => named(k) === cut(by.from, by.to))?.getChild('ClassBody') ?? null;
  }
  return null;
}
const WRAP = new Set(['FunctionExpression', 'FunctionDeclaration', 'MethodDeclaration', 'PropertyDeclaration', 'StaticBlock']);
/** the script's own method (or field) this stands in, if `this` there is the script; and whether that is only once it is called back */
function mineIn(n: Node, body: Node): { in: Node; later: boolean } | null {
  let later = false;
  for (let p = n.parent; p; p = p.parent) {
    if (p.name === 'ArrowFunction') later = true;
    const method = p.name === 'Property' && !!p.getChild('ParamList');
    if (!method && !WRAP.has(p.name)) continue;
    const at = p.parent, same = (x: Node | null): boolean => !!x && x.from === body.from && x.to === body.to && x.name === body.name;
    if (same(at)) return { in: p, later };
    return at?.name === 'Property' && same(at.parent) ? { in: at, later } : null;
  }
  return null;
}
/** this.thing.turn: thing, turn. What is picked by something worked out (this.list[i]) is the list */
function pathIn(n: Node, cut: Cut): string[] | null {
  const up: Node[] = [];
  for (; n.name === 'MemberExpression'; n = n.firstChild!) up.push(n.lastChild!);
  if (n.name !== 'this') return null;
  const out: string[] = [];
  for (const by of up.reverse()) { if (by.name !== 'PropertyName') return by.name === ']' && out.length ? out : null; out.push(cut(by.from, by.to)); }
  return out.length ? out : null;
}
export interface Put { /** where it is set ends */ at: number; path: string[]; /** what it is set to */ to: Node | null; in: Node; later: boolean }
/** where between two places the script sets something of its own */
export function putsIn(tree: Tree, cut: Cut, body: Node, from: number, to: number): Put[] {
  const out: Put[] = [];
  tree.iterate({ from: Math.max(from, body.from), to: Math.min(to, body.to), enter(r) {
    const k = r.name;
    if (k === 'PropertyDeclaration') {
      const n = r.node, d = n.getChild('PropertyDefinition');
      if (d && !n.getChild('static') && n.parent!.from === body.from && n.getChild('Equals')) { const e = n.lastChild!; out.push({ at: n.to, path: [cut(d.from, d.to)], to: e.name === ';' ? e.prevSibling : e, in: n, later: false }); }
    } else if (k === 'AssignmentExpression' || k === 'PostfixExpression' || k === 'UnaryExpression') {
      const n = r.node, one = k === 'UnaryExpression' ? n.lastChild! : n.firstChild!, op = k === 'AssignmentExpression' ? one.nextSibling : n.getChild('ArithOp');
      if (!op || (k !== 'AssignmentExpression' && !/^(\+\+|--)$/.test(cut(op.from, op.to)))) return;
      const path = pathIn(one, cut), mine = path && mineIn(n, body);
      if (path && mine) out.push({ at: n.to, path, to: op.name === 'Equals' ? n.lastChild : null, ...mine });
    }
  } });
  return out;
}

/** what each of a script's own fields starts as, as it is written: in the class, and as start() runs. What stands at the top of the file by a
 *  name (const SPEED = 3) counts as written there */
export function startsOf(text: string, name?: string): Map<string, string> {
  const tree = treeOf(text), cut = cutOf(text), body = bodyOf(tree, cut, name), out = new Map<string, string>(), top = new Map<string, Node>();
  if (!body) return out;
  for (let n = tree.topNode.firstChild; n; n = n.nextSibling) {
    const v = n.name === 'VariableDeclaration' ? n : n.getChild('VariableDeclaration');
    for (let d = v?.firstChild; d; d = d.nextSibling) if (d.name === 'VariableDefinition' && d.nextSibling?.name === 'Equals' && d.nextSibling.nextSibling) top.set(cut(d.from, d.to), d.nextSibling.nextSibling);
  }
  const said = (n: Node, been: Set<string>): string => {
    let s = cut(n.from, n.to);
    n.cursor().iterate((c) => { if (c.name !== 'VariableName') return; const w = cut(c.from, c.to), t = top.get(w); if (t && !been.has(w)) { been.add(w); s += `\n${w}: ${said(t, been)}`; } });
    return s;
  };
  const first = name ? ['load'] : ['start', 'constructor'];
  for (const p of putsIn(tree, cut, body, 0, text.length)) {
    const d = p.in.getChild('PropertyDefinition');
    if (p.path.length !== 1 || p.later || !p.to || (p.in.name !== 'PropertyDeclaration' && !(d && first.includes(cut(d.from, d.to))))) continue;
    out.set(p.path[0], `${out.get(p.path[0]) ?? ''}${said(p.to, new Set())}\n`);
  }
  return out;
}

/** the files beside it a script takes in; null: it takes some in by a name worked out as it runs, or asks for its own address */
export function takesIn(text: string): { from: number; to: number; file: string }[] | null {
  const out: { from: number; to: number; file: string }[] = []; let odd = false;
  treeOf(text).iterate({ enter(n) {
    if (n.name === 'ImportMeta') odd = true;
    if (n.name !== 'ImportDeclaration' && n.name !== 'ExportDeclaration' && n.name !== 'DynamicImport') return;
    const s = n.node.getChild('String');
    if (!s) { if (n.name === 'DynamicImport') odd = true; return; }
    const file = text.slice(s.from + 1, s.to - 1);
    if (/^(\.{0,2}\/|https?:)/.test(file)) out.push({ from: s.from, to: s.to, file });
  } });
  return odd ? null : out;
}
/** every loop counts its turns, and asks now and then if it has gone on for too long. No line is moved, so that a mistake is still said at its own */
export function guarded(text: string, other: (file: string) => string): string {
  const put: { at: number; to: number; text: string }[] = [], ask = 'if(!(++$k&255))$clay();';
  for (const t of takesIn(text) ?? []) put.push({ at: t.from, to: t.to, text: JSON.stringify(other(t.file)) });
  treeOf(text).iterate({ enter(r) {
    if (r.name !== 'ForStatement' && r.name !== 'WhileStatement' && r.name !== 'DoStatement') return;
    const n = r.node, body = r.name === 'DoStatement' ? n.firstChild!.nextSibling : n.lastChild;
    // (half written: no body yet)
    if (!body || n.getChild('⚠') || /Spec$|^ParenthesizedExpression$/.test(body.name)) return;
    let out = n; while (out.parent?.name === 'LabeledStatement') out = out.parent;
    put.push({ at: out.from, to: out.from, text: '{let $k=0;' });
    if (body.name === 'Block') put.push({ at: body.from + 1, to: body.from + 1, text: ask });
    else if (body.name === ';') put.push({ at: body.from, to: body.to, text: `{${ask}}` });
    else put.push({ at: body.from, to: body.from, text: `{${ask}` }, { at: body.to, to: body.to, text: '}' });
    put.push({ at: out.to, to: out.to, text: '}' });
  } });
  let s = 'const $clay=globalThis[Symbol.for("clay.loop")];', k = 0;
  for (const p of put.map((x, i) => ({ ...x, i })).sort((a, b) => a.at - b.at || a.i - b.i)) { s += text.slice(k, p.at) + p.text; k = p.to; }
  return s + text.slice(k);
}
