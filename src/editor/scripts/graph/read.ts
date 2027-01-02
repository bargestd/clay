// A script's code as a graph (./kinds.ts), from the tree CodeMirror's own parser makes of it (../../code/reads.ts). All of it is drawn: what is not
// one of the nodes is a node of code, as it is written. Nothing is run.
import { treeOf } from '../../code/reads';
import { KINDS, OWN, wordsOf, type Kind, type Was, type SNode, type Sketch } from './kinds';
import { writer, type Own, type Spot } from './write';

type Node = ReturnType<typeof treeOf>['topNode'];
export interface Read extends Sketch { text: string; of: Own[]; /** the props it has, by name */ props: string[]; /** it does not read as JavaScript: where */ odd: number }
const ON: Record<string, string> = { onGame: 'game', onArea: 'area', onBlock: 'block', clouds: 'clouds' };
const PATH = /^(this|[A-Za-z_$][\w$]*)(\.[A-Za-z_$][\w$]*)*$/;
const isNote = (n: Node): boolean => n.name === 'LineComment' || n.name === 'BlockComment';
const kids = (n: Node | null): Node[] => { const l: Node[] = []; for (let c = n?.firstChild ?? null; c; c = c.nextSibling) if (!isNote(c)) l.push(c); return l; };

export function read(text: string): Read {
  const tree = treeOf(text), cut = (n: Node): string => text.slice(n.from, n.to), nodes: SNode[] = [], wires: Sketch['wires'] = [], of: Own[] = [], props: string[] = [];
  let odd = -1, n0 = 0; tree.iterate({ enter(n) { if (n.type.isError && odd < 0) odd = n.from; } });
  if (odd >= 0) return { text, nodes, wires, of, props, odd };
  const add = (type: string, val: Record<string, string> = {}, more: Partial<SNode> = {}): SNode => { const n: SNode = { id: `${type.replace(/\W/g, '')}${++n0}`, type, val, ...more }; nodes.push(n); return n; };
  const wire = (from: string, out: string, to: string, inp: string): void => void wires.push({ from, out, to, inp });
  type Env = Map<string, { id: string; out: string }>;
  const root = (s: string): string => s.slice(0, (s.indexOf('.') + s.length + 1) % (s.length + 1) || s.length), rest = (s: string): string => s.slice(root(s).length + 1);
  const ind = (at: number): number => /^ */.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0].length;
  const simple = (l: Node | null): string[] | null => { const k = l?.name === 'ParamList' ? kids(l).filter((x) => !['(', ')', ','].includes(x.name)) : []; return k.every((x) => x.name === 'VariableDefinition') ? k.map(cut) : null; };

  // where in the text each thing given to a node stands, and each piece that hangs on it: told to the node with its own text
  const pins = new Map<string, Record<string, [number, number]>>(), runs = new Map<string, Was['runs']>(), starts = new Map<string, number>();
  const had = (n: SNode, from: number, to: number, at: number, more = ''): void => {
    const rel = ([a, b]: [number, number]): [number, number] => [a - from, b - from]; starts.set(n.id, from);
    n.was = { text: text.slice(from, to) + more, at, now: '', words: wordsOf(n), pins: Object.fromEntries(Object.entries(pins.get(n.id) ?? {}).map(([k, v]) => [k, rel(v)])), runs: Object.fromEntries(Object.entries(runs.get(n.id) ?? {}).map(([k, v]) => [k, { ...v, at: rel(v.at) }])) };
  };
  /** into an input: what is written on the node where it is a plain value, else a wire */
  const put = (e: Node, to: SNode, inp: string, env: Env): void => {
    pins.set(to.id, { ...pins.get(to.id), [inp]: [e.from, e.to] }); const out = e;
    while (e.name === 'ParenthesizedExpression') e = kids(e)[1];
    const t = cut(e);
    // (and a plain name of its own, this.props.speed: a box for each would be most of the graph)
    if (['Number', 'String', 'BooleanLiteral'].includes(e.name) || OWN.test(t) || (e.name === 'UnaryExpression' && /^-[\d.]+$/.test(t))) { to.val[inp] = t; return; }
    const v = e.name === 'VariableName' ? env.get(t) : undefined;
    if (v) { wire(v.id, v.out, to.id, inp); return; }
    const n = value(e, env); had(n, e.from, e.to, ind(e.from)); if (out !== e && e.name !== 'ParenthesizedExpression') pins.get(to.id)![inp] = [out.from, out.to]; wire(n.id, 'value', to.id, inp);
  };
  /** what a call is given: null, where one is a function or spread out */
  const given = (c: Node): Node[] => kids(c.getChild('ArgList')).filter((x) => !['(', ')', ','].includes(x.name));
  const plain = (l: Node[]): boolean => l.length <= 4 && l.every((a) => !['ArrowFunction', 'FunctionExpression', 'Spread', 'ObjectExpression'].includes(a.name));
  const fit = (k: Kind, l: Node[]): boolean => {
    const a = k.call!.args; if (l.length > a.length) return false;
    return a.every((p, i) => {
      const x = l[i]; if (typeof p === 'string') return x ? plain([x]) : !!k.ins.find((q) => q.name === p)?.maybe;
      if ('is' in p) return x?.name === 'String' && cut(x).slice(1, -1) === p.is;
      if ('run' in p) return x?.name === 'ArrowFunction' && !x.getChild('async') && simple(x.getChild('ParamList')) !== null;
      return !x || (x.name === 'ObjectExpression' && x.getChildren('Property').every((q) => q.getChild(':') && p.with.includes(cut(q.firstChild!)) && plain([q.lastChild!])) && !x.getChild('Spread'));
    });
  };
  const fill = (k: Kind, n: SNode, l: Node[], env: Env): void => k.call!.args.forEach((p, i) => {
    const x = l[i]; if (!x || (typeof p !== 'string' && 'is' in p)) return;
    if (typeof p === 'string') put(x, n, p, env);
    else if ('with' in p) { for (const q of x.getChildren('Property')) put(q.lastChild!, n, cut(q.firstChild!), env); }
    else {
      const g = simple(x.getChild('ParamList'))!, e = new Map(env), b = x.lastChild!; n.gives = g; for (const s of g) e.set(s, { id: n.id, out: s });
      if (b.name === 'Block') body(b, n.id, p.run, e); else steps([b], n.id, p.run, e, [b.from, b.to], 'bare');
    }
  });
  /** a call as one of the rows, or by its name; `as`: done, or for what it gives */
  const call = (c: Node, as: 'do' | 'value', env: Env): SNode | null => {
    const f = c.firstChild!, what = cut(f), l = given(c); if (!kids(c).some((x) => x.name === 'ArgList')) return null;
    for (const k of KINDS) {
      if (!k.call || k.as !== as || !fit(k, l)) continue;
      const part = k.call.what.startsWith('$of.') ? k.call.what.slice(4) : '';
      if (part ? f.name !== 'MemberExpression' || cut(f.lastChild!) !== part || !kids(f).some((x) => x.name === '.') : k.call.what !== what) continue;
      const n = add(k.type); if (part) put(f.firstChild!, n, 'of', env); fill(k, n, l, env); return n;
    }
    if (!plain(l)) return null;
    const four = (n: SNode): SNode => { l.forEach((x, i) => put(x, n, 'abcd'[i], env)); return n; };
    if (PATH.test(what)) { const v = env.get(root(what)); if (!v || !rest(what)) return v ? null : four(add(as === 'do' ? 'call' : 'got', { what })); const m = rest(what), n = add(as === 'do' ? 'callof' : 'gotof', { what: m }); wire(v.id, v.out, n.id, 'of'); return four(n); }
    if (f.name === 'MemberExpression' && f.lastChild!.name === 'PropertyName' && kids(f)[1].name === '.') { const n = add(as === 'do' ? 'callof' : 'gotof', { what: cut(f.lastChild!) }); put(f.firstChild!, n, 'of', env); return four(n); }
    return null;
  };
  function value(e: Node, env: Env): SNode {
    const t = cut(e), k = kids(e);
    if (e.name === 'BinaryExpression') { const o = cut(k[1]), type = ['+', '-', '*', '/', '%'].includes(o) ? 'maths' : ['===', '!==', '==', '!=', '>', '<', '>=', '<='].includes(o) ? 'compare' : ['&&', '||'].includes(o) ? 'logic' : ''; if (type) { const n = add(type, { how: o }); put(k[0], n, 'a', env); put(k[2], n, 'b', env); return n; } }
    if (e.name === 'UnaryExpression' && (cut(k[0]) === '!' || cut(k[0]) === '-')) { const n = add(cut(k[0]) === '!' ? 'not' : 'minus'); put(k[1], n, 'a', env); return n; }
    if (e.name === 'ConditionalExpression') { const n = add('pick'); put(k[0], n, 'is', env); put(k[2], n, 'a', env); put(k[4], n, 'b', env); return n; }
    if (e.name === 'CallExpression') { const n = call(e, 'value', env); if (n) return n; }
    if (e.name === 'MemberExpression' && PATH.test(t)) { const v = env.get(root(t)); if (v) { const n = add('part', { part: rest(t) }); wire(v.id, v.out, n.id, 'of'); return n; } }
    if (e.name === 'TemplateString' && k.length < 10 && !/\{\d\}/.test(t)) {
      let s = '', at = e.from + 1; const l: Node[] = []; for (const i of k.filter((x) => x.name === 'Interpolation')) { l.push(kids(i)[1]); s += `${text.slice(at, i.from)}{${l.length}}`; at = i.to; }
      const n = add('join', { text: s + text.slice(at, e.to - 1) }); l.forEach((x, i) => put(x, n, String(i + 1), env)); return n;
    }
    return add('val', { text: t });
  }

  const arm = (b: Node, from: string, out: string, env: Env): void => (b.name === 'Block' ? body(b, from, out, new Map(env)) : steps([b], from, out, new Map(env), [b.from, b.to], 'line'));
  const target = (e: Node, how: string, to: Node | string, env: Env): SNode | null => {
    const t = cut(e); let n: SNode;
    if (PATH.test(t)) { const v = env.get(root(t)); if (v && rest(t)) { n = add('put', { part: rest(t), how }); wire(v.id, v.out, n.id, 'of'); } else n = add('set', { what: t, how }); } else return null;
    if (typeof to === 'string') n.val.value = to; else put(to, n, 'value', env);
    return n;
  };
  /** a line of code as a node; null: as it is written */
  function step(s: Node, env: Env): SNode | null {
    const k = kids(s);
    if (s.name === 'ExpressionStatement') return step(k[0], env);
    if (s.name === 'CallExpression') return call(s, 'do', env);
    if (s.name === 'AssignmentExpression') { const how = cut(k[1]); return ['=', '+=', '-=', '*=', '/='].includes(how) ? target(k[0], how, k[2], env) : null; }
    if (s.name === 'PostfixExpression' && /^(\+\+|--)$/.test(cut(k[1]))) return target(k[0], `${cut(k[1])[0]}=`, '1', env);
    if (s.name === 'VariableDeclaration') {
      const v = k.filter((x) => x.name !== ';'); if (v.length !== 4 || v[1].name !== 'VariableDefinition' || !/^(const|let)$/.test(v[0].name)) return null;
      const n = add('keep', { name: cut(v[1]), how: v[0].name }); put(v[3], n, 'value', env); env.set(cut(v[1]), { id: n.id, out: 'value' }); return n;
    }
    if (s.name === 'ReturnStatement' && k.every((x) => x.name === 'return' || x.name === ';')) return add('end');
    if (s.name === 'IfStatement') { const n = add('if'); put(kids(k[1])[1], n, 'is', env); arm(k[2], n.id, 'yes', env); if (k[4]) arm(k[4], n.id, 'no', env); return n; }
    if (s.name === 'ForStatement') {
      const f = s.getChild('ForOfSpec'), v = f && kids(f); if (!v || s.getChild('await') || v[1].name !== 'const' || v[2].name !== 'VariableDefinition') return null;
      const n = add('each', { name: cut(v[2]) }); put(v[4], n, 'list', env); const e = new Map(env); e.set(cut(v[2]), { id: n.id, out: 'one' }); arm(s.lastChild!, n.id, 'each', e); return n;
    }
    return null;
  }
  const body = (b: Node, from: string, out: string, env: Env): void => { const l: Node[] = []; for (let c = b.firstChild; c; c = c.nextSibling) if (c.name !== '{' && c.name !== '}' && !(c.name === ';' || c.name === 'EmptyStatement')) l.push(c); steps(l, from, out, env, [b.from + 1, b.to - 1], 'block'); };
  /** lines one after another, hung on a way out */
  function steps(l: readonly Node[], from: string, out: string, env: Env, span: [number, number], how: 'block' | 'line' | 'bare'): void {
    const mine: string[] = [];
    let last: SNode | null = null, doc: string[] = [], gap = false, end = -1; const at = { from, out };
    const hang = (n: SNode): void => { if (gap) n.gap = true; if (doc.length) n.doc = doc.join('\n'); doc = []; gap = false; wire(at.from, at.out, n.id, 'in'); mine.push(n.id); at.from = n.id; at.out = 'then'; last = n; };
    const left = (c: Node): string => cut(c).replace(new RegExp(`\\n {0,${ind(c.from)}}`, 'g'), '\n');
    for (const c of l) {
      const open = end >= 0 && /\n\s*\n/.test(text.slice(end, c.from));
      if (isNote(c)) { if (last && !doc.length && !text.slice(end, c.from).includes('\n')) { (last as SNode).tail = cut(c); end = c.to; continue; } if (!doc.length) gap = open; doc.push(left(c)); end = c.to; continue; }
      if (!doc.length) gap = open;
      const mark = nodes.length, marked = wires.length, e2 = new Map(env); let n = step(c, env);
      if (!n) { nodes.length = mark; wires.length = marked; env.clear(); for (const [a, b] of e2) env.set(a, b); n = add('code', { text: left(c) }); for (const d of c.name === 'VariableDeclaration' ? c.getChildren('VariableDefinition') : []) env.delete(cut(d)); }
      had(n, c.from, c.to, ind(c.from), how === 'bare' ? ';' : '');
      hang(n); end = c.to;
      if (n.type === 'end') at.out = 'never';
    }
    if (doc.length) { const t = doc.join('\n'); doc = []; hang(add('code', { text: t })); }
    for (const id of mine) { const w = nodes.find((x) => x.id === id)?.was; if (w) w.pins['@'] = [starts.get(id)! - span[0], 0]; }
    runs.set(from, { ...runs.get(from), [out]: { at: span, ids: mine, how } });
  }

  const spot = (m: Node, i: number): Spot | null => {
    const name = m.getChild('PropertyDefinition'), f = m.name === 'Property' && m.getChild(':') ? m.lastChild! : m, b = f.getChild('Block');
    if (!name || !b || m.getChild('static') || m.getChild('get') || m.getChild('set')) return null;
    const gives = simple(f.getChild('ParamList')) ?? [], k = of[i].spots.length, n = add('event', { name: cut(name) }, { on: i, spot: k, gives });
    body(b, n.id, 'then', new Map(gives.map((g) => [g, { id: n.id, out: g }])));
    return { from: m.from, to: m.to, name: [name.from, name.to], body: [b.from + 1, b.to - 1], at: ind(m.from) + 2, gives, was: '' };
  };
  const take = (b: Node, name: string, on: string, members: Node[]): void => {
    const last = b.lastChild!.prevSibling!; let end = last.to; if (isNote(last) || last.name === '{') end = last.to;
    const o: Own = { name, on, spots: [], end, comma: on !== 'thing' && last.name !== '{' && last.name !== ',', at: members.length ? ind(members[0].from) : ind(b.from) + 2 }, i = of.push(o) - 1;
    for (const m of members) {
      const p = m.getChild('PropertyDefinition'); if (p && cut(p) === 'props') for (const q of m.getChild('ObjectExpression')?.getChildren('Property') ?? []) { const d = q.getChild('PropertyDefinition'); if (d) props.push(cut(d)); }
      const s = spot(m, i); if (s) o.spots.push(s);
    }
  };
  for (const x of tree.topNode.getChildren('ExportDeclaration')) {
    if (x.getChild('default')) {
      const by = x.getChild('VariableName'), c = x.getChild('ClassDeclaration') ?? x.getChild('ClassExpression') ?? (by && tree.topNode.getChildren('ClassDeclaration').find((k) => cut(k.getChild('VariableDefinition')!) === cut(by))), b = c?.getChild('ClassBody');
      if (b) take(b, '', 'thing', [...b.getChildren('MethodDeclaration'), ...b.getChildren('PropertyDeclaration')].sort((p, q) => p.from - q.from));
      continue;
    }
    const v = x.getChild('VariableDeclaration'), c = v?.getChild('CallExpression'), f = c && ON[cut(c.firstChild!)], o = c?.getChild('ArgList')?.getChild('ObjectExpression');
    if (f && o) take(o, cut(v!.getChild('VariableDefinition')!), f, o.getChildren('Property'));
  }
  // what each would be written as: held to, for what is not changed to keep its own text (./write.ts)
  const g: Sketch = { nodes, wires }, w = writer(g, false), env = scopes(g);
  for (const n of nodes) if (n.was) n.was.now = KINDS.find((k) => k.type === n.type)!.as === 'value' ? w.value(n, env)[0] : w.step(n, env, '');
  for (const n of nodes) if (n.type === 'event') { const s = of[n.on!].spots[n.spot!]; s.was = w.body(n, s.gives, ''); }
  return { text, nodes, wires, of, props, odd };
}
/** every name there is: as it is read, they are all known where they are used */
const scopes = (_: Sketch): Map<string, string> => new Map();
