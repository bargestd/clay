// A script as a graph, in the code's place (Kobina, 2 Jan 2027: "can we go from graphs to scripts and vice versa? then let's do it"). The script is the
// one that is kept: it is read into nodes (./read.ts), and what is done to those is written into it at once (./write.ts), as if it had been typed.
// While what stands here cannot be written (a value used where it is not known), the script stays as it was, and the node says why.
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as RMouse } from 'react';
import { Background, BackgroundVariant, Handle, Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type Connection, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Icon } from '@sculptor/ui/icons';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import type { NodeDef } from '../../../game/graph/types';
import { actIcon } from '../../code/actIcons';
import { menuAt } from '../../ui/dockFloat';
import { NodeSearch, type SearchAt } from '../../ui/graphEditing';
import '../../ui/graphEditor.css';
import { EVENTS, insOf, KIND, KINDS, outsOf, OWN, type Flow, type Pin, type Sketch, type SNode } from './kinds';
import { dropPlaces, keepPlaces, lay, places } from './lay';
import { read, type Read } from './read';
import { titleOf, write, type Own } from './write';
import './graph.css';

const COLOUR: Record<Flow, string> = { run: '#f2f2f2', yes: '#c8312b', number: '#7ccf3c', text: '#e04ba3', any: '#3d8fe0' };
const CAT: Record<string, string> = { when: '#c0392b', waits: '#b0662b', world: '#3a7bd5', logic: '#7f8791', maths: '#3fa34d', values: '#8e5bd0' };
interface D extends Record<string, unknown> { n: SNode; of: readonly Own[]; wired: ReadonlySet<string>; bad?: string; loose: boolean; still: boolean; words: readonly string[]; set(id: string, pin: string, v: string): void }
type N = Node<D, 's'>;
const isText = (v: string): boolean => /^(['"]).*\1$/s.test(v);
const quoted = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const bare = (v: string): string => { try { return String(JSON.parse(`"${v.slice(1, -1).replace(/\\'/g, "'").replace(/(^|[^\\])"/g, '$1\\"')}"`)); } catch { return v.slice(1, -1); } };

/** what is written on a node, where nothing is wired in */
function Field({ pin, v, still, words, put }: { pin: Pin; v: string; still: boolean; words: readonly string[]; put(v: string): void }) {
  const show = pin.t === 'text' && !pin.word && isText(v) ? bare(v) : v, [typed, setTyped] = useState<string | null>(null), id = `sw-${words.length}`;
  if (pin.of) return <select className="gx-const nodrag" value={v} disabled={still} aria-label={pin.name} onChange={(e) => put(e.target.value)}>{pin.of.map((x) => <option key={x}>{x}</option>)}</select>;
  const mine = !pin.word && OWN.test(typed ?? v);
  if (pin.t === 'yes' && !mine && typed === null) return <select className="gx-const nodrag" value={v} disabled={still} aria-label={pin.name} onChange={(e) => put(e.target.value)}><option value="true">yes</option><option value="false">no</option></select>;
  if (pin.wide) return <textarea className="gx-const sg-code nodrag nowheel" value={v} readOnly={still} rows={Math.min(8, v.split('\n').length)} spellCheck={false} aria-label={pin.name} onChange={(e) => put(e.target.value)} />;
  const given = (s: string): string | null => (pin.word || OWN.test(s.trim()) ? s.trim() : !s.trim() ? (pin.maybe ? '' : pin.t === 'text' ? "''" : null) : pin.t === 'yes' ? (/^(true|false)$/.test(s.trim()) ? s.trim() : null) : pin.t === 'number' ? (Number.isFinite(Number(s)) ? s.trim() : null) : pin.t === 'text' ? quoted(s) : /^-?\d+(\.\d+)?$|^(true|false|null)$/.test(s.trim()) || isText(s.trim()) ? s.trim() : quoted(s));
  // (what is half typed, "-" or "1.", waits for the rest)
  return <input className={`gx-const nodrag ${mine ? 'sg-mine gx-text' : pin.t === 'number' ? 'gx-num' : 'gx-text'}`} value={typed ?? show} placeholder={pin.maybe ? 'left out' : ''} readOnly={still} spellCheck={false} aria-label={pin.name} list={pin.name !== 'name' && pin.name !== 'text' ? id : undefined}
    onFocus={(e) => e.target.select()} onChange={(e) => { const s = e.target.value, g = pin.t === 'any' && !pin.word ? null : given(s); setTyped(s); if (g !== null) put(g); }} onBlur={() => { if (typed !== null) { const g = given(typed); if (g !== null && g !== v) put(g); setTyped(null); } }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
function One({ id, data, selected }: NodeProps<N>) {
  const { n, wired } = data, k = KIND.get(n.type)!, ins = insOf(n).filter((p) => !(n.type === 'event' && EVENTS[data.of[n.on ?? 0]?.on]?.[n.val.name])), outs = outsOf(n), lw = Math.min(9, Math.max(0, ...ins.filter((p) => p.t !== 'run' && !wired.has(p.name)).map((p) => p.name.length)));
  const small = n.type === 'val' || n.type === 'part';
  return (
    <div className={`gx-node sg ${small ? 'small' : ''} ${selected ? 'gx-sel' : ''} ${data.bad ? 'gx-err' : ''} ${data.loose ? 'loose' : ''}`} title={data.bad ?? (data.loose ? 'It hangs on nothing, so it is not in the script' : k.doc)}>
      {n.doc && <p className="sg-doc" title={n.doc}>{n.doc.replace(/^\s*(\/\/|\/\*+|\*\/?)\s?|\s*\*\/$/gm, '').trim()}</p>}
      <div className="gx-head" style={{ ['--cat' as string]: CAT[k.cat] ?? '#666' }}><span>{titleOf(n, data.of)}</span>{n.type === 'event' && data.of.length > 1 && <span className="gx-id">{data.of[n.on ?? 0]?.name}</span>}</div>
      <div className="gx-body" style={{ ['--lw' as string]: `${lw}ch` }}>
        {Array.from({ length: Math.max(ins.length, outs.length) }, (_, r) => { const i = ins[r], o = outs[r]; return (
          <div className="gx-row" key={r}>
            <div className={`gx-in ${i && i.t !== 'run' && !wired.has(i.name) ? 'gx-in-field' : ''}`}>{i && <>
              {!i.word && <Handle type="target" position={Position.Left} id={i.name} className={`gx-h ${i.t === 'run' ? 'gx-exec' : ''}`} style={{ background: COLOUR[i.t] }} />}
              {!i.wide && <span className="gx-pin" title={i.doc}>{i.t === 'run' ? '' : i.name}</span>}
              {i.t !== 'run' && !wired.has(i.name) && (<Field pin={i} v={n.val[i.name] ?? (i.maybe ? '' : i.start ?? '')} still={data.still} words={data.words} put={(v) => data.set(id, i.name, v)} />)}</>}</div>
            <div className="gx-out">{o && <><span className="gx-pin" title={o.doc}>{o.t === 'run' ? (o.doc === 'What is next' ? '' : o.doc) : o.name === 'value' && small ? '' : n.type === 'each' ? n.val.name : n.type === 'keep' ? n.val.name : o.name}</span>
              <Handle type="source" position={Position.Right} id={o.name} className={`gx-h ${o.t === 'run' ? 'gx-exec' : ''}`} style={{ background: COLOUR[o.t] }} /></>}</div>
          </div>); })}
      </div>
      {n.tail && <p className="sg-doc">{n.tail.replace(/^\/\/\s?/, '')}</p>}
    </div>
  );
}
const TYPES = { s: One };

/** the keys of the canvas in hand: the Scripts window asks here before it takes one for itself (../Scripts.tsx) */
let hand: ((e: KeyboardEvent, k: string, mod: boolean) => boolean) | null = null;
export const graphKeys = (e: KeyboardEvent, k: string, mod: boolean): boolean => hand?.(e, k, mod) ?? false;
let clip: Sketch & { at: Record<string, [number, number]> } = { nodes: [], wires: [], at: {} };
const edgeOf = (w: { from: string; out: string; to: string; inp: string }, t: Flow): Edge => ({ id: `${w.from}.${w.out}>${w.to}.${w.inp}`, source: w.from, sourceHandle: w.out, target: w.to, targetHandle: w.inp, style: { stroke: COLOUR[t], strokeWidth: t === 'run' ? 1.8 : 1.3, opacity: t === 'run' ? 0.85 : 0.7 } });
interface Snap { ns: N[]; es: Edge[] }
type Item = NodeDef & { make(): SNode };

function Canvas({ file, text, still, type }: { file: string; text: string; still: boolean; type(t: string): void }) {
  const [ns, setNs, onNs] = useNodesState<N>([]), [es, setEs, onEs] = useEdgesState<Edge>([]), [base, setBase] = useState<Read | null>(null), [find, setFind] = useState<SearchAt | null>(null), [no, setNo] = useState('');
  const flow = useReactFlow<N, Edge>(), box = useRef<HTMLDivElement>(null), now = useRef<Snap>({ ns, es }), said = useRef<string | null>(null), past = useRef<Snap[]>([]), next = useRef<Snap[]>([]), held = useRef<Snap | null>(null), last = useRef({ k: '', t: 0 }), setRef = useRef<D['set']>(() => {});
  now.current = { ns, es };
  const words = useMemo(() => [...['this.thing.turn', 'this.thing.x', 'this.thing.y', 'this.thing.z', 'this.thing.size', 'this.thing.shown', 'this.thing.name', 'this.world.time', 'this.world.hour', 'this.world.player', 'this.world.player.x', 'this.world.player.y'], ...(base?.props ?? []).map((p) => `this.props.${p}`), ...new Set([...text.matchAll(/\bthis\.(?!props|thing|world|on\b|after\b|every\b)\w+/g)].map((m) => m[0]))], [base, text]);
  const sketch = (s: Snap): Sketch => ({ nodes: s.ns.map((n) => n.data.n), wires: s.es.map((e) => ({ from: e.source, out: e.sourceHandle!, to: e.target, inp: e.targetHandle! })) });
  const places2 = (l: readonly N[]): Record<string, [number, number]> => Object.fromEntries(l.map((n) => [n.id, [n.position.x, n.position.y]]));
  const node = useCallback((n: SNode, p: [number, number], of: readonly Own[]): N => ({ id: n.id, type: 's', position: { x: p[0], y: p[1] }, data: { n, of, wired: new Set(), loose: false, still, words: [], set: (...a) => setRef.current(...a) } }), [still]);

  /** all of it where that can be read, else from where it begins */
  const first = useCallback((p: [number, number]): void => { void flow.fitView({ padding: 0.1, maxZoom: 1 }); setTimeout(() => { if (flow.getZoom() < 0.7) void flow.setViewport({ x: 28 - p[0] * 0.8, y: 28 - p[1] * 0.8, zoom: 0.8 }); }, 30); }, [flow]);

  // the script into the canvas: as it is opened, and whenever it is changed elsewhere
  useEffect(() => {
    if (text === said.current) return;
    const g = read(text), fresh = said.current === null; said.current = text; past.current = []; next.current = []; setNo(''); setBase(g);
    if (g.odd >= 0) return;
    const at = places(file, g), flows = new Map(g.nodes.map((n) => [n.id, outsOf(n)]));
    setNs(g.nodes.map((n) => node(n, at[n.id], g.of))); setEs(g.wires.map((w) => edgeOf(w, flows.get(w.from)!.find((p) => p.name === w.out)?.t ?? 'any')));
    if (fresh) setTimeout(() => first(g.nodes.length ? at[g.nodes[0].id] : [0, 0]), 40);
  }, [text, file, first, node, setNs, setEs]);

  // what each node shows: what is wired, what is wrong, what hangs on nothing
  const out = useMemo(() => (base && base.odd < 0 ? write(base.text, base.of, sketch({ ns, es })) : null), [base, ns, es]);
  const drawn = useMemo(() => { const w = new Map<string, Set<string>>(); for (const e of es) w.set(e.target, (w.get(e.target) ?? new Set()).add(e.targetHandle!)); return ns.map((n) => ({ ...n, data: { ...n.data, still, words, wired: w.get(n.id) ?? new Set<string>(), bad: out?.wrong.find((x) => x.node === n.id)?.text, loose: !!out?.loose.has(n.id) } })); }, [ns, es, out, still, words]);

  /** the canvas as it is to be, and the script with it. `k`: changes of one field, one after another, are one step back */
  const put = (s: Snap, k = ''): void => {
    if (still || !base) return;
    const t = performance.now(); if (!(k && last.current.k === k && t - last.current.t < 900)) { past.current.push(now.current); if (past.current.length > 200) past.current.shift(); } last.current = { k, t }; next.current = [];
    show(s);
  };
  const show = (s: Snap): void => {
    now.current = s; setNs(s.ns); setEs(s.es);
    const g = sketch(s), w = write(base!.text, base!.of, g);
    if (w.wrong.length) { setNo(w.wrong[0].text); return; }
    if (w.text !== base!.text && read(w.text).odd >= 0) { setNo('What is written on a node does not read as code yet'); return; }
    setNo(''); keepPlaces(file, g, places2(s.ns)); if (w.text !== said.current) { said.current = w.text; type(w.text); }
  };
  const step = (from: typeof past, to: typeof past): void => { const s = from.current.pop(); if (!s) return; to.current.push(now.current); last.current.k = ''; show(s); };
  setRef.current = (id, pin, v) => {
    const was = now.current.ns.find((n) => n.id === id)!.data.n, n = { ...was, val: { ...was.val, [pin]: v } }, pins = new Set(insOf(n).map((p) => p.name));
    put({ ns: now.current.ns.map((x) => (x.id === id ? { ...x, data: { ...x.data, n } } : x)), es: now.current.es.filter((e) => e.target !== id || pins.has(e.targetHandle!)) }, `${id}.${pin}`);
  };
  const flowOf = (id: string, pin: string, side: 'in' | 'out'): Flow | undefined => { const n = now.current.ns.find((x) => x.id === id)?.data.n; return n && (side === 'in' ? insOf(n) : outsOf(n)).find((p) => p.name === pin && !p.word)?.t; };
  const fits = (c: Connection | Edge): boolean => { const a = flowOf(c.source, c.sourceHandle!, 'out'), b = flowOf(c.target, c.targetHandle!, 'in'); return !!a && !!b && c.source !== c.target && (a === 'run') === (b === 'run'); };
  /** one wire into each way in, and one out of each way on. A node put between two that were joined joins them still */
  const join = (l: Edge[], c: Connection, fresh = ''): Edge[] => {
    const t = flowOf(c.source, c.sourceHandle!, 'out')!, rest = l.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle) && !(t === 'run' && e.source === c.source && e.sourceHandle === c.sourceHandle)), was = t === 'run' && l.find((e) => e.source === c.source && e.sourceHandle === c.sourceHandle);
    if (was && fresh === c.target && flowOf(fresh, 'then', 'out')) rest.push(edgeOf({ from: fresh, out: 'then', to: was.target, inp: was.targetHandle! }, 'run'));
    return [...rest, edgeOf({ from: c.source, out: c.sourceHandle!, to: c.target, inp: c.targetHandle! }, t)];
  };
  const drop = (ids: ReadonlySet<string>, wires: ReadonlySet<string> = new Set()): void => {
    if (!ids.size && !wires.size) return; let l = now.current.es.filter((e) => !wires.has(e.id));
    for (const id of ids) { const a = l.find((e) => e.target === id && e.targetHandle === 'in'), b = l.find((e) => e.source === id && e.sourceHandle === 'then'); l = l.filter((e) => e.source !== id && e.target !== id); if (a && b) l.push(edgeOf({ from: a.source, out: a.sourceHandle!, to: b.target, inp: 'in' }, 'run')); }
    put({ ns: now.current.ns.filter((n) => !ids.has(n.id)), es: l });
  };
  const free = (w: string, used: ReadonlySet<string>): string => { let s = w; for (let i = 2; used.has(s); i++) s = `${w}${i}`; return s; };
  const ids = (): Set<string> => new Set(now.current.ns.map((n) => n.id));
  const fresh = (n: Omit<SNode, 'id'>, taken = ids()): SNode => ({ ...n, id: free(`${n.type.replace(/\W/g, '')}_`, taken) });
  const names = (): Set<string> => new Set(now.current.ns.flatMap(({ data: { n } }) => [...(n.gives ?? []), ...(['keep', 'each', 'event'].includes(n.type) ? [n.val.name] : [])]));

  const items = useMemo((): Item[] => {
    if (!base) return [];
    const list: Item[] = [], item = (type: string, title: string, category: string, doc: string, make: () => SNode): void => void list.push({ type, title, category, doc, kind: 'exec', inputs: [], outputs: [], make } as Item);
    const start = (k: string, val: Record<string, string> = {}): SNode => { const d = KIND.get(k)!, u = names(), v = { ...Object.fromEntries(d.ins.filter((p) => p.word || (p.maybe && p.start)).map((p) => [p.name, p.start ?? ''])), ...val }; if (['keep', 'each', 'event'].includes(k) && !val.name) v.name = free(v.name, u); const g = d.call?.args.flatMap((a) => (typeof a !== 'string' && 'run' in a ? a.gives : [])); return fresh({ type: k, val: v, ...(g && { gives: g.map((x) => free(x, u)) }) }); };
    base.of.forEach((o, i) => { for (const [name, [title, gives]] of Object.entries(EVENTS[o.on] ?? {})) if (!ns.some((n) => n.data.n.type === 'event' && n.data.n.on === i && n.data.n.val.name === name)) item(name, base.of.length > 1 && o.name ? `${title} (${o.name})` : title, 'when', `What Clay runs by itself: ${name}`, () => ({ ...start('event', { name }), on: i, gives: [...gives] })); });
    for (const k of KINDS) if (k.type !== 'event' || base.of.some((o) => o.on !== 'clouds')) item(k.call?.what.replace('$of', '') ?? k.type, k.title, k.cat, k.doc, () => (k.type === 'event' ? { ...start('event'), on: 0 } : start(k.type)));
    for (const p of base.props) item(`this.props.${p}`, p, 'its props', 'What is set for it under Properties', () => start('val', { text: `this.props.${p}` }));
    for (const n of ns) { const e = n.data.n; if (e.type === 'event' && !EVENTS[base.of[e.on ?? 0]?.on]?.[e.val.name]) item(`this.${e.val.name}`, `Do ${e.val.name}`, 'its own', 'A piece of this script, run by its name', () => start('call', { what: `this.${e.val.name}` })); }
    for (const w of words.slice(0, 12)) item(w, w.slice(5), 'the thing and the world', 'As it is now', () => start('val', { text: w }));
    return list.sort((a, b) => order(a.category) - order(b.category));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, ns, words]);
  const offered = find?.from ? items.filter((i) => { const n = i.make(), run = find.from!.type === 'run'; return (find.from!.side === 'out' ? insOf(n) : outsOf(n)).some((p) => !p.word && (p.t === 'run') === run); }) : items;
  const add = (i: Item): void => {
    const s = find!, n = i.make(), p = flow.screenToFlowPosition({ x: s.x, y: s.y }), one = node(n, [p.x - (s.from?.side === 'in' ? 232 : 0), p.y - 16], base!.of); setFind(null);
    // (not over another: under it)
    const clear = (q: { x: number; y: number }): { x: number; y: number } => { let y = q.y; for (let i = 0; i < 40 && now.current.ns.some((x) => Math.abs(x.position.x - q.x) < 210 && y < x.position.y + (x.measured?.height ?? 90) + 14 && y + 90 > x.position.y); i++) y += 30; return { x: q.x, y }; };
    if (!s.from) one.position = clear(one.position);
    const l = [...now.current.ns.map((x) => (x.selected ? { ...x, selected: false } : x)), { ...one, selected: true }]; let e = now.current.es, f = s.from; now.current = { ns: l, es: e }; const before = { ns, es };
    // (with one of a chain picked, a new one goes on after it)
    const sel = ns.filter((x) => x.selected); if (!f && sel.length === 1 && outsOf(sel[0].data.n).some((q) => q.name === 'then') && insOf(n).some((q) => q.t === 'run')) { f = { node: sel[0].id, pin: 'then', side: 'out', type: 'run' }; one.position = clear({ x: sel[0].position.x + (sel[0].measured?.width ?? 220) + 44, y: sel[0].position.y }); l[l.length - 1] = { ...one, selected: true }; }
    if (f) { const run = f.type === 'run', q = (f.side === 'out' ? insOf(n) : outsOf(n)).find((x) => !x.word && (x.t === 'run') === run); if (q) e = join(e, f.side === 'out' ? { source: f.node, sourceHandle: f.pin, target: n.id, targetHandle: q.name } : { source: n.id, sourceHandle: q.name, target: f.node, targetHandle: f.pin }, n.id); }
    now.current = before; put({ ns: l, es: e });
  };
  const picked = (): N[] => now.current.ns.filter((n) => n.selected), all = (on: boolean): void => setNs((l) => l.map((n) => ({ ...n, selected: on })));
  const copy = (): void => { const l = picked().filter((n) => n.data.n.type !== 'event'), has = new Set(l.map((n) => n.id)); if (l.length) clip = { nodes: l.map((n) => n.data.n), wires: sketch(now.current).wires.filter((w) => has.has(w.from) && has.has(w.to)), at: places2(l) }; };
  const paste = (): void => {
    if (!clip.nodes.length) return; const taken = ids(), to = new Map(clip.nodes.map((n) => { const f = fresh(n, taken); taken.add(f.id); return [n.id, f.id]; }));
    put({ ns: [...now.current.ns.map((n) => ({ ...n, selected: false })), ...clip.nodes.map((n) => ({ ...node({ ...n, id: to.get(n.id)!, was: undefined }, [clip.at[n.id][0] + 40, clip.at[n.id][1] + 60], base!.of), selected: true }))], es: [...now.current.es, ...clip.wires.map((w) => edgeOf({ ...w, from: to.get(w.from)!, to: to.get(w.to)! }, outsOf(clip.nodes.find((n) => n.id === w.from)!).find((p) => p.name === w.out)?.t ?? 'any'))] });
  };
  const tidy = (): void => { const at = lay(sketch(now.current)); put({ ns: now.current.ns.map((n) => ({ ...n, position: { x: at[n.id][0], y: at[n.id][1] } })), es: now.current.es }); dropPlaces(file); setTimeout(() => void flow.fitView({ padding: 0.14, maxZoom: 1, duration: 250 }), 30); };
  const middle = (): SearchAt => { const r = box.current!.getBoundingClientRect(); return { x: r.left + r.width / 2 - 140, y: r.top + 90 }; };
  const keys = (e: KeyboardEvent, k: string, mod: boolean): boolean => {
    if (find) return false;
    if (k === 'escape' && (picked().length || now.current.es.some((x) => x.selected))) { all(false); setEs((l) => l.map((x) => ({ ...x, selected: false }))); return true; }
    if (mod && k === 'a') { all(true); return true; } if (mod && k === 'c') { copy(); return true; }
    if (k === 'f' && !mod) { void flow.fitView({ padding: 0.14, duration: 250, ...(picked().length && { nodes: picked() }) }); return true; }
    if (still) return false;
    if (k === 'delete' || k === 'backspace') { drop(new Set(picked().map((n) => n.id)), new Set(now.current.es.filter((x) => x.selected).map((x) => x.id))); return true; }
    if (mod && k === 'z') { if (e.shiftKey) step(next, past); else step(past, next); return true; }
    if (mod && k === 'v') { paste(); return true; } if (mod && k === 'd') { copy(); paste(); return true; }
    if (k === 'tab') { setFind(middle()); return true; }
    return false;
  };
  const take = useRef(keys); take.current = keys;
  useEffect(() => { const f: typeof hand = (...a) => take.current(...a); hand = f; return () => { if (hand === f) hand = null; }; }, []);
  const menu = (e: RMouse, n?: N): void => {
    e.preventDefault(); e.stopPropagation(); if (n && !n.selected) { now.current = { ...now.current, ns: now.current.ns.map((x) => ({ ...x, selected: x.id === n.id })) }; setNs(now.current.ns); }
    const x = e.clientX, y = e.clientY, act = (id: string, label: string, run: () => void, more: object = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more } as MenuItem), no2 = still ? 'Admins and owners write scripts' : undefined;
    menuAt(n ? [{ id: 'n', items: [act('copy', 'Copy', copy, { icon: actIcon('copy'), disabled: n.data.n.type === 'event' ? 'There is one of it in a script' : undefined }), act('dup', 'Make a copy', () => { copy(); paste(); }, { disabled: no2 ?? (n.data.n.type === 'event' ? 'There is one of it in a script' : undefined) })] }, { id: 'd', items: [act('drop', n.data.n.type === 'event' ? 'Delete, with its piece of the script' : 'Delete', () => drop(new Set(picked().map((q) => q.id))), { icon: actIcon('delete'), destructive: true, disabled: no2 })] }]
      : [{ id: 'a', items: [act('add', 'Add a node…', () => setFind({ x, y }), { icon: 'plus', disabled: no2 }), act('paste', 'Paste', paste, { disabled: no2 ?? (clip.nodes.length ? undefined : 'Nothing was copied') })] }, { id: 'l', items: [act('tidy', 'Tidy up', tidy, { icon: 'gx.lay', disabled: no2 }), act('fit', 'See all of it', () => void flow.fitView({ padding: 0.14, duration: 250 }), { icon: 'gx.fit' })] }], { x, y });
  };
  if (!base) return null;
  if (base.odd >= 0 || !base.of.length) return <p className="en-empty">{base.odd >= 0 ? `Line ${base.text.slice(0, base.odd).split('\n').length} does not read as code yet. Put it right, and the graph is here.` : 'This file is taken in by other scripts and has nothing Clay runs by itself, so there is no graph of it.'}</p>;
  return (
    <div className="gx-doc sg-doc-root" ref={box}>
      <ReactFlow nodes={drawn} edges={es} onNodesChange={onNs} onEdgesChange={onEs} nodeTypes={TYPES} proOptions={{ hideAttribution: true }} minZoom={0.15} maxZoom={1.8}
        nodesDraggable={!still} nodesConnectable={!still} deleteKeyCode={null} multiSelectionKeyCode={['Meta', 'Control']} selectionKeyCode={['Meta', 'Control']} zoomOnDoubleClick={false} isValidConnection={fits} connectionRadius={28}
        onConnect={(c) => put({ ns: now.current.ns, es: join(now.current.es, c) })}
        onConnectEnd={(e, s) => { if (s.toHandle || !s.fromHandle || still) return; const p = 'changedTouches' in e ? e.changedTouches[0] : e, side = s.fromHandle.type === 'source' ? 'out' : 'in', t = flowOf(s.fromNode!.id, s.fromHandle.id!, side); if (t && !s.toNode) setFind({ x: p.clientX, y: p.clientY, from: { node: s.fromNode!.id, pin: s.fromHandle.id!, side, type: t } }); }}
        onNodeDragStart={() => { held.current = now.current; }} onNodeDragStop={() => { const was = new Map(held.current!.ns.map((n) => [n.id, n.position])); if (!now.current.ns.some((n) => { const p = was.get(n.id); return !p || p.x !== n.position.x || p.y !== n.position.y; })) return; past.current.push(held.current!); next.current = []; keepPlaces(file, sketch(now.current), places2(now.current.ns)); }}
        onNodeContextMenu={(e, n) => menu(e, n)} onPaneContextMenu={(e) => menu(e as RMouse)} onEdgeDoubleClick={(_, e) => drop(new Set(), new Set([e.id]))} onDoubleClick={(e) => { if (!still && (e.target as HTMLElement).classList.contains('react-flow__pane')) setFind({ x: e.clientX, y: e.clientY }); }}>
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="rgba(255,255,255,.08)" />
      </ReactFlow>
      <div className="sg-tools">
        {!still && <button type="button" className="fr-bt" title="Add a node (Tab, or a double-click on the canvas)" onClick={() => setFind(middle())}><Icon name="plus" size={13} />Add a node</button>}
        {!still && <button type="button" className="fr-ib" title="Tidy up" aria-label="Tidy up" onClick={tidy}><Icon name="gx.lay" size={15} /></button>}
        <button type="button" className="fr-ib" title="See all of it (F)" aria-label="See all of it" onClick={() => void flow.fitView({ padding: 0.14, duration: 250 })}><Icon name="gx.fit" size={15} /></button>
      </div>
      {no && <p className="sg-no" role="alert">Not in the script yet: {no}</p>}
      {find && <NodeSearch at={{ ...find, from: find.from && { ...find.from, type: find.from.type === 'run' ? 'what is next' : 'a value' } }} items={offered} comment={false} onPick={(d) => { if (d !== 'comment') add(d as Item); }} onClose={() => setFind(null)} />}
      <datalist id={`sw-${words.length}`}>{words.map((w) => <option key={w} value={w} />)}</datalist>
    </div>
  );
}
const ORDER = ['when', 'waits', 'world', 'its own', 'its props', 'the thing and the world', 'logic', 'values', 'maths'], order = (c: string): number => ORDER.indexOf(c);
export const Graph = (p: { file: string; text: string; still: boolean; type(t: string): void }) => <ReactFlowProvider><Canvas key={p.file} {...p} /></ReactFlowProvider>;
