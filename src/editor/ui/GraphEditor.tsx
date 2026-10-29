// The Graphs window: the game's node graphs (src/game/graphs, docs/game/graphs.md) drawn and edited as Unreal draws
// its blueprints. The nodes come from the node library (src/game/graph/nodes.ts) by category; pins are coloured by
// type (exec white, bool red, int teal, float green, vector yellow, text pink, a vehicle or a person blue); a wire can
// only join what can flow; an input with no wire takes its constant on the node itself. The graph is checked as it is
// drawn, with the compiler the game builds with, and its issues listed with the node they are about (click one to go
// there). Save writes the graph's JSON and compiles every graph (tools/vite.graphs.ts, the dev server): the game runs
// them from its next load. A graph that has no positions (one written by hand or by an AI) is laid out by its flow.
// Opened from the bottom bar's Graphs button (dev only); the game holds still under it.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import { create } from 'zustand';
import {
  Background, Handle, Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type FitViewOptions, type Node, type NodeProps,
} from '@xyflow/react';

type Padding = NonNullable<FitViewOptions['padding']>;
import '@xyflow/react/dist/style.css';
import './carsLibrary.css';
import './graphEditor.css';
import { CircleHelp, LayoutGrid, Maximize, Plus, Workflow } from 'lucide-react';
import { Icon } from '@sculptor/ui/icons';
import { useHoldGame } from '../hold';
import { Panel } from './panel/Panel';
import { custom, group, note, row, section, sub, type Items } from './panel/items';
import { BY_TYPE, NODES } from '../../game/graph/nodes';
import { compile, type Issue } from '../../game/graph/compile';

/** a graph's name, as the compiler takes it (src/game/graph/compile.ts GRAPH_ID) */
const GRAPH_NAME = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
import type { GraphFile, NodeDef, NodeInst, PinDef, PinType, Value } from '../../game/graph/types';

const useGraphUi = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));

/** the bottom bar's button (src/editor/ui/GameStatus.tsx) */
export function GraphsButton() {
  const { open, set } = useGraphUi();
  return (
    <button type="button" className={`status-tool-btn ${open ? 'on' : ''}`} aria-pressed={open} title="The game's node graphs" onClick={() => set(!open)}>
      <Workflow size={14} />
    </button>
  );
}

export const PIN_COLOUR: Record<PinType, string> = {
  exec: '#f2f2f2', bool: '#c8312b', int: '#1fb5a8', float: '#7ccf3c', vec3: '#e8c22c', string: '#e04ba3', enum: '#9b59d0', vehicle: '#3d8fe0', person: '#3d8fe0',
};
/** a node's title band by its category (Unreal's: events red, flow grey, values green, the game's things blue) */
const CAT_COLOUR: Record<string, string> = {
  events: '#c0392b', flow: '#7f8791', maths: '#3fa34d', logic: '#3fa34d', vectors: '#d4a72c', variables: '#8e5bd0', player: '#3a7bd5', vehicles: '#3a7bd5',
  people: '#3a7bd5', camera: '#c27c2c', world: '#c27c2c', hud: '#c0508e', sound: '#c0508e', debug: '#6d737b',
};

interface GData extends Record<string, unknown> {
  inst: NodeInst;
  linked: Set<string>;
  types: Record<string, PinType>;
  onConst: (id: string, pin: string, v: Value | undefined) => void;
  issue: Issue | undefined;
}
type GNode = Node<GData, 'g'>;

const canFlow = (from: PinType, to: PinType) => from === to || (from === 'int' && to === 'float') || (from === 'enum' && to === 'string');

/** a pin's type, a variable's node taking the variable's */
function pinType(def: NodeDef, pin: PinDef, inst: NodeInst, vars: GraphFile['vars']): PinType {
  if ((def.type === 'var.get' || def.type === 'var.set') && pin.name === 'value') return (vars?.[String(inst.in?.name)]?.type as PinType | undefined) ?? pin.type;
  return pin.type;
}

