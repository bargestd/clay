// A graph (types.ts) to a TypeScript module that runs in the game worker (runtime.ts), after checking it.
//
// The checks are written for whoever made the graph, a person or an AI: each names the node and pin it is about,
// says what is wrong and, where there is one, how to fix it ("did you mean ...", "link it from a vehicle output").
// The code: an event node becomes a handler; the chain of exec wires from it becomes statements (a branch an if, a
// sequence statements in order, a delay a function the runtime calls later); a pure node becomes an expression wherever
// its output is used; an output of an event or exec node is kept in a slot of the module, so any later node can read
// it, as a blueprint's pins keep their last value. Vectors are objects made once (a slot or a pure node's scratch), so a
// graph allocates nothing when it runs. Every node's statements are preceded by a comment naming it, and the map says
// which lines came from which node.
import { tableOf, tables, type ColType } from '../kit/tables';
import { BY_TYPE, NODES, zero } from './nodes';
import { TUNABLES } from './tunables';
import type { Gen, GraphFile, NodeDef, NodeInst, PinDef, PinType, Value } from './types';

export interface Issue {
  level: 'error' | 'warning';
  node?: string;
  pin?: string;
  message: string;
  fix?: string;
}

export interface Compiled {
  code: string;
  /** generated line (1-based) to the node it came from */
  map: [number, string][];
  issues: Issue[];
}

interface Wire { from: string; out: string; to: string; inp: string; text: string }

const ID = /^[A-Za-z][A-Za-z0-9_]*$/;
const GRAPH_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const LINK = /^\s*([A-Za-z][A-Za-z0-9_]*)\.([A-Za-z][A-Za-z0-9_]*)\s*->\s*([A-Za-z][A-Za-z0-9_]*)\.([A-Za-z][A-Za-z0-9_]*)\s*$/;

/** edit distance, for "did you mean" */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function nearest(word: string, among: readonly string[]): string | null {
  let best: string | null = null, bd = Infinity;
  for (const w of among) { const d = distance(word.toLowerCase(), w.toLowerCase()); if (d < bd) { bd = d; best = w; } }
  return best && bd <= Math.max(2, word.length / 3) ? best : null;
}

const TS_TYPE: Record<PinType, string> = { exec: 'void', bool: 'boolean', int: 'number', float: 'number', vec3: 'V3', string: 'string', vehicle: 'number', person: 'number', enum: 'string' };

function literal(t: PinType, v: Value): string {
  if (t === 'bool') return v ? 'true' : 'false';
  if (t === 'string' || t === 'enum') return JSON.stringify(String(v));
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '0';
  return '0';
}

/** whether a value fits a pin; a message if not */
function fits(pin: PinDef, v: Value): string | null {
  switch (pin.type) {
    case 'bool': return typeof v === 'boolean' ? null : 'expects true or false';
    case 'int': return typeof v === 'number' && Number.isInteger(v) ? null : 'expects a whole number';
    case 'float': return typeof v === 'number' && Number.isFinite(v) ? null : 'expects a number';
    case 'string': return typeof v === 'string' ? null : 'expects text';
    case 'enum': return typeof v === 'string' && pin.values?.includes(v) ? null : `expects one of ${pin.values?.map((x) => `"${x}"`).join(', ')}`;
    case 'vec3': return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number') ? null : 'expects [x, y, z]';
    case 'vehicle': case 'person': return v === -1 ? null : 'takes a wire, not a constant (or -1 for none)';
    default: return 'takes a wire';
  }
}

const canFlow = (from: PinType, to: PinType) => from === to || (from === 'int' && to === 'float') || (from === 'enum' && to === 'string');

/** a node that needs no game: what may follow "When the world loads" (it runs on the page: src/game/graphLoad.ts) */
const PAGE_SAFE = (d: NodeDef): boolean => d.type !== 'flow.delay' && d.kind !== 'event'
  && ['flow', 'maths', 'logic', 'vectors', 'variables', 'values', 'debug'].includes(d.category);

const COL_PIN: Record<ColType, PinType> = { number: 'float', whole: 'int', yesno: 'bool', text: 'string', choice: 'string' };

/** `watched`: the editor's build of it, which tells every node reached and every value that goes along a wire (runtime.ts
 *  Watcher); the game that ships has the plain one */
