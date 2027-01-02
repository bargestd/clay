// A graph as the code of its script (./kinds.ts). Only what was changed is written: a piece that would be written as it was read keeps its own text,
// with its comments and its way of setting things out, and all round the pieces (what is taken in, the props) is never touched.
import { EVENTS, insOf, KIND, nameOf, outsOf, wordsOf, type Call, type SNode, type Sketch } from './kinds';

/** the script's own place for an event: its name, and its body between the braces */
export interface Spot { from: number; to: number; name: [number, number]; body: [number, number]; /** how far its lines are set in */ at: number; gives: string[]; was: string }
/** something the file gives Clay: a class, or an onGame, onArea, onBlock */
export interface Own { name: string; on: string; spots: Spot[]; /** where another is put, and whether a comma goes before it */ end: number; comma: boolean; at: number }
export interface Wrong { node: string; text: string }

const P: Record<string, number> = { '||': 2, '&&': 3, '===': 4, '!==': 4, '==': 4, '!=': 4, '>': 5, '<': 5, '>=': 5, '<=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7 };
type Said = [text: string, strength: number];
/** `own`: with the text that was read, where that still holds */
export function writer(g: Sketch, own: boolean, wrong: Wrong[] = []) {
  /** where each line stood in the piece it was in */
  const places = new Map(g.nodes.map((n) => [n.id, n.was?.pins['@']?.[0] ?? 0]));
  const by = new Map(g.nodes.map((n) => [n.id, n])), into = new Map(g.wires.map((w) => [`${w.to}.${w.inp}`, w])), next = new Map(g.wires.map((w) => [`${w.from}.${w.out}`, w])), used = new Set<string>();
  const wrap = (s: Said, p: number): string => (s[1] < p ? `(${s[0]})` : s[0]);
  type Env = ReadonlyMap<string, string>;
  const input = (n: SNode, name: string, env: Env): Said | null => {
    const w = into.get(`${n.id}.${name}`), p = insOf(n).find((x) => x.name === name)!;
    if (!w) { const v = n.val[name] ?? (p.maybe ? '' : p.start ?? ''); if (v) return [v, /^-/.test(v) ? 8 : /^\d/.test(v) ? 9 : 10]; if (!p.maybe) wrong.push({ node: n.id, text: `"${name}" has nothing in it` }); return p.maybe ? null : ['undefined', 10]; }
    const f = by.get(w.from)!, name2 = nameOf(f, w.out);
    if (name2 === null) return value(f, env);
    if (env.get(name2) !== `${f.id}.${w.out}`) wrong.push({ node: n.id, text: `"${name2}" is not known here: it is handed on only to what comes after it, in the same piece` });
    return [name2, 10];
  };
  const must = (n: SNode, name: string, env: Env): Said => input(n, name, env) ?? ['undefined', 10];
  const going = new Set<string>(), plain = (): ReturnType<typeof writer> => writer(g, false);
  /** how strong what it is given has to be there, not to need brackets */
  const needs = (n: SNode, p: string): number => (p === 'of' ? 10 : ['maths', 'compare', 'logic'].includes(n.type) ? (P[n.val.how] ?? 1) + (p === 'b' ? 1 : 0) : n.type === 'not' || n.type === 'minus' ? 8 : n.type === 'pick' ? (p === 'is' ? 2 : 1) : 0);
  /** its own text with only what is another now put in; null: it is not that any more, and is written anew */
  function patched(n: SNode, env: Env): string | null {
    const w = n.was!, cuts: [number, number, string][] = []; if (w.words !== wordsOf(n)) return null;
    for (const p of insOf(n)) {
      if (p.t === 'run' || p.word) continue; const s = input(n, p.name, env), at = w.pins[p.name];
      if (!at) { if (s && (into.has(`${n.id}.${p.name}`) || n.val[p.name])) return null; continue; }
      if (!s) return null; const t = wrap(s, needs(n, p.name)); if (t !== w.text.slice(...at)) cuts.push([...at, t]);
    }
    const e = new Map(env); for (const x of n.gives ?? []) e.set(x, `${n.id}.${x}`); if (n.type === 'each') e.set(n.val.name, `${n.id}.one`);
    for (const p of outsOf(n)) {
      if (p.t !== 'run' || (p.name === 'then')) continue; const to = next.get(`${n.id}.${p.name}`)?.to, r = w.runs[p.name], ids: string[] = []; for (let i = to; i && ids.length < 9999; i = next.get(`${i}.then`)?.to) ids.push(i);
      if (!r) { if (to) return null; continue; }
      if (r.ids.join() === ids.join() && ids.length) {
        // (the same lines: each in its own place)
        const env2 = new Map(e); for (const id of ids) { const m = by.get(id)!; if (!m.was) return null; used.add(id); const t = lined(m, env2, ' '.repeat(m.was.at)), at = w.runs[p.name].at, from = at[0] + places.get(id)!; if (t !== m.was.text) cuts.push([from, from + (r.how === 'bare' ? m.was.text.length - 1 : m.was.text.length), r.how === 'bare' ? t.replace(/;$/, '') : t]); if (m.type === 'keep') env2.set(m.val.name, `${m.id}.value`); }
      } else if (r.how === 'block') { const ind = ' '.repeat(w.at), s = chain(to, e, `${ind}  `); cuts.push([...r.at, s ? `\n${s}\n${ind}` : '']); } else cuts.push([...r.at, block(to, e, ' '.repeat(w.at))]);
    }
    let out = '', k = 0; for (const [a, b, t] of cuts.sort((x, y) => x[0] - y[0])) { out += w.text.slice(k, a) + t; k = b; }
    return out + w.text.slice(k);
  }
  /** one line, in its own words where it has them */
  function lined(n: SNode, env: Env, ind: string): string {
    const t = own && n.was ? (plain().step(n, env, '') === n.was.now ? n.was.text : patched(n, env)) : null, d = n.was ? ind.length - n.was.at : 0;
    if (t !== null) return d ? t.replace(/\n( *)(?=\S)/g, (_, q: string) => `\n${' '.repeat(Math.max(0, q.length + d))}`) : t;
    const s = step(n, env, ind); return n.type === 'code' && ind ? s.replace(/\n(?=.)/g, `\n${ind}`) : s;
  }
  /** a value, where it is used */
  function value(n: SNode, env: Env): Said {
    used.add(n.id);
    if (going.has(n.id)) { wrong.push({ node: n.id, text: 'It is worked out from itself' }); return ['undefined', 10]; }
    going.add(n.id); const s = said(n, env); going.delete(n.id);
    return own && n.was ? [plain().value(n, env)[0] === n.was.now ? n.was.text : patched(n, env) ?? s[0], s[1]] : s;
  }
  const four = (n: SNode, env: Env): string => { const l = ['a', 'b', 'c', 'd'].map((x) => input(n, x, env)); while (l.length && !l[l.length - 1]) l.pop(); return l.map((x) => x?.[0] ?? 'undefined').join(', '); };
  function said(n: SNode, env: Env): Said {
    const v = n.val;
    switch (n.type) {
      case 'val': return [v.text || 'undefined', /^[\w$.]+$|^`[^`]*`$|^\[[^\]]*\]$/.test(v.text) ? 10 : 0];
      case 'part': return [`${wrap(must(n, 'of', env), 10)}.${v.part}`, 10];
      case 'got': return [`${v.what}(${four(n, env)})`, 10];
      case 'gotof': return [`${wrap(must(n, 'of', env), 10)}.${v.what}(${four(n, env)})`, 10];
      case 'maths': case 'compare': case 'logic': { const p = P[v.how] ?? 1; return [`${wrap(must(n, 'a', env), p)} ${v.how} ${wrap(must(n, 'b', env), p + 1)}`, p]; }
      case 'not': return [`!${wrap(must(n, 'a', env), 8)}`, 8];
      case 'minus': { const a = wrap(must(n, 'a', env), 8); return [a.startsWith('-') ? `-(${a})` : `-${a}`, 8]; }
      case 'pick': return [`${wrap(must(n, 'is', env), 2)} ? ${wrap(must(n, 'a', env), 1)} : ${wrap(must(n, 'b', env), 1)}`, 1];
      case 'join': return [`\`${(v.text ?? '').replace(/\{([1-9])\}/g, (_, x: string) => `\${${must(n, x, env)[0]}}`)}\``, 10];
      default: return [called(n, KIND.get(n.type)!.call!, env, ''), 10];
    }
  }
  function called(n: SNode, c: Call, env: Env, ind: string): string {
    const l: string[] = [];
    for (const a of c.args) {
      if (typeof a === 'string') l.push(input(n, a, env)?.[0] ?? '');
      else if ('is' in a) l.push(`'${a.is}'`);
      else if ('with' in a) { const o = a.with.flatMap((x) => { const s = input(n, x, env); return s ? [`${x}: ${s[0]}`] : []; }); l.push(o.length ? `{ ${o.join(', ')} }` : ''); }
      else { const give = n.gives ?? [], e = new Map(env); for (const x of give) e.set(x, `${n.id}.${x}`); l.push(`(${give.join(', ')}) => ${block(next.get(`${n.id}.${a.run}`)?.to, e, ind)}`); }
    }
    while (l.length && !l[l.length - 1]) l.pop();
    return `${c.what.startsWith('$of.') ? wrap(must(n, 'of', env), 10) + c.what.slice(3) : c.what}(${l.map((x) => x || 'undefined').join(', ')})`;
  }
  const block = (at: string | undefined, env: Env, ind: string): string => { const s = chain(at, env, `${ind}  `); return s ? `{\n${s}\n${ind}}` : '{}'; };
  /** one of a chain, without what is next */
  function step(n: SNode, env: Env, ind: string): string {
    const v = n.val, arm = (out: string, e: Env = env): string => block(next.get(`${n.id}.${out}`)?.to, e, ind);
    switch (n.type) {
      case 'if': { const no = next.get(`${n.id}.no`); return `if (${must(n, 'is', env)[0]}) ${arm('yes')}${no ? ` else ${arm('no')}` : ''}`; }
      case 'each': { const e = new Map(env); e.set(v.name, `${n.id}.one`); return `for (const ${v.name} of ${must(n, 'list', env)[0]}) ${arm('each', e)}`; }
      case 'end': return 'return;';
      case 'set': return `${v.what} ${v.how} ${must(n, 'value', env)[0]};`;
      case 'put': return `${wrap(must(n, 'of', env), 10)}.${v.part} ${v.how} ${must(n, 'value', env)[0]};`;
      case 'keep': return `${v.how} ${v.name} = ${must(n, 'value', env)[0]};`;
      case 'call': return `${v.what}(${four(n, env)});`;
      case 'callof': return `${wrap(must(n, 'of', env), 10)}.${v.what}(${four(n, env)});`;
      case 'code': return v.text;
      default: return `${called(n, KIND.get(n.type)!.call!, env, ind)};`;
    }
  }
  function chain(at: string | undefined, env: Env, ind: string): string {
    const out: string[] = [], e = new Map(env);
    for (let id = at; id; id = next.get(`${id}.then`)?.to) {
      const n = by.get(id)!; if (going.has(id)) { wrong.push({ node: id, text: 'It leads back to itself' }); break; } going.add(id); used.add(id);
      const s = lined(n, e, ind);
      if (n.type === 'keep') e.set(n.val.name, `${n.id}.value`);
      out.push(`${n.gap && out.length ? '\n' : ''}${n.doc ? `${n.doc.split('\n').map((l) => ind + l).join('\n')}\n` : ''}${ind}${s}${n.tail ? ` ${n.tail}` : ''}`);
    }
    for (let id = at; id && going.delete(id);) id = next.get(`${id}.then`)?.to;
    return out.join('\n');
  }
  const body = (n: SNode, gives: readonly string[], ind: string): string => { used.add(n.id); return chain(next.get(`${n.id}.then`)?.to, new Map(gives.map((g) => [g, `${n.id}.${g}`])), ind); };
  return { value, step, body, used };
}