/** an unlinked input's constant, edited on the node */
function ConstField({ pin, type, value, onChange }: { pin: PinDef; type: PinType; value: Value | undefined; onChange: (v: Value | undefined) => void }) {
  const v = value ?? pin.default;
  const num = (e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value === '' ? undefined : Number(e.target.value));
  if (type === 'bool') return <input className="gx-const nodrag" type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} />;
  if (type === 'enum') return <select className="gx-const nodrag" value={String(v ?? '')} onChange={(e) => onChange(e.target.value)}>{pin.values?.map((x) => <option key={x}>{x}</option>)}</select>;
  if (type === 'float' || type === 'int') return <input className="gx-const gx-num nodrag" type="number" step={type === 'int' ? 1 : 0.1} value={v === undefined ? '' : String(v)} onChange={num} />;
  if (type === 'string') return <input className="gx-const gx-text nodrag" value={String(v ?? '')} onChange={(e) => onChange(e.target.value)} />;
  if (type === 'vec3') {
    const a = (Array.isArray(v) ? v : [0, 0, 0]) as number[];
    return <span className="gx-vec nodrag">{[0, 1, 2].map((i) => (
      <input key={i} className="gx-const gx-num" type="number" step={0.1} value={a[i]} onChange={(e) => { const b = [...a]; b[i] = Number(e.target.value); onChange(b as [number, number, number]); }} />
    ))}</span>;
  }
  return null;
}