export function compile(g: GraphFile, source = 'graph', watched = false): Compiled {
  const issues: Issue[] = [];
  const err = (message: string, node?: string, pin?: string, fix?: string) => issues.push({ level: 'error', node, pin, message, fix });
  const warn = (message: string, node?: string, pin?: string, fix?: string) => issues.push({ level: 'warning', node, pin, message, fix });
  const done = (code = ''): Compiled => ({ code, map: [], issues });

  if (!g || typeof g !== 'object') { err('a graph is a JSON object with "graph", "nodes" and "links"'); return done(); }
  if (typeof g.graph !== 'string' || !GRAPH_ID.test(g.graph)) err(`"graph" must be an id like "vehicle.enter-exit" (lower case, dots and dashes), not ${JSON.stringify(g.graph)}`);
  if (!Array.isArray(g.nodes)) { err('"nodes" must be a list'); return done(); }
  if (!Array.isArray(g.links ?? [])) { err('"links" must be a list of "node.pin -> node.pin"'); return done(); }

  // ---- variables
  const vars = new Map<string, PinType>();
  for (const [name, v] of Object.entries(g.vars ?? {})) {
    if (!ID.test(name)) { err(`variable "${name}": a name is letters, digits and _, starting with a letter`); continue; }
    if (!['bool', 'int', 'float', 'vec3', 'string', 'vehicle', 'person'].includes(v.type)) { err(`variable "${name}": type "${v.type}" is not one of bool, int, float, vec3, string, vehicle, person`); continue; }
    if (v.value !== undefined) { const m = fits({ name, type: v.type, doc: '' }, v.value); if (m) err(`variable "${name}": its value ${m}`); }
    if (v.save && (v.type === 'vehicle' || v.type === 'person')) err(`variable "${name}": a ${v.type} cannot be kept in a saved game`, undefined, undefined, 'take "save" off it, and find them again after "When a saved game is loaded"');
    vars.set(name, v.type);
  }

  // ---- nodes and their constants
  const nodes = new Map<string, { n: NodeInst; def: NodeDef }>();
  for (const n of g.nodes) {
    if (!n || typeof n.id !== 'string' || !ID.test(n.id)) { err(`a node's "id" is letters, digits and _, starting with a letter: ${JSON.stringify(n?.id)}`); continue; }
    if (nodes.has(n.id)) { err(`two nodes are called "${n.id}"`, n.id, undefined, 'give each node an id of its own'); continue; }
    const def = BY_TYPE.get(n.type);
    if (!def) {
      const near = nearest(n.type ?? '', NODES.map((d) => d.type));
      err(`unknown node type "${n.type}"`, n.id, undefined, near ? `did you mean "${near}"? (the list: docs/game/nodes.md)` : 'see docs/game/nodes.md for the node types');
      continue;
    }
    nodes.set(n.id, { n, def });
    for (const [pin, v] of Object.entries(n.in ?? {})) {
      const pd = def.inputs.find((q) => q.name === pin);
      if (!pd) {
        const near = nearest(pin, def.inputs.map((q) => q.name));
        err(`"${def.type}" has no input "${pin}"`, n.id, pin, near ? `did you mean "${near}"?` : `its inputs: ${def.inputs.filter((q) => q.type !== 'exec').map((q) => q.name).join(', ') || 'none'}`);
        continue;
      }
      if (pd.type === 'exec') { err(`"${pin}" is an exec input: it takes a wire, not a value`, n.id, pin); continue; }
      // a variable's value takes the variable's type
      const type = (def.type === 'var.set' && pin === 'value') ? vars.get(String(n.in?.name)) ?? pd.type : pd.type;
      const m = fits({ ...pd, type }, v);
      if (m) err(`input "${pin}" ${m}, not ${JSON.stringify(v)}`, n.id, pin);
    }
    // (a physics number set outside its range is kept to it by the physics: said here, where it can be put right)
    if (def.type === 'physics.set' && typeof n.in?.value === 'number') {
      const t = TUNABLES.find((x) => x.key === String(n.in?.key ?? 'veh.stopTime'));
      const v = n.in.value;
      if (t && (v < t.min || v > t.max)) warn(`${t.key} (${t.label}) goes from ${t.min} to ${t.max}${t.unit ? ` ${t.unit}` : ''}: ${v} will be kept to ${v < t.min ? t.min : t.max}`, n.id, 'value');
      else if (t?.switch && v !== 0 && v !== 1) warn(`${t.key} (${t.label}) is a switch: 0 or 1`, n.id, 'value');
    }
    if (def.type.startsWith('table.')) {
      const id = String(n.in?.table ?? ''), t = tableOf(id), row = n.in?.row;
      if (!t) {
        const near = nearest(id, tables().map((x) => x.table));
        err(`no table "${id}"`, n.id, 'table', near ? `did you mean "${near}"?` : 'make it in the editor\'s Tables window (src/game/tables)');
      } else if (def.type === 'table.get') {
        const col = String(n.in?.column ?? ''), names = t.columns.map((c) => c.name), near = nearest(col, names);
        if (!names.includes(col)) err(`table "${id}" has no column "${col}"`, n.id, 'column', near ? `did you mean "${near}"?` : `its columns: ${names.join(', ') || 'none'}`);
      }
      if (t && typeof row === 'string' && row && !t.rows.some((r) => r.id === row)) {
        const near = nearest(row, t.rows.map((r) => r.id));
        warn(`table "${id}" has no row "${row}"`, n.id, 'row', near ? `did you mean "${near}"?` : undefined);
      }
    }
    if (def.type === 'var.get' || def.type === 'var.set') {
      const name = String(n.in?.name ?? '');
      if (!vars.has(name)) {
        const near = nearest(name, [...vars.keys()]);
        err(`no variable "${name}"`, n.id, 'name', near ? `did you mean "${near}"?` : `declare it in the graph's "vars", e.g. "vars": { "${name || 'count'}": { "type": "float", "value": 0 } }`);
      }
    }
  }

  // the type of a pin, a variable's node taking the variable's
  const typeOf = (id: string, pin: PinDef): PinType => {
    const nd = nodes.get(id);
    if (nd && ((nd.def.type === 'var.get' && pin.name === 'value') || (nd.def.type === 'var.set' && pin.name === 'value'))) return vars.get(String(nd.n.in?.name)) ?? pin.type;
    if (nd?.def.type === 'table.get' && pin.name === 'value') { const c = tableOf(String(nd.n.in?.table))?.columns.find((x) => x.name === nd.n.in?.column); if (c) return COL_PIN[c.type]; }
    return pin.type;
  };

  // ---- wires
  const wires: Wire[] = [];
  const intoData = new Map<string, Wire>();         // "to.inp" -> its one wire
  const fromExec = new Map<string, Wire>();         // "from.out" -> its one wire
  const intoExec = new Map<string, Wire[]>();
  for (const text of g.links ?? []) {
    const m = typeof text === 'string' ? LINK.exec(text) : null;
    if (!m) { err(`a link is "node.pin -> node.pin": ${JSON.stringify(text)}`); continue; }
    const [, from, out, to, inp] = m;
    const a = nodes.get(from), b = nodes.get(to);
    if (!a) { err(`link "${text}": no node "${from}"`, undefined, undefined, nearest(from, [...nodes.keys()]) ? `did you mean "${nearest(from, [...nodes.keys()])}"?` : undefined); continue; }
    if (!b) { err(`link "${text}": no node "${to}"`, undefined, undefined, nearest(to, [...nodes.keys()]) ? `did you mean "${nearest(to, [...nodes.keys()])}"?` : undefined); continue; }
    const po = a.def.outputs.find((q) => q.name === out);
    if (!po) {
      const isIn = a.def.inputs.some((q) => q.name === out);
      err(`link "${text}": "${a.def.type}" has no output "${out}"`, from, out, isIn ? `"${out}" is an input: write the link the other way round` : `its outputs: ${a.def.outputs.map((q) => q.name).join(', ') || 'none'}`);
      continue;
    }
    const pi = b.def.inputs.find((q) => q.name === inp);
    if (!pi) {
      const isOut = b.def.outputs.some((q) => q.name === inp);
      err(`link "${text}": "${b.def.type}" has no input "${inp}"`, to, inp, isOut ? `"${inp}" is an output: write the link the other way round` : `its inputs: ${b.def.inputs.map((q) => q.name).join(', ') || 'none'}`);
      continue;
    }
    if (pi.constant) { err(`input "${inp}" of "${to}" is a constant: set it in the node's "in", not with a wire`, to, inp); continue; }
    const ta = typeOf(from, po), tb = typeOf(to, pi);
    if ((ta === 'exec') !== (tb === 'exec')) { err(`link "${text}": an exec (white) wire joins exec pins only`, to, inp); continue; }
    if (ta !== 'exec' && !canFlow(ta, tb)) { err(`link "${text}": a ${ta} cannot go into a ${tb}`, to, inp, ta === 'float' && tb === 'int' ? 'round it first, or make the input a float' : undefined); continue; }
    const w = { from, out, to, inp, text };
    if (ta === 'exec') {
      const k = `${from}.${out}`;
      if (fromExec.has(k)) { err(`exec output "${k}" has two wires: an exec output goes to one place`, from, out, 'put a "flow.sequence" after it and wire its a, b, c, d'); continue; }
      fromExec.set(k, w);
      const l = intoExec.get(to) ?? [];
      l.push(w);
      intoExec.set(to, l);
    } else {
      const k = `${to}.${inp}`;
      if (intoData.has(k)) { err(`input "${k}" has two wires: an input takes one`, to, inp); continue; }
      intoData.set(k, w);
      if (nodes.get(to)?.n.in?.[inp] !== undefined) warn(`input "${k}" has both a wire and a constant: the wire wins`, to, inp, 'take the constant out of "in"');
    }
    wires.push(w);
  }

  // ---- inputs with neither wire nor constant nor default; pure cycles; nodes that never run
  for (const [id, { n, def }] of nodes) {
    for (const pin of def.inputs) {
      if (pin.type === 'exec' || pin.constant) continue;
      if (intoData.has(`${id}.${pin.name}`) || n.in?.[pin.name] !== undefined || pin.default !== undefined) continue;
      const t = typeOf(id, pin);
      const from = [...nodes].filter(([, o]) => o.def.outputs.some((q) => q.type !== 'exec' && canFlow(typeOf(o.n.id, q), t))).slice(0, 3)
        .map(([oid, o]) => `${oid}.${o.def.outputs.find((q) => q.type !== 'exec' && canFlow(typeOf(oid, q), t))!.name}`);
      err(`input "${pin.name}" (${t}) has no wire and no value`, id, pin.name,
        from.length ? `link it from a ${t} output, e.g. "${from[0]} -> ${id}.${pin.name}"` : t === 'vehicle' || t === 'person' ? `link it from a ${t} output (a "${t === 'vehicle' ? 'vehicle.nearest' : 'player.person'}" node has one)` : `set it in "in": { "${pin.name}": ${JSON.stringify(zero(t))} }`);
    }
  }
  // ---- "When the world loads" runs on the page, before and without the game (src/game/graphLoad.ts): what follows it
  // may only be what needs no game (Kobina, 12 Dec 2026: the world's values, the AC fans' speed, set from a graph)
  for (const [id, { def }] of nodes) {
    if (def.type !== 'event.load') continue;
    const seen = new Set<string>();
    const visit = (nid: string) => {
      if (seen.has(nid)) return;
      seen.add(nid);
      const nd = nodes.get(nid);
      if (!nd) return;
      if (nid !== id && !PAGE_SAFE(nd.def)) {
        err(`"${nd.def.type}" needs the game, and "When the world loads" runs on the page without it`, nid, undefined,
          'start this chain from "When the game starts" (event.start) instead, or keep to values, maths, logic, variables, branches and sequences');
      }
      for (const w of wires) {
        if (w.from === nid && nodes.get(nid)!.def.outputs.find((q) => q.name === w.out)?.type === 'exec') visit(w.to);
        if (w.to === nid && nodes.get(w.from)!.def.outputs.find((q) => q.name === w.out)?.type !== 'exec') visit(w.from);
      }
    };
    visit(id);
  }
  const visiting = new Set<string>(), clean = new Set<string>();
  const cycle = (id: string): boolean => {
    if (clean.has(id)) return false;
    if (visiting.has(id)) return true;
    visiting.add(id);
    const nd = nodes.get(id)!;
    for (const pin of nd.def.inputs) {
      const w = intoData.get(`${id}.${pin.name}`);
      if (w && nodes.get(w.from)?.def.kind === 'pure' && cycle(w.from)) return true;
    }
    visiting.delete(id);
    clean.add(id);
    return false;
  };
  for (const [id, nd] of nodes) if (nd.def.kind === 'pure' && cycle(id)) { err('these values feed back into themselves', id, undefined, 'break the loop with a variable (var.set, var.get)'); break; }
  const reached = new Set<string>();
  const reach = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const pin of nodes.get(id)!.def.outputs) { const w = fromExec.get(`${id}.${pin.name}`); if (w) reach(w.to); }
  };
  for (const [id, nd] of nodes) if (nd.def.kind === 'event') reach(id);
  for (const [id, nd] of nodes) {
    if ((nd.def.kind === 'exec' || nd.def.kind === 'flow') && !reached.has(id)) warn('this never runs: no exec wire from an event reaches it', id, undefined, `wire an exec output into "${id}.in"`);
  }
  if (![...nodes.values()].some((nd) => nd.def.kind === 'event')) warn('the graph has no event: nothing in it will ever run', undefined, undefined, 'start a chain with an event node (event.start, event.action, ...)');
  if (issues.some((i) => i.level === 'error')) return done();

  // ---------------------------------------------------------------------------------------------------- code
  const top: string[] = [];                                    // module-level declarations
  const fns: string[] = [];                                    // handlers and continuations
  const slots = new Set<string>(), states = new Set<string>(), vecs = new Set<string>(), laters = new Map<string, string>();
  const handlers: [string, string, string][] = [];
  const onChain = new Set<string>();                           // exec nodes on the chain being written (loops)

  const slotName = (id: string, pin: string) => `s_${id}_${pin}`;
  const declareSlot = (id: string, pin: PinDef) => {
    const name = slotName(id, pin.name);
    if (slots.has(name)) return name;
    slots.add(name);
    const t = typeOf(id, pin);
    top.push(t === 'vec3' ? `const ${name} = new V3();` : `let ${name}: ${TS_TYPE[t]} = ${literal(t, zero(t))};`);
    return name;
  };

  const gen = (id: string, entry = 'in'): Gen => {
    const { n, def } = nodes.get(id)!;
    const self: Gen = {
      id,
      entry,
      value: (pin) => n.in?.[pin] ?? def.inputs.find((q) => q.name === pin)?.default,
      in: (pin) => {
        const pd = def.inputs.find((q) => q.name === pin);
        if (!pd) throw new Error(`${def.type}: no input ${pin}`);
        const w = intoData.get(`${id}.${pin}`);
        if (w) {
          const src = nodes.get(w.from)!;
          const op = src.def.outputs.find((q) => q.name === w.out)!;
          const ex = src.def.kind === 'pure' ? src.def.expr!(gen(w.from), w.out) : declareSlot(w.from, op);
          return watched ? `c.see(${JSON.stringify(g.graph)}, ${JSON.stringify(`${id}.${pin}`)}, ${ex})` : ex;
        }
        const t = typeOf(id, pd);
        const v = n.in?.[pin] ?? pd.default ?? zero(t);
        if (t === 'vec3') {
          const name = `k_${id}_${pin}`;
          if (!vecs.has(name)) { vecs.add(name); const a = v as [number, number, number]; top.push(`const ${name} = new V3(${a[0]}, ${a[1]}, ${a[2]});`); }
          return name;
        }
        return literal(t, v);
      },
      out: (pin) => declareSlot(id, def.outputs.find((q) => q.name === pin)!),
      then: (pin = 'then') => {
        const w = fromExec.get(`${id}.${pin}`);
        return w ? emit(w.to, w.inp) : '';
      },
      later: (pin, before = '') => {
        const key = `${id}.${pin}`;
        let name = laters.get(key);
        if (!name) {
          name = `k_${id}_${pin}`;
          laters.set(key, name);
          const body = before + self.then(pin);
          fns.push(`function ${name}(c: Ctx): void {\n${body}}`);
        }
        return name;
      },
      state: (name, init) => {
        const s = `st_${id}_${name}`;
        if (!states.has(s)) { states.add(s); top.push(`let ${s} = ${init};`); }
        return s;
      },
      vec: (name) => {
        const s = `t_${id}_${name}`;
        if (!vecs.has(s)) { vecs.add(s); top.push(`const ${s} = new V3();`); }
        return s;
      },
    };
    return self;
  };

  /** a node's statements, entered by exec input `entry` */
  const emit = (id: string, entry: string): string => {
    const key = `${id}:${entry}`;
    if (onChain.has(key)) { err('an exec wire leads back to a node already running: graphs have no loops yet', id); return ''; }
    onChain.add(key);
    const { def } = nodes.get(id)!;
    const body = def.emit ? def.emit(gen(id, entry)) : '';
    onChain.delete(key);
    return `// node:${id} (${def.type})\n${watched ? `c.at(${JSON.stringify(g.graph)}, ${JSON.stringify(id)});\n` : ''}${body}`;
  };

  for (const n of g.nodes) {
    const nd = nodes.get(n.id);
    if (!nd || nd.def.kind !== 'event') continue;
    const def = nd.def, ev = def.event!;
    const params: string[] = [], pro: string[] = [];
    let a = 0;
    for (const name of ev.args) {
      const pin = def.outputs.find((q) => q.name === name)!;
      const used = wires.some((w) => w.from === n.id && w.out === name);
      if (pin.type === 'vec3') {
        const ps = [`a${a}`, `a${a + 1}`, `a${a + 2}`];
        params.push(...ps.map((q) => `${q}: number`));
        if (used) pro.push(`${declareSlot(n.id, pin)}.set(${ps.join(', ')});`);
        a += 3;
      } else {
        params.push(`a${a}: number`);
        if (used) pro.push(`${declareSlot(n.id, pin)} = ${pin.type === 'bool' ? `a${a} !== 0` : `a${a}`};`);
        a++;
      }
    }
    const body = gen(n.id).then('then');
    const fn = `h_${n.id}`;
    fns.push(`// node:${n.id} (${def.type})\nfunction ${fn}(c: Ctx${params.length ? ', ' + params.join(', ') : ''}): void {\n${pro.map((l) => l + '\n').join('')}${watched ? `c.at(${JSON.stringify(g.graph)}, ${JSON.stringify(n.id)});\n` : ''}${body}}`);
    handlers.push([ev.name, ev.key ? ev.key(n) : '', fn]);
  }
  if (issues.some((i) => i.level === 'error')) return done();

  const varDecls = [...vars].map(([name, t]) => {
    const v = g.vars![name].value ?? zero(t);
    return t === 'vec3' ? `const v_${name} = new V3(${(v as number[]).join(', ')});` : `let v_${name}: ${TS_TYPE[t]} = ${literal(t, v)};`;
  });
  const raw = [
    `// GENERATED from ${source} by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs`,
    ...(g.title ? [`// ${g.title}${g.doc ? `: ${g.doc}` : ''}`] : []),
    `import { V3, type Ctx, type GraphModule } from '../../graph/runtime';`,
    '',
    ...varDecls,
    ...top,
    '',
    ...fns.flatMap((f) => [f, '']),
    `export const graph: GraphModule = {`,
    `id: ${JSON.stringify(g.graph)},`,
    `on: [`,
    ...handlers.map(([e, k, f]) => `[${JSON.stringify(e)}, ${JSON.stringify(k)}, ${f} as (c: Ctx, ...a: number[]) => void],`),
    `],`,
    ...(vars.size ? [`vars: {`, ...[...vars].map(([name, t]) => `${name}: { get: () => ${t === 'vec3' ? `[v_${name}.x, v_${name}.y, v_${name}.z]` : `v_${name}`}, set: (v) => { ${t === 'vec3' ? `v_${name}.set(...(v as [number, number, number]))` : `v_${name} = v as ${TS_TYPE[t]}`}; }${g.vars![name].save ? ', save: true' : ''} },`), `},`] : []),
    `};`,
    '',
  ].join('\n');
  // indent by braces, and the map from the node comments
  const out: string[] = [], map: [number, string][] = [];
  let depth = 0;
  for (const line0 of raw.split('\n')) {
    const line = line0.trim();
    if (!line && out.length && !out[out.length - 1]) continue;
    const opens = (line.match(/[{[(]/g) ?? []).length, closes = (line.match(/[}\])]/g) ?? []).length;
    if (/^[}\])]/.test(line)) depth = Math.max(0, depth - 1);
    out.push(line ? '  '.repeat(depth) + line : '');
    const m = /^\/\/ node:([A-Za-z0-9_]+)/.exec(line);
    if (m) map.push([out.length, m[1]]);
    depth = Math.max(0, depth + opens - closes + (/^[}\])]/.test(line) ? 1 : 0));
  }
  return { code: out.join('\n'), map, issues };
}

/** the issues as lines, for the CLI and the editor */
export function report(file: string, issues: Issue[]): string[] {
  return issues.map((i) => `${file}: ${i.level}${i.node ? ` [node ${i.node}${i.pin ? `.${i.pin}` : ''}]` : ''}: ${i.message}${i.fix ? ` (fix: ${i.fix})` : ''}`);
}