/** the script's text with the graph as it is now. `loose`: what hangs on no event, and so is not in it */
export function write(text: string, of: readonly Own[], g: Sketch): { text: string; wrong: Wrong[]; loose: Set<string> } {
  const wrong: Wrong[] = [], w = writer(g, true, wrong), plain = writer(g, false), cuts: [number, number, string][] = [], events = g.nodes.filter((n) => n.type === 'event');
  of.forEach((o, i) => {
    const mine = events.filter((n) => n.on === i), names = new Map<string, number>();
    for (const n of mine) { names.set(n.val.name, (names.get(n.val.name) ?? 0) + 1); if (names.get(n.val.name)! > 1) wrong.push({ node: n.id, text: `There is one of the name "${n.val.name}" already` }); if (!/^[A-Za-z_$][\w$]*$/.test(n.val.name)) wrong.push({ node: n.id, text: 'A name has letters and digits, and begins with a letter' }); }
    o.spots.forEach((s, k) => {
      const n = mine.find((x) => x.spot === k);
      if (!n) { const a = text.lastIndexOf('\n', s.from - 1); let b = s.to; while (text[b] === ',' || text[b] === ' ') b++; cuts.push([text.slice(a + 1, s.from).trim() ? s.from : Math.max(a, 0), b, '']); return; }
      if (text.slice(...s.name) !== n.val.name) cuts.push([...s.name, n.val.name]);
      const now = w.body(n, s.gives, ' '.repeat(s.at));
      if (plain.body(n, s.gives, '') !== s.was) cuts.push([...s.body, now ? `\n${now}\n${' '.repeat(Math.max(0, s.at - 2))}` : '']);
    });
    const fresh = mine.filter((n) => n.spot === undefined), ind = ' '.repeat(o.at);
    if (fresh.length) cuts.push([o.end, o.end, `${o.comma ? ',' : ''}${fresh.map((n) => { const b = w.body(n, n.gives ?? [], `${ind}  `); return `\n${ind}${n.val.name}(${(n.gives ?? []).join(', ')}) {${b ? `\n${b}\n${ind}` : ''}}${o.on === 'thing' ? '' : ','}`; }).join('')}`]);
  });
  let out = '', k = 0;
  for (const [a, b, s] of cuts.sort((p, q) => p[0] - q[0] || p[1] - q[1])) { out += text.slice(k, a) + s; k = Math.max(k, b); }
  return { text: out + text.slice(k), wrong, loose: new Set(g.nodes.filter((n) => !w.used.has(n.id)).map((n) => n.id)) };
}
export const titleOf = (n: SNode, of: readonly Own[]): string => (n.type === 'event' ? EVENTS[of[n.on ?? 0]?.on]?.[n.val.name]?.[0] ?? (n.val.name ? `When ${n.val.name} is called` : 'Something of its own') : KIND.get(n.type)?.title ?? n.type);