function GraphNode({ id, data, selected }: NodeProps<GNode>) {
  const def = BY_TYPE.get(data.inst.type);
  if (!def) return <div className="gx-node gx-bad">unknown node “{data.inst.type}”</div>;
  const rows = Math.max(def.inputs.length, def.outputs.length);
  return (
    <div className={`gx-node ${selected ? 'gx-sel' : ''} ${data.issue ? (data.issue.level === 'error' ? 'gx-err' : 'gx-warn') : ''}`} title={def.doc}>
      <div className="gx-head" style={{ '--cat': CAT_COLOUR[def.category] ?? '#666' } as CSSProperties}>
        <span>{def.title}</span><span className="gx-id">{id}</span>
      </div>
      <div className="gx-body">
        {Array.from({ length: rows }, (_, r) => {
          const pi = def.inputs[r], po = def.outputs[r];
          return (
            <div className="gx-row" key={r}>
              <div className="gx-in">
                {pi && (
                  <>
                    {!pi.constant && <Handle type="target" position={Position.Left} id={pi.name} className={`gx-h ${pi.type === 'exec' ? 'gx-exec' : ''}`} style={{ background: PIN_COLOUR[data.types[`i:${pi.name}`] ?? pi.type] }} />}
                    <span className="gx-pin" title={pi.doc}>{pi.type === 'exec' && pi.name === 'in' ? '' : pi.name}</span>
                    {pi.type !== 'exec' && !data.linked.has(pi.name) && (
                      <ConstField pin={pi} type={data.types[`i:${pi.name}`] ?? pi.type} value={data.inst.in?.[pi.name]} onChange={(v) => data.onConst(id, pi.name, v)} />
                    )}
                  </>
                )}
              </div>
              <div className="gx-out">
                {po && (
                  <>
                    <span className="gx-pin" title={po.doc}>{po.type === 'exec' && po.name === 'then' ? '' : po.name}</span>
                    <Handle type="source" position={Position.Right} id={po.name} className={`gx-h ${po.type === 'exec' ? 'gx-exec' : ''}`} style={{ background: PIN_COLOUR[data.types[`o:${po.name}`] ?? po.type] }} />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
const nodeTypes = { g: GraphNode };

const LINK = /^\s*([A-Za-z]\w*)\.([A-Za-z]\w*)\s*->\s*([A-Za-z]\w*)\.([A-Za-z]\w*)\s*$/;

/** a graph's positions where it has none: columns by how far along the flow (exec and data) each node is */
function layout(g: GraphFile): Record<string, [number, number]> {
  const rank = new Map<string, number>();
  const into = new Map<string, string[]>();
  for (const l of g.links) { const m = LINK.exec(l); if (m) into.set(m[3], [...(into.get(m[3]) ?? []), m[1]]); }
  const r = (id: string, seen = new Set<string>()): number => {
    if (rank.has(id)) return rank.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const v = Math.max(0, ...(into.get(id) ?? []).map((s) => r(s, seen) + 1));
    rank.set(id, v);
    return v;
  };
  const out: Record<string, [number, number]> = {}, rows = new Map<number, number>();
  for (const n of g.nodes) {
    if (g.layout?.[n.id]) { out[n.id] = g.layout[n.id]; continue; }
    const k = r(n.id), row = rows.get(k) ?? 0;
    rows.set(k, row + 1);
    out[n.id] = [k * 300, row * 190];
  }
  return out;
}

interface Listed { file: string; graph?: GraphFile; error?: string }

function Editor({ close }: { close: () => void }) {
  const [list, setList] = useState<Listed[]>([]);
  const [file, setFile] = useState<string>('');
  const [meta, setMeta] = useState<Omit<GraphFile, 'nodes' | 'links' | 'layout'>>({ graph: '' });
  const [nodes, setNodes, onNodesChange] = useNodesState<GNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [status, setStatus] = useState('');
  const [find, setFind] = useState('');
  const [dirty, setDirty] = useState(false);
  const flow = useReactFlow<GNode, Edge>();
  /** the graph is fitted into the room between the floating panels and bars (the stage starts 18 px in) */
  const fitPad = useRef<Padding>({ top: '70px', bottom: '70px', left: '320px', right: '360px' });

  const load = useCallback(async () => {
    const r = await fetch('/__graphs');
    if (!r.ok) { setStatus('the graphs could not be listed: the dev server has the endpoint (tools/vite.graphs.ts)'); return; }
    const l = (await r.json()) as Listed[];
    setList(l);
    if (!file && l.length) setFile(l[0].file);
  }, [file]);
  useEffect(() => { void load(); }, [load]);

  const onConst = useCallback((id: string, pin: string, v: Value | undefined) => {
    setNodes((ns) => ns.map((n) => {
      if (n.id !== id) return n;
      const vals: Record<string, Value> = { ...n.data.inst.in };
      if (v === undefined) delete vals[pin]; else vals[pin] = v;
      const { in: _old, ...rest } = n.data.inst;
      const inst: NodeInst = Object.keys(vals).length ? { ...rest, in: vals } : rest;
      return { ...n, data: { ...n.data, inst } };
    }));
    setDirty(true);
  }, [setNodes]);

  // a graph into the canvas
  useEffect(() => {
    const g = list.find((l) => l.file === file)?.graph;
    if (!g) { setNodes([]); setEdges([]); return; }
    const { nodes: ns, links, layout: _l, ...rest } = g;
    setMeta(rest);
    const pos = layout(g);
    setNodes(ns.map((inst) => ({ id: inst.id, type: 'g', position: { x: pos[inst.id][0], y: pos[inst.id][1] }, data: { inst, linked: new Set(), types: {}, onConst, issue: undefined } })));
    setEdges(links.flatMap((l) => { const m = LINK.exec(l); return m ? [{ id: l, source: m[1], sourceHandle: m[2], target: m[3], targetHandle: m[4] }] : []; }));
    setDirty(false);
    setTimeout(() => flow.fitView({ padding: fitPad.current }), 30);
  }, [file, list, onConst, setNodes, setEdges, flow]);

  // the graph as a file, from the canvas
  const graph = useMemo<GraphFile>(() => ({
    ...meta,
    nodes: nodes.map((n) => n.data.inst),
    links: edges.map((e) => `${e.source}.${e.sourceHandle} -> ${e.target}.${e.targetHandle}`),
    layout: Object.fromEntries(nodes.map((n) => [n.id, [Math.round(n.position.x), Math.round(n.position.y)] as [number, number]])),
  }), [meta, nodes, edges]);
  // (checked when what the graph says changes: the nodes' drawing state is not part of it)
  const key = useMemo(() => JSON.stringify({ ...graph, layout: undefined }), [graph]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const result = useMemo(() => compile(graph, file), [key, file]);

  // what each node shows: which inputs have wires, its pins' types (variables'), its worst issue
  useEffect(() => {
    setNodes((ns) => {
      let changed = false;
      const next = ns.map((n) => {
      const def = BY_TYPE.get(n.data.inst.type);
      const linked = new Set(edges.filter((e) => e.target === n.id).map((e) => e.targetHandle ?? ''));
      const types: Record<string, PinType> = {};
      if (def) {
        for (const p of def.inputs) types[`i:${p.name}`] = pinType(def, p, n.data.inst, meta.vars);
        for (const p of def.outputs) types[`o:${p.name}`] = pinType(def, p, n.data.inst, meta.vars);
      }
      const mine = result.issues.filter((i) => i.node === n.id);
      const issue = mine.find((i) => i.level === 'error') ?? mine[0];
      const same = n.data.issue === issue && n.data.linked.size === linked.size && [...linked].every((x) => n.data.linked.has(x)) && Object.keys(types).every((k) => n.data.types[k] === types[k]);
      if (same) return n;
      changed = true;
      return { ...n, data: { ...n.data, linked, types, issue } };
      });
      return changed ? next : ns;
    });
    // (edges coloured by what they carry)
    setEdges((es) => {
      let changed = false;
      const next = es.map((e) => {
        const src = nodes.find((n) => n.id === e.source);
        const def = src && BY_TYPE.get(src.data.inst.type);
        const pin = def?.outputs.find((p) => p.name === e.sourceHandle);
        const t = pin && def && src ? pinType(def, pin, src.data.inst, meta.vars) : 'float';
        const stroke = PIN_COLOUR[t];
        if (e.style?.stroke === stroke) return e;
        changed = true;
        return { ...e, style: { stroke, strokeWidth: t === 'exec' ? 2.5 : 2 } };
      });
      return changed ? next : es;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, edges.length, meta.vars]);

  const typeAt = (id: string, pin: string | null | undefined, side: 'in' | 'out'): PinType | null => {
    const n = nodes.find((x) => x.id === id);
    const def = n && BY_TYPE.get(n.data.inst.type);
    const p = def && (side === 'in' ? def.inputs : def.outputs).find((q) => q.name === pin);
    return p && def && n ? pinType(def, p, n.data.inst, meta.vars) : null;
  };
  const isValidConnection = (c: Connection | Edge) => {
    const a = typeAt(c.source, c.sourceHandle, 'out'), b = typeAt(c.target, c.targetHandle, 'in');
    return !!a && !!b && c.source !== c.target && ((a === 'exec') === (b === 'exec')) && (a === 'exec' || canFlow(a, b));
  };
  const onConnect = (c: Connection) => {
    const exec = typeAt(c.source, c.sourceHandle, 'out') === 'exec';
    const id = `${c.source}.${c.sourceHandle} -> ${c.target}.${c.targetHandle}`;
    // an exec output goes to one place; an input takes one wire: the new wire replaces the old
    setEdges((es) => [...es.filter((e) => (exec ? !(e.source === c.source && e.sourceHandle === c.sourceHandle) : !(e.target === c.target && e.targetHandle === c.targetHandle))),
      { id, source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }]);
    setDirty(true);
  };

  const add = (def: NodeDef) => {
    const base = def.type.split('.').pop()!.replace(/[^A-Za-z0-9]/g, '');
    let n = 1, id = base;
    while (nodes.some((x) => x.id === id)) id = `${base}${++n}`;
    const c = flow.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    setNodes((ns) => [...ns, { id, type: 'g', position: { x: c.x - 100, y: c.y - 40 }, selected: true, data: { inst: { id, type: def.type }, linked: new Set(), types: {}, onConst, issue: undefined } }]);
    setDirty(true);
  };

  const save = async () => {
    if (!file) return;
    setStatus('Saving…');
    const r = await fetch('/__graphs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file, graph }) });
    const j = await r.json() as { ok: boolean; error?: string; issues?: Issue[] };
    setStatus(j.error ? `Not saved: ${j.error}` : j.ok ? 'Saved and compiled: the game runs it from its next load' : 'Saved; it has errors, so the game keeps the last good version');
    if (!j.error) { setDirty(false); setList((l) => l.map((x) => (x.file === file ? { ...x, graph } : x))); }
  };

  /** a new graph's name, while it is being typed (the + in the list: a field of its own, not the browser's prompt, which
   *  some pages, the app's own browser among them, do not have) */
  const [naming, setNaming] = useState<string | null>(null);
  const nameIssue = (id: string): string => !id ? ''
    : !GRAPH_NAME.test(id) ? 'Lower case words joined by dots, a dash inside a word: "vehicle.boost"'
    : list.some((x) => x.graph?.graph === id || x.file === `${id}.graph.json`) ? 'There is a graph by that name already' : '';
  const fresh = (id: string) => {
    if (!id || nameIssue(id)) return;
    const f = `${id}.graph.json`;
    const g: GraphFile = { graph: id, title: id, nodes: [{ id: 'start', type: 'event.start' }], links: [] };
    setList((l) => [...l, { file: f, graph: g }]);
    setFile(f);
    setDirty(true);
    setNaming(null);
  };

  /** the JSON tab's text taken as the graph (pasted from an AI, edited by hand): laid out again where it has no places */
  const fromJson = (text: string) => {
    setJsonText(text);
    let g: GraphFile;
    try { g = JSON.parse(text) as GraphFile; } catch (e) { setJsonErr(e instanceof Error ? e.message : String(e)); return; }
    if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.links)) { setJsonErr('a graph has "graph", "nodes" and "links"'); return; }
    setJsonErr('');
    setList((l) => l.map((x) => (x.file === file ? { ...x, graph: g } : x)));
    setDirty(true);
  };
  const [jsonText, setJsonText] = useState('');
  const [jsonErr, setJsonErr] = useState('');
  const [tab, setTab] = useState<'graph' | 'json'>('graph');
  const [lib, setLib] = useState(true);
  const [ctl, setCtl] = useState(true);
  const [help, setHelp] = useState(false);
  useEffect(() => { if (tab === 'json') { setJsonText(JSON.stringify({ ...graph, layout: undefined }, null, 2)); setJsonErr(''); } }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const relayout = () => {
    const pos = layout({ ...graph, layout: undefined });
    setNodes((ns) => ns.map((n) => ({ ...n, position: { x: pos[n.id][0], y: pos[n.id][1] } })));
    setDirty(true);
    setTimeout(() => flow.fitView({ padding: fitPad.current, duration: 250 }), 30);
  };

  const sel = nodes.find((n) => n.selected);
  const selDef = sel && BY_TYPE.get(sel.data.inst.type);
  const shown = NODES.filter((d) => !find || `${d.type} ${d.title} ${d.doc}`.toLowerCase().includes(find.toLowerCase()));
  const cats = [...new Set(shown.map((d) => d.category))];
  const errors = result.issues.filter((i) => i.level === 'error').length, warns = result.issues.length - errors;
  const goTo = (id?: string) => { const n = id && nodes.find((x) => x.id === id); if (n) flow.setCenter(n.position.x + 110, n.position.y + 50, { zoom: 1.1, duration: 300 }); };

  // the list at the left: the graphs, then the nodes to add, a panel group each (the car editor's panels)
  const libItems: Items = [
    group(`Graphs · ${list.length}`, [custom('graphs', () => (
      <div className="gx-list">{list.map((l) => (
        <button type="button" key={l.file} className={`gx-graph ${l.file === file ? 'on' : ''}`} title={l.graph?.doc ?? l.file} onClick={() => setFile(l.file)}>
          <span>{l.graph?.title ?? l.file}</span><small>{l.graph?.graph ?? l.error ?? ''}</small>
        </button>
      ))}</div>
    ))], { tone: 'plain', key: 'graphs' }),
    group('Add a node', [
      custom('find', () => <input className="gx-find" placeholder="Find a node…" value={find} onChange={(e) => setFind(e.target.value)} />),
      ...cats.map((c) => section(c[0].toUpperCase() + c.slice(1), [custom(`cat-${c}`, () => (
        <div className="gx-list">{shown.filter((d) => d.category === c).map((d) => (
          <button type="button" key={d.type} className="gx-add" title={d.doc} onClick={() => add(d)}>
            <span className="gx-dot" style={{ background: CAT_COLOUR[d.category] }} /><span>{d.title}</span><small>{d.type}</small>
          </button>
        ))}</div>
      ))], { key: `cat-${c}`, open: !!find || c === 'events' || c === 'flow' })),
    ], { tone: 'plain', key: 'add' }),
  ];

  // the details at the right: the node selected (or the graph), its pins, the variables, the issues
  const pinRows = (pins: readonly PinDef[], side: 'in' | 'out') => pins.map((p) => (
    <div key={`${side}${p.name}`} className="gx-pinrow"><span className="gx-swatch" style={{ background: PIN_COLOUR[p.type], borderRadius: p.type === 'exec' ? 2 : 6 }} />
      <b>{p.name}</b><small>{p.type === 'enum' ? p.values?.join(' · ') : p.type}</small><p>{p.doc}</p></div>
  ));
  const ctlItems: Items = [
    sel && selDef
      ? group(selDef.title, [
        row('Type', <code>{selDef.type}</code>),
        row('Id', <code>{sel.id}</code>),
        note(selDef.doc, { inline: true }),
        selDef.cost ? note(`Cost: ${selDef.cost}`, { inline: true }) : null,
        selDef.inputs.length ? sub('Inputs', [custom('ins', () => <div className="gx-pins">{pinRows(selDef.inputs, 'in')}</div>)], { key: 'ins' }) : null,
        selDef.outputs.length ? sub('Outputs', [custom('outs', () => <div className="gx-pins">{pinRows(selDef.outputs, 'out')}</div>)], { key: 'outs' }) : null,
      ], { tone: 'plain', key: 'node' })
      : group('This graph', [
        row('Id', <code>{meta.graph}</code>),
        meta.doc ? note(meta.doc, { inline: true }) : null,
        row('Nodes', String(nodes.length)),
        row('Wires', String(edges.length)),
        note('Drag from a pin to a pin of its colour to wire them; Delete removes what is selected. An input with no wire takes the value set on the node.', { inline: true }),
      ], { tone: 'plain', key: 'graph' }),
    group(`Issues · ${result.issues.length}`, [custom('issues', () => (
      <ul className="gx-issues">
        {result.issues.map((i, k) => (
          <li key={k} className={i.level} onClick={() => goTo(i.node)}>
            <b>{i.node ?? 'graph'}{i.pin ? `.${i.pin}` : ''}</b> {i.message}{i.fix ? <em> {i.fix}</em> : null}
          </li>
        ))}
        {!result.issues.length && <li className="ok">No issues: it compiles.</li>}
      </ul>
    ))], { tone: 'plain', key: 'issues' }),
    group('Variables', [custom('vars', () => (
      <textarea className="gx-vars" spellCheck={false} defaultValue={JSON.stringify(meta.vars ?? {}, null, 1)} key={file}
        onChange={(e) => { try { setMeta({ ...meta, vars: JSON.parse(e.target.value) }); setDirty(true); } catch { /* typing */ } }} />
    ))], { tone: 'plain', key: 'vars', open: !!meta.vars && Object.keys(meta.vars).length > 0 }),
  ];

  const LIB_W = 280, CTL_W = 320, EDGE = 18, GAP = 10, RAIL = 36;
  const freeL = EDGE + (lib ? GAP + LIB_W + GAP : GAP), freeR = EDGE + (ctl ? GAP + CTL_W + GAP : GAP);
  fitPad.current = { top: '70px', bottom: '70px', left: `${freeL + 12}px`, right: `${freeR + 12}px` };
  const frame = { '--veh-lib': `${LIB_W}px`, '--veh-ctl': `${CTL_W}px`, '--veh-fl': `${freeL}px`, '--veh-fr': `${freeR}px`, '--veh-tr': `${ctl ? freeR : EDGE + GAP + RAIL + 8}px` } as CSSProperties;

  return (
    <div className="fmod veh-win clay gx-win" style={frame} role="dialog" aria-modal="true" aria-label="Game graphs"
      onKeyDown={(e) => { if (e.key === 'Escape') { if (help) setHelp(false); else close(); } }}>
      <header className="veh-head">
        <button type="button" className="veh-round veh-help-btn" title="Help" aria-label="Help" onClick={() => setHelp(true)}><CircleHelp size={18} /></button>
        <h2><Workflow size={17} /> Game graphs {(meta.title ?? meta.graph) && <span className="fmod-name">{meta.title ?? meta.graph}</span>}</h2>
        <button type="button" className="veh-round veh-close" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" size={18} /></button>
      </header>
      <div className="fmod-stage veh-stage gx-stage">
        {tab === 'graph' ? (
          <ReactFlow
            nodes={nodes} edges={edges} nodeTypes={nodeTypes}
            onNodesChange={(c) => { onNodesChange(c); if (c.some((x) => x.type === 'position' || x.type === 'remove')) setDirty(true); }}
            onEdgesChange={(c) => { onEdgesChange(c); if (c.some((x) => x.type === 'remove')) setDirty(true); }}
            onConnect={onConnect} isValidConnection={isValidConnection}
            deleteKeyCode={['Backspace', 'Delete']} colorMode="dark" fitView fitViewOptions={{ padding: fitPad.current }} minZoom={0.15} proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} color="rgba(255,255,255,.07)" />
          </ReactFlow>
        ) : (
          <div className="gx-json">
            <textarea spellCheck={false} value={jsonText} onChange={(e) => fromJson(e.target.value)} aria-label="The graph as JSON" />
            <p className={jsonErr ? 'bad' : ''}>{jsonErr ? `Not a graph yet: ${jsonErr}` : 'The graph as its file has it (without places). Paste a graph here, written by hand or by an AI from docs/game/nodes.md: it is checked at once and laid out by its flow.'}</p>
          </div>
        )}
      </div>

      {lib ? (
        <aside className="veh-float veh-lib" aria-label="Graphs and nodes">
          <div className="veh-float-head"><span>Graphs</span>
            <span className="veh-float-acts">
              <button type="button" className={`veh-ghost ${naming !== null ? 'on' : ''}`} title="A new graph" aria-label="A new graph" aria-expanded={naming !== null}
                onClick={() => setNaming(naming === null ? '' : null)}><Plus size={15} /></button>
              <button type="button" className="veh-ghost" title="Hide the list" aria-label="Hide the list" onClick={() => setLib(false)}><Icon name="panelLeftClose" size={15} /></button>
            </span></div>
          <div className="veh-float-body">
            {naming !== null && (
              <form className="gx-newrow" onSubmit={(e) => { e.preventDefault(); fresh(naming.trim()); }}>
                <input className="gx-find" autoFocus value={naming} placeholder="vehicle.boost" aria-label="The new graph's name" spellCheck={false}
                  onChange={(e) => setNaming(e.target.value.toLowerCase())} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(null); } }} />
                <small className={`gx-newnote ${nameIssue(naming.trim()) ? 'bad' : ''}`}>{nameIssue(naming.trim()) || 'Its name: what it is about, then what it does'}</small>
                <div className="gx-newacts">
                  <button type="button" className="veh-ghost" onClick={() => setNaming(null)}>Cancel</button>
                  <button type="submit" className="veh-ghost on" disabled={!naming.trim() || !!nameIssue(naming.trim())}>Create</button>
                </div>
              </form>
            )}
            <Panel body items={libItems} />
          </div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-l" title="Show the list" aria-label="Show the list" onClick={() => setLib(true)}><Icon name="panelLeftOpen" size={16} /></button>
      )}
      {ctl ? (
        <aside className="veh-float veh-ctl" aria-label="Details">
          <div className="veh-float-head"><span>Details</span>
            <button type="button" className="veh-ghost" title="Hide the panel" aria-label="Hide the panel" onClick={() => setCtl(false)}><Icon name="panelRightClose" size={15} /></button></div>
          <div className="veh-float-body"><Panel body items={ctlItems} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-r" title="Show the panel" aria-label="Show the panel" onClick={() => setCtl(true)}><Icon name="panelRightOpen" size={16} /></button>
      )}

      <div className="veh-topbar">
        <div className="veh-glass veh-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'graph'} className={tab === 'graph' ? 'on' : ''} onClick={() => setTab('graph')}>Graph</button>
          <button type="button" role="tab" aria-selected={tab === 'json'} className={tab === 'json' ? 'on' : ''} title="The graph as JSON: paste one written by hand or by an AI" onClick={() => setTab('json')}>JSON</button>
        </div>
        <div className="veh-glass veh-keep" role="toolbar" aria-label="Changes">
          <button type="button" className="tool wide" title="Lay the graph out again by its flow" onClick={relayout}><LayoutGrid size={15} /> Lay out</button>
          <span className="veh-keep-sep" />
          <button type="button" className={`tool wide ${dirty ? 'tool-active' : ''}`} disabled={!dirty || !file} onClick={() => void save()}
            title={dirty ? 'Save the graph and compile every graph (the game runs them from its next load)' : 'Saved: nothing new to save'}><Icon name="save" /> {dirty ? 'Save' : 'Saved'}</button>
        </div>
      </div>

      <div className="veh-bars">
        <div className="veh-bar-side veh-bar-l" />
        <div className="veh-glass gx-statusbar" role="status">
          <span className={errors ? 'bad' : warns ? 'warn' : 'ok'}>{errors ? `${errors} error${errors === 1 ? '' : 's'}` : warns ? `${warns} warning${warns === 1 ? '' : 's'}` : 'Compiles'}</span>
          <span className="veh-keep-sep" />
          <span>{nodes.length} nodes · {edges.length} wires</span>
          {status && <><span className="veh-keep-sep" /><span className="gx-msg">{status}</span></>}
          <span className="veh-keep-sep" />
          <button type="button" className="veh-ghost" title="Fit the graph in view" aria-label="Fit" onClick={() => flow.fitView({ padding: fitPad.current, duration: 250 })}><Maximize size={15} /></button>
        </div>
        <div className="veh-bar-side veh-bar-r" />
      </div>

      {help && (
        <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setHelp(false); }}>
          <div className="veh-help" role="dialog" aria-modal="true" aria-label="Help">
            <header>
              <h3><CircleHelp size={18} /> Game graphs: help</h3>
              <button type="button" className="veh-ghost" title="Close (Esc)" aria-label="Close" onClick={() => setHelp(false)}><Icon name="x" size={16} /></button>
            </header>
            <div className="veh-help-grid">
              {HELP.map((g) => (
                <section key={g.title}>
                  <h4>{g.title}</h4>
                  <dl>{g.rows.map(([k, what], i) => <Fragment key={i}><dt>{k.map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{what}</dd></Fragment>)}</dl>
                </section>
              ))}
            </div>
            <p className="veh-help-foot">The format and every node: docs/game/graphs.md and docs/game/nodes.md. <kbd>Esc</kbd> closes this.</p>
          </div>
        </div>
      )}
    </div>
  );
}

const HELP: { title: string; rows: [string[], string][] }[] = [
  { title: 'Wiring', rows: [
    [['drag'], 'from a pin to a pin of its colour: a wire'],
    [['white'], 'exec wires say when: a chain starts at an event'],
    [['colour'], 'value wires carry a value: bool red, int teal, float green, vector yellow, text pink, vehicle and person blue'],
    [['Delete'], 'removes the wires and nodes selected'],
  ] },
  { title: 'Nodes', rows: [
    [['click'], 'a node in the list adds it in the middle of the view'],
    [['value'], 'an input with no wire takes the value on the node'],
    [['events'], 'when the game starts, an action, a hit, someone knocked down…'],
    [['pure'], 'nodes with no white pins are worked out where they are used'],
  ] },
  { title: 'Keeping it', rows: [
    [['Save'], 'writes the graph and compiles every graph; the game runs them from its next load'],
    [['issues'], 'checked as you draw; click one to go to its node'],
    [['JSON'], 'the graph as text: paste one an AI wrote from docs/game/nodes.md'],
    [['Lay out'], 'places the nodes by their flow'],
  ] },
];

export function GraphModal() {
  const { open, set } = useGraphUi();
  useHoldGame('graphs', open);
  if (!open) return null;
  return <ReactFlowProvider><Editor close={() => set(false)} /></ReactFlowProvider>;
}
