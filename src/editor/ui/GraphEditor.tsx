// The Graphs window: the game's node graphs (src/game/graphs, docs/game/graphs.md) drawn and edited as Unreal draws
// its blueprints. The nodes come from the node library (src/game/graph/nodes.ts) by category; pins are coloured by
// type (exec white, bool red, int teal, float green, vector yellow, text pink, a vehicle or a person blue); a wire can
// only join what can flow; an input with no wire takes its constant on the node itself. The graph is checked as it is
// drawn, with the compiler the game builds with, and its issues listed with the node they are about (click one to go
// there). Save writes the graph's JSON and compiles every graph (tools/vite.graphs.ts, the dev server): the game runs
// them from its next load. A graph that has no positions (one written by hand or by an AI) is laid out by its flow.
//
// (26 Dec 2026) It opens as a tab beside the city as well (GraphsDoc, below).
//
// (Kobina, 27 Dec 2026) Four places to look at them, one at a time: src/editor/frame/graphView.ts.
//
// (Kobina, 12 Dec 2026) A dock tab, in the bottom right, that pops out into a window of its own (src/editor/ui/
// dockFloat.tsx); the game keeps running beside it (it was a modal that held the game still). The bottom bar's Graphs
// button brings it forward. The game's live values (src/game/graph/params.ts: the AC units' fan speed, the wind) are
// read and set by "Game value" and "Set game value" nodes, and a value typed on a Set node is set in the running game at
// once while Live is on. With an entity selected, the tab shows the graphs written for its kind only (a graph's `for`),
// or says there are none and makes one. Its settings are in Properties and nowhere else (Kobina, 22 Dec 2026: no
// Properties inside Graphs; until then they were drawn here too, a node a section). Ctrl or ⌘ adds a node to the selection or takes it
// out, and a Ctrl or ⌘ drag boxes nodes in; Shift picks nothing (a graph's nodes have no order: CLAUDE.md "Editor
// input").
import { createPortal } from 'react-dom';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ChangeEvent, type FocusEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import { create } from 'zustand';
import {
  Background, Handle, Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type Node, type NodeProps,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';
import './carsLibrary.css';
import './graphEditor.css';
import { CircleHelp, LayoutGrid, Maximize, MessageSquare, ZoomIn, ZoomOut, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, PanelBottom, PanelRight, PanelTop, PictureInPicture2, Pin, PinOff, Plus, Radio, Workflow } from 'lucide-react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { MENU_ITEM } from '@sculptor/core/contextMenu';
import { moduleOf } from '../accra';
import { DocCamera, DocShell, SaveButton } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { bringFront, frameTakes, useDoc } from '../frame/docs';
import { GRAPHS, GRAPH_VIEWS, showGraphs, toggleGraphs, useGraphs, useLowBar } from '../frame/graphView';
import { useOpenNow, type GraphView } from '../frame/prefs';
import { docKey, keyHere } from '../frame/docKeys';
import { Palette, type PTool } from '../frame/Toolbox';
import { makeKit, menuAt, useFloat } from './dockFloat';
import { useKeeps } from '../frame/listFind';
import { tipAttrs } from './ToolTip';
import { goOn, stopsNow, toggleStop, toggleWatch, useWatch, useWatching, WatchedEdge, WatchNote } from '../engine/watch';
import { ScrubField } from './ScrubField';
import { CommentNode, NodeSearch, commentOf, getClip, setClip, type CData, type CNode, type Clip, type SearchAt } from './graphEditing';
import { PaneName, Panel } from './panel/Panel';
import { custom, group, note, row, section, sub, type Items } from './panel/items';
import { BY_TYPE, NODES } from '../../game/graph/nodes';
import { compile, type Issue } from '../../game/graph/compile';
import { PARAM_BY_KEY } from '../../game/graph/params';
import { getParam, isBound, onParam, paramVersion, setParam } from '../../game/params';

/** a graph's name, as the compiler takes it (src/game/graph/compile.ts GRAPH_ID) */
const GRAPH_NAME = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
import { NameBox } from '../frame/Ask';
import { drawn } from '../frame/drawn';
import type { GraphComment, GraphFile, NodeDef, NodeInst, PinDef, PinType, Value } from '../../game/graph/types';

/** whether a value typed on a "Set game value" node is set in the running game at once */
const useLive = create<{ live: boolean; set: (live: boolean) => void }>((set) => ({ live: true, set: (live) => set({ live }) }));

/** the bottom bar's button (src/editor/ui/GameStatus.tsx): the Graphs tab brought forward (into the editor, from play) */
export function GraphsButton() {
  return <button type="button" className="status-tool-btn" title="The game's node graphs" onClick={toggleGraphs}><Workflow size={14} /></button>;
}

/** where the graphs are: the four places, the one they are in lit; one button with a menu where there is no room */
function ViewSwitch({ at }: { at: GraphView }) {
  const now = GRAPH_VIEWS.find((v) => v.id === at)!;
  return (
    <>
      <span className="fr-seg fr-vw gx-views" role="radiogroup" aria-label="Where the graphs are">
        {GRAPH_VIEWS.map((v) => <button key={v.id} type="button" role="radio" aria-checked={v === now} className={v === now ? 'on' : ''} aria-label={v.name} title={v.name} onClick={() => { if (v !== now) showGraphs(v.id); }}><Icon name={v.icon} size={15} /></button>)}
      </span>
      <button type="button" className="gx-ib gx-views1" aria-haspopup="menu" aria-label="Where the graphs are" title="Where the graphs are"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menuAt([{ id: 'where', items: GRAPH_VIEWS.map((v) => ({ id: v.id, kind: MENU_ITEM.CHECKBOX, label: v.name, icon: v.icon, checked: v === now, run: () => showGraphs(v.id) })) }], { x: Math.round(r.left), y: Math.round(r.bottom + 4) }); }}><Icon name={now.icon} size={15} /></button>
    </>
  );
}

/** the game's live values, as React reads them (src/game/params.ts) */
const subParams = (f: () => void) => onParam(f);
const useParams = () => useSyncExternalStore(subParams, paramVersion);

export const PIN_COLOUR: Record<PinType, string> = {
  exec: '#f2f2f2', bool: '#c8312b', int: '#1fb5a8', float: '#7ccf3c', vec3: '#e8c22c', string: '#e04ba3', enum: '#9b59d0', vehicle: '#3d8fe0', person: '#3d8fe0',
};
/** a node's title band by its category (Unreal's: events red, flow grey, values green, the game's things blue) */
const CAT_COLOUR: Record<string, string> = {
  events: '#c0392b', flow: '#7f8791', maths: '#3fa34d', logic: '#3fa34d', vectors: '#d4a72c', variables: '#8e5bd0', player: '#3a7bd5', vehicles: '#3a7bd5',
  people: '#3a7bd5', camera: '#c27c2c', world: '#c27c2c', hud: '#c0508e', sound: '#c0508e', debug: '#6d737b', values: '#2aa6c4', physics: '#c27c2c',
};

interface GData extends Record<string, unknown> {
  inst: NodeInst;
  linked: Set<string>;
  types: Record<string, PinType>;
  onConst: (id: string, pin: string, v: Value | undefined) => void;
  issue: Issue | undefined;
}
type GNode = Node<GData, 'g'>;
/** what the canvas holds: the graph's nodes and its comment boxes */
type ANode = GNode | CNode;
const isG = (n: ANode): n is GNode => n.type === 'g';

const canFlow = (from: PinType, to: PinType) => from === to || (from === 'int' && to === 'float') || (from === 'enum' && to === 'string');

/** a pin's type, a variable's node taking the variable's */
function pinType(def: NodeDef, pin: PinDef, inst: NodeInst, vars: GraphFile['vars']): PinType {
  if ((def.type === 'var.get' || def.type === 'var.set') && pin.name === 'value') return (vars?.[String(inst.in?.name)]?.type as PinType | undefined) ?? pin.type;
  return pin.type;
}

/** an unlinked input's constant, edited on the node */
function ConstField({ pin, type, value, onChange, range }: { pin: PinDef; type: PinType; value: Value | undefined; onChange: (v: Value | undefined) => void; range?: { min: number; max: number; step: number; unit?: string } }) {
  const v = value ?? pin.default;
  const num = (e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value === '' ? undefined : Number(e.target.value));
  // (a number field's text all picked on focus, so what is typed replaces it)
  const pick = (e: FocusEvent<HTMLInputElement>) => e.target.select();
  // (a game value's: its range as the editor's scrubby slider, Kobina 12 Dec 2026 "the sliders in the nodes should be
  // our scrubby slider": drag it to set it, drag with Shift for ten times, click to type; every range on a node, not
  // only the ones of 60 steps or fewer the panes keep it to)
  if (range && type === 'float') {
    const n = typeof v === 'number' ? v : range.min;
    return (
      <span className="gx-scrub nodrag nowheel">
        <ScrubField variant="node" label={pin.name} hint={pin.doc} value={n} min={range.min} max={range.max} step={range.step}
          suffix={range.unit ? ` ${range.unit}` : undefined} history={false} onChange={(x) => onChange(x)} />
      </span>
    );
  }
  if (type === 'bool') return <input className="gx-const nodrag" type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} />;
  if (type === 'enum') return <select className="gx-const nodrag" value={String(v ?? '')} onChange={(e) => onChange(e.target.value)}>{pin.values?.map((x) => <option key={x}>{x}</option>)}</select>;
  if (type === 'float' || type === 'int') return <input className="gx-const gx-num nodrag" type="number" step={type === 'int' ? 1 : 0.1} value={v === undefined ? '' : String(v)} onChange={num} onFocus={pick} />;
  if (type === 'string') return <input className="gx-const gx-text nodrag" value={String(v ?? '')} onChange={(e) => onChange(e.target.value)} />;
  if (type === 'vec3') {
    const a = (Array.isArray(v) ? v : [0, 0, 0]) as number[];
    return <span className="gx-vec nodrag">{[0, 1, 2].map((i) => (
      <input key={i} className="gx-const gx-num" type="number" step={0.1} value={a[i]} onChange={(e) => { const b = [...a]; b[i] = Number(e.target.value); onChange(b as [number, number, number]); }} />
    ))}</span>;
  }
  return null;
}

/** a game value node's read-out: the value in the running game now, its unit, and whether its system is here */
function ParamLive({ k }: { k: string }) {
  useParams();
  const d = PARAM_BY_KEY.get(k);
  if (!d) return null;
  const here = isBound(k), v = getParam(k);
  return (
    <div className={`gx-live ${here ? '' : 'off'}`} title={here ? d.doc : `${d.doc}. Not on this page (its system is off at this quality, or not made yet): set, it is kept until it is`}>
      <Radio size={11} /> {d.label}: <b>{Number(v.toFixed(3))}</b>{d.unit ? ` ${d.unit}` : ''}
    </div>
  );
}

/** what a wired input was given last, while the graph is watched */
function PinValue({ at }: { at: string }) { const v = useWatch((s) => (s.on ? s.values[at] : undefined)); return v === undefined ? null : <span className="gx-val" title={v}>{v}</span>; }

function GraphNode({ id, data, selected }: NodeProps<GNode>) {
  const def = BY_TYPE.get(data.inst.type);
  const hot = useWatch((s) => !!s.hot[id]), held = useWatch((s) => s.held === id), times = useWatch((s) => s.hits[id] ?? 0), stop = useWatch((s) => stopsNow(s).includes(id)), watching = useWatch((s) => s.on);
  if (!def) return <div className="gx-node gx-bad">unknown node “{data.inst.type}”</div>;
  const rows = Math.max(def.inputs.length, def.outputs.length);
  // (Kobina, 12 Dec 2026: an input's field fills its row, its label clearly apart: the labels of the inputs that show a
  // field share one width, so the fields start in one column and run to the row's end)
  const fielded = (pi: PinDef | undefined) => !!pi && pi.type !== 'exec' && !data.linked.has(pi.name);
  const lw = Math.min(14, Math.max(0, ...def.inputs.filter(fielded).map((pi) => pi.name.length)));
  const isParam = def.type === 'param.set' || def.type === 'param.get';
  const pkey = isParam ? String(data.inst.in?.key ?? def.inputs.find((q) => q.name === 'key')?.default ?? '') : '';
  const prange = isParam ? PARAM_BY_KEY.get(pkey) : undefined;
  const onConst = (pin: string, v: Value | undefined) => {
    data.onConst(id, pin, v);
    // (Live: a value typed on a Set node is set in the running game at once)
    if (def.type === 'param.set' && pin === 'value' && typeof v === 'number' && useLive.getState().live) setParam(pkey, v);
  };
  return (
    <div className={`gx-node ${selected ? 'gx-sel' : ''} ${data.issue ? (data.issue.level === 'error' ? 'gx-err' : 'gx-warn') : ''} ${held ? 'gx-held' : hot ? 'gx-hot' : ''}`} title={def.doc}>
      {(stop || watching) && def.kind !== 'pure' && <button type="button" className={`gx-watch-dot nodrag ${stop ? 'on' : ''}`} aria-pressed={stop} title={stop ? 'The game stops here: click to let it run through' : 'Stop the game here'} onClick={(e) => { e.stopPropagation(); toggleStop(id); }} />}
      <div className="gx-head" style={{ '--cat': CAT_COLOUR[def.category] ?? '#666' } as CSSProperties}>
        <span>{def.title}{times > 0 && <i className="gx-n" title="How many times it ran since it is watched">{times}</i>}</span><span className="gx-id">{id}</span>
      </div>
      <div className="gx-body" style={{ '--lw': `${lw}ch` } as CSSProperties}>
        {Array.from({ length: rows }, (_, r) => {
          const pi = def.inputs[r], po = def.outputs[r];
          return (
            <div className="gx-row" key={r}>
              <div className={`gx-in ${fielded(pi) ? 'gx-in-field' : ''}`}>
                {pi && (
                  <>
                    {!pi.constant && <Handle type="target" position={Position.Left} id={pi.name} className={`gx-h ${pi.type === 'exec' ? 'gx-exec' : ''}`} style={{ background: PIN_COLOUR[data.types[`i:${pi.name}`] ?? pi.type] }} />}
                    <span className="gx-pin" title={pi.doc}>{pi.type === 'exec' && pi.name === 'in' ? '' : pi.name}</span>
                    {pi.type !== 'exec' && data.linked.has(pi.name) && <PinValue at={`${id}.${pi.name}`} />}
                    {pi.type !== 'exec' && !data.linked.has(pi.name) && (
                      <ConstField pin={pi} type={data.types[`i:${pi.name}`] ?? pi.type} value={data.inst.in?.[pi.name]} onChange={(v) => onConst(pi.name, v)}
                        range={prange && pi.name === 'value' ? prange : undefined} />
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
        {isParam && <ParamLive k={pkey} />}
      </div>
    </div>
  );
}
const nodeTypes = { g: GraphNode, note: CommentNode };
const edgeTypes = { default: WatchedEdge };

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

/** Ctrl or ⌘ adds to the selection or takes out of it, and a Ctrl or ⌘ drag boxes nodes in; Shift picks nothing (CLAUDE.md
 *  "Editor input": a graph's nodes have no order) */
const MULTI = ['Meta', 'Control'];

// ---------------------------------------------------------------------------------------------------- the tab

// ---- the graphs in a tab of their own (src/editor/frame/DocShell.tsx, 26 Dec 2026), beside the city: the graphs in the
// list, the details over the nodes to add in the dock, the canvas as the view. The dock's Graphs tab gives way while it is
// open: there is one canvas at a time, and what it held, saved or not, goes with it (`kept`)
for (const [k, v] of Object.entries({ note: MessageSquare, lay: LayoutGrid, live: Radio, in: ZoomIn, out: ZoomOut, fit: Maximize, nodes: Plus, dock: PanelRight, window: PictureInPicture2, bottom: PanelBottom, tab: PanelTop })) registerIcon(`gx.${k}`, v);
registerIcon('gx.script', drawn(['M8.500 7.500L4 12l4.500 4.500M15.500 7.500L20 12l-4.500 4.500']));
const kit = makeKit('graphs', layoutOf([[['details'], 'details'], [['nodes'], 'nodes']]));
export const openGraphs = () => showGraphs('tab');
const closeGraphs = () => useGraphs.setState({ open: false });
let kept: { file: string; graph: GraphFile; dirty: boolean } | null = null;
/** the graph looked at last, open again in the next place */
let lastOpen = '';

export function GraphsDoc() {
  const { open, dirty } = useGraphs();
  const editing = useEditor((s) => s.editing);
  const front = useDoc(GRAPHS, open ? { title: 'Graphs', icon: 'graphs', kit, dirty, own: true, close: closeGraphs } : null);
  if (!open || !editing) return null;
  return <ReactFlowProvider><Editor doc={{ front }} /></ReactFlowProvider>;
}

function Editor({ doc }: { doc?: { front: boolean } }) {
  const [list, setList] = useState<Listed[]>([]);
  const [file, setFile] = useState<string>('');
  const [meta, setMeta] = useState<Omit<GraphFile, 'nodes' | 'links' | 'layout'>>({ graph: '' });
  const [nodes, setNodes, onNodesChange] = useNodesState<ANode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [status, setStatus] = useState('');
  const [find, setFind] = useState('');
  const [dirty, setDirty] = useState(false);
  const flow = useReactFlow<ANode, Edge>();
  const stageRef = useRef<HTMLDivElement>(null);
  const fitPad = 0.12;
  useWatching(meta.graph);
  const watching = useWatch((s) => s.on), held = useWatch((s) => s.held !== null);

  useEffect(() => { if (file) lastOpen = file; }, [file]);
  // where this one is
  const low = useOpenNow((s) => !doc && s.low === GRAPHS), win = useFloat((s) => !!s.wins.graphs), at: GraphView = doc ? 'tab' : low ? 'bottom' : win ? 'window' : 'dock';
  const lowBar = useLowBar((s) => s.el);

  // the entity selected: the graphs written for its kind
  const primary = useEditor((s) => s.selectedIds[0] ?? null);
  const entity = useEditor((s) => (primary ? s.entities[primary] : undefined));
  const [follow, setFollow] = useState(true);
  const kind = follow && entity && moduleOf(entity)?.panel ? entity.kind : null;
  const ofKind = (k: string) => list.filter((l) => l.graph?.for?.includes(k));
  const lastFile = useRef<string | null>(null);
  useEffect(() => {
    // (its kind's first graph; the graph that was open comes back when it is let go. One with changes not saved yet stays)
    if (dirty) return;
    if (kind) { if (lastFile.current === null) lastFile.current = file; if (!ofKind(kind).some((l) => l.file === file)) setFile(ofKind(kind)[0]?.file ?? ''); }
    else if (lastFile.current !== null) { setFile(lastFile.current || list[0]?.file || ''); lastFile.current = null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, follow, list.length]);

  const load = useCallback(async () => {
    const k = kept;
    const r = await fetch('/__graphs');
    if (!r.ok) { setStatus('the graphs could not be listed: the dev server has the endpoint (tools/vite.graphs.ts)'); return; }
    let l = (await r.json()) as Listed[];
    // (what the other place's canvas held)
    if (k?.dirty) l = l.some((x) => x.file === k.file) ? l.map((x) => (x.file === k.file ? { ...x, graph: k.graph } : x)) : [...l, { file: k.file, graph: k.graph }];
    setList(l);
    setFile((f) => k?.file || f || (l.some((x) => x.file === lastOpen) ? lastOpen : l[0]?.file) || '');
    if (k?.dirty) setTimeout(() => setDirty(true), 60);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // ---- undo and redo inside the graph (Kobina, 12 Dec 2026): what the canvas held before each change; a field's
  // changes one after another (a drag of its slider, typing) are one step
  interface Snap { nodes: ANode[]; edges: Edge[] }
  const cur = useRef<Snap>({ nodes: [], edges: [] });
  cur.current = { nodes, edges };
  const past = useRef<Snap[]>([]), future = useRef<Snap[]>([]);
  const lastStep = useRef({ k: '', t: 0 });
  const remember = useCallback((k = '') => {
    const now = performance.now();
    if (k && lastStep.current.k === k && now - lastStep.current.t < 800) { lastStep.current.t = now; return; }
    lastStep.current = { k, t: now };
    past.current.push(cur.current);
    if (past.current.length > 200) past.current.shift();
    future.current = [];
  }, []);
  const back = (from: typeof past, to: typeof past) => {
    const s = from.current.pop();
    if (!s) return;
    to.current.push(cur.current);
    lastStep.current = { k: '', t: 0 };
    setNodes(s.nodes);
    setEdges(s.edges);
    setDirty(true);
  };
  const undo = () => back(past, future), redo = () => back(future, past);

  const onConst = useCallback((id: string, pin: string, v: Value | undefined) => {
    remember(`const:${id}.${pin}`);
    setNodes((ns) => ns.map((n) => {
      if (n.id !== id || !isG(n)) return n;
      const vals: Record<string, Value> = { ...n.data.inst.in };
      if (v === undefined) delete vals[pin]; else vals[pin] = v;
      const { in: _old, ...rest } = n.data.inst;
      const inst: NodeInst = Object.keys(vals).length ? { ...rest, in: vals } : rest;
      return { ...n, data: { ...n.data, inst } };
    }));
    setDirty(true);
  }, [setNodes, remember]);

  // ---- comment boxes: their title and colour, one undo step each
  const noteData = useCallback((text: string, colour?: string, fresh?: boolean): CData => ({
    text, colour, fresh,
    onText: (id, t) => { remember(`text:${id}`); setNodes((ns) => ns.map((n) => (n.id === id && n.type === 'note' ? { ...n, data: { ...n.data, text: t, fresh: false } } : n))); setDirty(true); },
    onColour: (id, c) => { remember(); setNodes((ns) => ns.map((n) => (n.id === id && n.type === 'note' ? { ...n, data: { ...n.data, colour: c } } : n))); setDirty(true); },
    onBegin: () => remember(),
  }), [remember, setNodes]);
  const noteNode = useCallback((c: GraphComment, fresh = false): CNode => ({
    id: c.id, type: 'note', position: { x: c.at[0], y: c.at[1] }, width: c.at[2], height: c.at[3], zIndex: -1,
    data: noteData(c.text, c.colour, fresh), ...(fresh ? { selected: true } : {}),
  }), [noteData]);

  // a graph into the canvas
  const graphFile = file;
  const loaded = useRef<string | undefined>(undefined);
  useEffect(() => {
    const g = list.find((l) => l.file === graphFile)?.graph;
    if (!g) { setNodes([]); setEdges([]); return; }
    const { nodes: ns, links, layout: _l, comments: _c, ...rest } = g;
    setMeta(rest);
    const pos = layout(g);
    setNodes([...(g.comments ?? []).map((c) => noteNode(c)),
      ...ns.map((inst): GNode => ({ id: inst.id, type: 'g', position: { x: pos[inst.id][0], y: pos[inst.id][1] }, data: { inst, linked: new Set(), types: {}, onConst, issue: undefined } }))]);
    // (a save puts the graph back in the list, which comes through here: undo is kept, and dropped only for another graph)
    if (loaded.current !== graphFile) { past.current = []; future.current = []; loaded.current = graphFile; }
    setEdges(links.flatMap((l) => { const m = LINK.exec(l); return m ? [{ id: l, source: m[1], sourceHandle: m[2], target: m[3], targetHandle: m[4] }] : []; }));
    setDirty(false);
    setTimeout(() => flow.fitView({ padding: fitPad }), 30);
  }, [graphFile, list, onConst, noteNode, setNodes, setEdges, flow]);

  // the graph as a file, from the canvas
  const gnodes = useMemo(() => nodes.filter(isG), [nodes]);
  const graph = useMemo<GraphFile>(() => {
    const notes = nodes.filter((n): n is CNode => n.type === 'note');
    return {
      ...meta,
      nodes: gnodes.map((n) => n.data.inst),
      links: edges.map((e) => `${e.source}.${e.sourceHandle} -> ${e.target}.${e.targetHandle}`),
      layout: Object.fromEntries(gnodes.map((n) => [n.id, [Math.round(n.position.x), Math.round(n.position.y)] as [number, number]])),
      ...(notes.length ? { comments: notes.map(commentOf) } : {}),
    };
  }, [meta, nodes, gnodes, edges]);
  // (what is not saved is known outside this canvas too, for the other place to open with; not before the list is read,
  // or the empty canvas would wipe what is to be taken up)
  const read = list.some((l) => l.file === graphFile);
  const began = useRef(false);
  useEffect(() => {
    if (!read) return;
    if (dirty) { began.current = true; kept = { file: graphFile, graph, dirty }; } else if (began.current) { began.current = false; kept = null; }
  }, [read, dirty, graph, graphFile]);
  useEffect(() => { useGraphs.setState({ dirty }); }, [dirty]);
  // (checked when what the graph says changes: the nodes' drawing state is not part of it)
  const key = useMemo(() => JSON.stringify({ ...graph, layout: undefined, comments: undefined }), [graph]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const result = useMemo(() => compile(graph, graphFile), [key, graphFile]);

  // what each node shows: which inputs have wires, its pins' types (variables'), its worst issue
  useEffect(() => {
    setNodes((ns) => {
      let changed = false;
      const next = ns.map((n) => {
      if (!isG(n)) return n;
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
        const src = gnodes.find((n) => n.id === e.source);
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
    // (`edges` itself, not their number: the same graph loaded again has as many, and none coloured yet)
  }, [result, edges, meta.vars]);

  const typeAt = (id: string, pin: string | null | undefined, side: 'in' | 'out'): PinType | null => {
    const n = gnodes.find((x) => x.id === id);
    const def = n && BY_TYPE.get(n.data.inst.type);
    const p = def && (side === 'in' ? def.inputs : def.outputs).find((q) => q.name === pin);
    return p && def && n ? pinType(def, p, n.data.inst, meta.vars) : null;
  };
  const isValidConnection = (c: Connection | Edge) => {
    const a = typeAt(c.source, c.sourceHandle, 'out'), b = typeAt(c.target, c.targetHandle, 'in');
    return !!a && !!b && c.source !== c.target && ((a === 'exec') === (b === 'exec')) && (a === 'exec' || canFlow(a, b));
  };
  const onConnect = (c: Connection) => { remember(); link(c); };
  const link = (c: Connection) => {
    const exec = typeAt(c.source, c.sourceHandle, 'out') === 'exec';
    const id = `${c.source}.${c.sourceHandle} -> ${c.target}.${c.targetHandle}`;
    // an exec output goes to one place; an input takes one wire: the new wire replaces the old
    setEdges((es) => [...es.filter((e) => (exec ? !(e.source === c.source && e.sourceHandle === c.sourceHandle) : !(e.target === c.target && e.targetHandle === c.targetHandle))),
      { id, source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }]);
    setDirty(true);
  };

  /** a node id not in use: the type's last word, numbered (`taken` adds ids being made at once) */
  const freeId = (type: string, taken: Set<string>) => {
    const base = type.split('.').pop()!.replace(/[^A-Za-z0-9]/g, '') || 'node';
    let n = 1, id = /^[A-Za-z]/.test(base) ? base : `n${base}`;
    const root = id;
    while (taken.has(id)) id = `${root}${++n}`;
    taken.add(id);
    return id;
  };
  /** the middle of the canvas as it stands (a dock's pane or a window), on the screen */
  const middle = () => {
    const r = stageRef.current?.getBoundingClientRect();
    return { x: r ? r.left + r.width / 2 : innerWidth / 2, y: r ? r.top + r.height / 2 : innerHeight / 2 };
  };
  /** a node added where `at` is on the canvas (default: its middle), the only one selected */
  const add = (def: NodeDef, at?: { x: number; y: number }) => {
    remember();
    const id = freeId(def.type, new Set(nodes.map((x) => x.id)));
    const c = at ?? (() => { const m = flow.screenToFlowPosition(middle()); return { x: m.x - 100, y: m.y - 40 }; })();
    setNodes((ns) => [...ns.map((x) => (x.selected ? { ...x, selected: false } : x)),
      { id, type: 'g', position: c, selected: true, data: { inst: { id, type: def.type }, linked: new Set(), types: {}, onConst, issue: undefined } }]);
    setDirty(true);
    return id;
  };

  // ---- copy, cut, paste, duplicate (Ctrl or ⌘ with C, X, V, D): the selected nodes with the wires among them and the
  // selected comment boxes; pasted where the pointer is over the canvas (else beside where they were), new ids
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const clipOf = (): Clip | null => {
    const ns = gnodes.filter((n) => n.selected), cs = nodes.filter((n): n is CNode => n.type === 'note' && !!n.selected);
    if (!ns.length && !cs.length) return null;
    const ids = new Set(ns.map((n) => n.id));
    return {
      nodes: ns.map((n) => n.data.inst),
      layout: Object.fromEntries(ns.map((n) => [n.id, [n.position.x, n.position.y] as [number, number]])),
      links: edges.filter((e) => ids.has(e.source) && ids.has(e.target)).map((e) => `${e.source}.${e.sourceHandle} -> ${e.target}.${e.targetHandle}`),
      comments: cs.map(commentOf),
    };
  };
  const put = (c: Clip, atPointer: boolean) => {
    const xs = [...Object.values(c.layout).map((p) => p[0]), ...c.comments.map((k) => k.at[0])];
    const ys = [...Object.values(c.layout).map((p) => p[1]), ...c.comments.map((k) => k.at[1])];
    if (!xs.length) return;
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const to = atPointer && pointer.current ? flow.screenToFlowPosition(pointer.current) : { x: x0 + 40, y: y0 + 40 };
    const dx = to.x - x0, dy = to.y - y0;
    remember();
    const taken = new Set(nodes.map((n) => n.id));
    const ren = new Map<string, string>();
    for (const inst of c.nodes) ren.set(inst.id, freeId(inst.type, taken));
    const fresh: ANode[] = [
      ...c.comments.map((k) => { let i = 1; while (taken.has(`note${i}`)) i++; taken.add(`note${i}`); return { ...noteNode({ ...k, id: `note${i}`, at: [k.at[0] + dx, k.at[1] + dy, k.at[2], k.at[3]] }), selected: true }; }),
      ...c.nodes.map((inst): GNode => {
        const id = ren.get(inst.id)!, [x, y] = c.layout[inst.id] ?? [x0, y0];
        return { id, type: 'g', position: { x: x + dx, y: y + dy }, selected: true, data: { inst: { ...inst, id }, linked: new Set(), types: {}, onConst, issue: undefined } };
      }),
    ];
    const wires: Edge[] = c.links.flatMap((l) => {
      const m = LINK.exec(l);
      const a = m && ren.get(m[1]), b = m && ren.get(m[3]);
      return m && a && b ? [{ id: `${a}.${m[2]} -> ${b}.${m[4]}`, source: a, sourceHandle: m[2], target: b, targetHandle: m[4] }] : [];
    });
    // (comment boxes first, so they draw behind)
    setNodes((ns) => [...fresh.filter((n) => n.type === 'note'), ...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), ...fresh.filter((n) => n.type !== 'note')]);
    setEdges((es) => [...es, ...wires]);
    setDirty(true);
  };
  const copy = () => { const c = clipOf(); if (c) setClip(c); return c; };
  const cut = () => { const c = copy(); if (!c) return; remember(); const gone = new Set([...c.nodes.map((n) => n.id), ...c.comments.map((k) => k.id)]); setNodes((ns) => ns.filter((n) => !gone.has(n.id))); setEdges((es) => es.filter((e) => !gone.has(e.source) && !gone.has(e.target))); setDirty(true); };
  const paste = () => { const c = getClip(); if (c) put(c, true); };
  const duplicate = () => { const c = clipOf(); if (c) put(c, false); };

  /** a comment box round the selected nodes (Unreal's C), or where the pointer is (else the middle) */
  const comment = (at?: { x: number; y: number }) => {
    const sel = gnodes.filter((n) => n.selected);
    let box: [number, number, number, number];
    if (sel.length && !at) {
      const x0 = Math.min(...sel.map((n) => n.position.x)), y0 = Math.min(...sel.map((n) => n.position.y));
      const x1 = Math.max(...sel.map((n) => n.position.x + (n.measured?.width ?? 200))), y1 = Math.max(...sel.map((n) => n.position.y + (n.measured?.height ?? 80)));
      box = [x0 - 24, y0 - 52, x1 - x0 + 48, y1 - y0 + 76];
    } else {
      const p = flow.screenToFlowPosition(at ?? pointer.current ?? middle());
      box = [p.x, p.y, 360, 220];
    }
    remember();
    let i = 1;
    while (nodes.some((n) => n.id === `note${i}`)) i++;
    const c = noteNode({ id: `note${i}`, text: 'Comment', at: box.map(Math.round) as [number, number, number, number] }, true);
    setNodes((ns) => [c, ...ns.map((n) => (n.selected ? { ...n, selected: false } : n))]);
    setDirty(true);
  };

  // ---- dragging a comment box carries the nodes inside it
  const carried = useRef(new Map<string, { x: number; y: number; by: string }>());
  const dragFrom = useRef(new Map<string, { x: number; y: number }>());
  const onDragStart = (dragged: ANode[]) => {
    remember();
    carried.current.clear();
    dragFrom.current.clear();
    const moving = new Set(dragged.map((d) => d.id));
    for (const c of dragged) {
      if (c.type !== 'note') continue;
      const w = c.width ?? c.measured?.width ?? 0, h = c.height ?? c.measured?.height ?? 0;
      dragFrom.current.set(c.id, { ...c.position });
      for (const n of gnodes) {
        if (moving.has(n.id) || carried.current.has(n.id)) continue;
        const nw = n.measured?.width ?? 200, nh = n.measured?.height ?? 80;
        if (n.position.x >= c.position.x && n.position.y >= c.position.y && n.position.x + nw <= c.position.x + w && n.position.y + nh <= c.position.y + h) {
          carried.current.set(n.id, { x: n.position.x, y: n.position.y, by: c.id });
        }
      }
    }
  };
  const onDrag = (dragged: ANode[]) => {
    if (!carried.current.size) return;
    const by = new Map<string, { dx: number; dy: number }>();
    for (const d of dragged) { const f = dragFrom.current.get(d.id); if (f) by.set(d.id, { dx: d.position.x - f.x, dy: d.position.y - f.y }); }
    setNodes((ns) => ns.map((n) => {
      const c = carried.current.get(n.id), o = c && by.get(c.by);
      return c && o ? { ...n, position: { x: c.x + o.dx, y: c.y + o.dy } } : n;
    }));
  };

  // ---- the node search: a wire let go in empty space (the nodes that fit it, wired on), or a right-click on the canvas
  const [search, setSearch] = useState<SearchAt | null>(null);
  const fitPin = (def: NodeDef, from: NonNullable<SearchAt['from']>) => {
    const t = from.type as PinType;
    const ok = (p: PinDef) => !p.constant && (p.type === 'exec') === (t === 'exec') && (t === 'exec' || (from.side === 'out' ? canFlow(t, p.type) : canFlow(p.type, t)));
    return (from.side === 'out' ? def.inputs : def.outputs).find(ok);
  };
  const searchItems = useMemo(() => (search?.from ? NODES.filter((d) => fitPin(d, search.from!)) : NODES),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search]);
  /** the search closed: the canvas takes the keys back, so ⌘Z and the rest go on working without a click */
  const endSearch = () => { setSearch(null); stageRef.current?.focus({ preventScroll: true }); };
  const pick = (d: NodeDef | 'comment') => {
    const s = search;
    endSearch();
    if (!s) return;
    if (d === 'comment') { comment({ x: s.x, y: s.y }); return; }
    const p = flow.screenToFlowPosition({ x: s.x, y: s.y });
    // (its pin by where the wire was let go: a node taking the wire to the right of it, one giving it to the left)
    const id = add(d, s.from?.side === 'in' ? { x: p.x - 220, y: p.y - 40 } : { x: p.x, y: p.y - 40 });
    const f = s.from, pin = f && fitPin(d, f);
    if (f && pin) {
      const c: Connection = f.side === 'out' ? { source: f.node, sourceHandle: f.pin, target: id, targetHandle: pin.name } : { source: id, sourceHandle: pin.name, target: f.node, targetHandle: f.pin };
      // (after the node is in: its pins are measured on the next frame)
      setTimeout(() => link(c), 0);
    }
  };

  const save = async () => {
    if (!graphFile) return;
    setStatus('Saving…');
    const r = await fetch('/__graphs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: graphFile, graph }) });
    const j = await r.json() as { ok: boolean; error?: string; issues?: Issue[] };
    setStatus(j.error ? `Not saved: ${j.error}` : j.ok ? 'Saved and compiled: the game runs it from its next load' : 'Saved; it has errors, so the game keeps the last good version');
    if (!j.error) { setDirty(false); setList((l) => l.map((x) => (x.file === graphFile ? { ...x, graph } : x))); }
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
    // (made with an entity selected and the list following it: a graph for its kind)
    const g: GraphFile = { graph: id, title: id, ...(kind ? { for: [kind] } : {}), nodes: [{ id: 'start', type: 'event.start' }], links: [] };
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
    setList((l) => l.map((x) => (x.file === graphFile ? { ...x, graph: g } : x)));
    setDirty(true);
  };
  const [jsonText, setJsonText] = useState('');
  const [jsonErr, setJsonErr] = useState('');
  const [tab, setTab] = useState<'graph' | 'json'>('graph');
  const [lib, setLib] = useState(true);
  const [ctl, setCtl] = useState(false);
  // (a narrow place opens on the graph, its list shut; along the bottom there is room for the details as well)
  useEffect(() => { if (!doc) { const w = stageRef.current?.parentElement?.clientWidth ?? 999; setLib(w >= 520); setCtl(at === 'bottom' && w >= 1100); } }, [at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [help, setHelp] = useState(false);
  const live = useLive((s) => s.live), setLive = useLive((s) => s.set);
  useEffect(() => { if (tab === 'json') { setJsonText(JSON.stringify({ ...graph, layout: undefined }, null, 2)); setJsonErr(''); } }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const relayout = () => {
    const pos = layout({ ...graph, layout: undefined });
    remember();
    // (the comment boxes stay where they are)
    setNodes((ns) => ns.map((n) => (pos[n.id] ? { ...n, position: { x: pos[n.id][0], y: pos[n.id][1] } } : n)));
    setDirty(true);
    setTimeout(() => flow.fitView({ padding: fitPad, duration: 250 }), 30);
  };
  const fitAll = () => { void flow.fitView({ padding: fitPad, duration: 250 }); };
  // (Kobina, 12 Dec 2026: the graph re-fits when its window, or its dock, changes size, once the size has settled;
  // a hidden stage, minimised or not yet shown, is skipped, so coming back at the same size keeps the view)
  const fitRef = useRef(fitAll);
  fitRef.current = fitAll;
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let w = -1, h = -1, t = 0;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width < 40 || height < 40) { if (w < 0) w = h = 0; return; }
      const first = w < 0, same = Math.abs(width - w) < 2 && Math.abs(height - h) < 2;
      w = width; h = height;
      if (first || same) return;
      clearTimeout(t);
      t = window.setTimeout(() => fitRef.current(), 150);
    });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  const sel = gnodes.find((n) => n.selected);
  const selDef = sel && BY_TYPE.get(sel.data.inst.type);
  const shown = NODES.filter((d) => !find || `${d.type} ${d.title} ${d.doc}`.toLowerCase().includes(find.toLowerCase()));
  const cats = [...new Set(shown.map((d) => d.category))];
  const errors = result.issues.filter((i) => i.level === 'error').length, warns = result.issues.length - errors;
  const goTo = (id?: string) => { const n = id && nodes.find((x) => x.id === id); if (n) flow.setCenter(n.position.x + 110, n.position.y + 50, { zoom: 1.1, duration: 300 }); };

  // the list: with an entity selected (and following it) the graphs for its kind only; otherwise
  // every graph, then the nodes to add
  const listed = kind ? ofKind(kind) : list;
  const none = !!kind && !listed.length && !graphFile;      // (a graph with changes not saved stays open)
  const graphButton = (l: Listed) => (
    <button type="button" key={l.file} className={`gx-graph ${l.file === file ? 'on' : ''}`} title={l.graph?.doc ?? l.file} onClick={() => setFile(l.file)}>
      <span>{l.graph?.title ?? l.file}</span><small>{l.graph?.graph ?? l.error ?? ''}</small>
    </button>
  );
  const keep = useKeeps('graphs'), found = list.filter((l) => !doc || keep(l.graph?.title ?? l.file, l.graph?.graph, l.file));
  const listItems: Items = [
    kind ? group(entity!.name, [custom('mine', () => (
      <div className="gx-list">
        {listed.map(graphButton)}
        {!listed.length && <p className="gx-none">No graph is written for “{kind}” yet: + makes one for it.</p>}
      </div>
    ))], { tone: 'selection', key: 'mine' })
      : group(`Graphs · ${list.length}`, [custom('graphs', () => <div className="gx-list">{found.map(graphButton)}{!found.length && <p className="gx-none">No graph matches.</p>}</div>)], { tone: 'plain', key: 'graphs' }),
  ];
  const nodeItems: Items = [
    !none && group('Add a node', [
      custom('find', () => <input className="gx-find" placeholder="Find a node…" value={find} onChange={(e) => setFind(e.target.value)} />),
      ...cats.map((c) => section(c[0].toUpperCase() + c.slice(1), [custom(`cat-${c}`, () => (
        <div className="gx-list">{shown.filter((d) => d.category === c).map((d) => (
          <button type="button" key={d.type} className="gx-add" title={d.doc} onClick={() => add(d)}>
            <span className="gx-dot" style={{ background: CAT_COLOUR[d.category] }} /><span>{d.title}</span><small>{d.type}</small>
          </button>
        ))}</div>
      ))], { key: `cat-${c}`, open: !!find || c === 'events' || c === 'values' })),
    ], { tone: 'plain', key: 'add' }),
  ];

  // the details: the node selected (or the graph), its pins, the variables, the issues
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
        row('Nodes', String(gnodes.length)),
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
      <textarea className="gx-vars" spellCheck={false} defaultValue={JSON.stringify(meta.vars ?? {}, null, 1)} key={graphFile}
        onChange={(e) => { try { setMeta({ ...meta, vars: JSON.parse(e.target.value) }); setDirty(true); } catch { /* typing */ } }} />
    ))], { tone: 'plain', key: 'vars', open: !!meta.vars && Object.keys(meta.vars).length > 0 }),
  ];

  // (keys pressed in the tab are its own: Delete removes nodes, not the entity selected in the world, and a letter is
  // not a tool's key; Ctrl or ⌘ with a key is the editor's still: save, undo)
  const ownKeys = (e: RKeyboardEvent) => {
    if (e.key === 'Escape' && help) { setHelp(false); e.stopPropagation(); return; }
    // (on the canvas, not typing in a field: the graph's own undo, clipboard and comment keys)
    const t = e.target as HTMLElement;
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
    if (!typing && tab === 'graph' && !none && t.closest('.gx-stage')) {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      const run = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f(); };
      if (mod && k === 'z') return run(e.shiftKey ? redo : undo);
      if (mod && k === 'y') return run(redo);
      if (mod && k === 'c') return run(() => { copy(); });
      if (mod && k === 'x') return run(cut);
      if (mod && k === 'v') return run(paste);
      if (mod && k === 'd') return run(duplicate);
      if (mod && k === 'a') return run(() => setNodes((ns) => ns.map((n) => (n.selected ? n : { ...n, selected: true }))));
      if (!mod && !e.altKey && k === 'c') return run(() => comment());
    }
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  };

  const title = none ? entity!.name : (meta.title ?? meta.graph);
  // (in a tab of its own its keys work wherever the focus is, but in a field)
  const keysNow = useRef<(e: KeyboardEvent) => void>(() => {});
  keysNow.current = (e0) => {
    const e = docKey('graph', e0);
    if (frameTakes(e0) || document.querySelector('.gx-search')) return;
    const t = e.target as HTMLElement | null, mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const run = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f(); };
    if (mod && k === 's') return run(() => { if (dirty) void save(); });
    if (help) { if (e.key === 'Escape') run(() => setHelp(false)); return; }
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.key === 'Escape') return run(closeGraphs);
    if (tab !== 'graph' || none) return;
    if (mod && k === 'z') return run(e.shiftKey ? redo : undo);
    if (mod && k === 'y') return run(redo);
    if (mod && k === 'c') return run(() => { copy(); });
    if (mod && k === 'x') return run(cut);
    if (mod && k === 'v') return run(paste);
    if (mod && k === 'd') return run(duplicate);
    if (mod && k === 'a') return run(() => setNodes((ns) => ns.map((n) => (n.selected ? n : { ...n, selected: true }))));
    if (mod || e.altKey) return;
    if (k === 'c') return run(() => comment());
    if (k === 'a') return run(addAt);
    if (k === 'f') return run(fitAll);
  };
  const addAt = () => { const p = middle(); setSearch({ x: p.x, y: p.y }); };
  const inFront = !!doc?.front;
  useEffect(() => {
    if (!inFront) return;
    const down = (e: KeyboardEvent) => keysNow.current(e);
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, [inFront]);

  /** this graph as a script of the project's, opened beside it. The graph is left as it is */
  const toScript = async (): Promise<void> => {
    const [{ fromGame }, play, { openScripts }] = await Promise.all([import('../scripts/graph/fromGame'), import('../scripts/play'), import('../scripts/Scripts')]);
    const { text, left } = fromGame(graph), base = graph.graph.replace(/[^a-z0-9]+/g, '-'); await play.refresh();
    const { files } = play.useScripts.getState(); let file = `${base}.js`; for (let i = 2; files.includes(file); i++) file = `${base}-${i}.js`;
    await play.add(file, text); if (!play.useScripts.getState().files.includes(file)) { setStatus(play.useScripts.getState().note || 'The script was not made'); return; }
    openScripts(file); setStatus(`Made ${file}.${left.length ? ` Only noted in it, as a script cannot do them yet: ${left.join(', ')}.` : ''} The graph still runs: use one or the other`);
  };
  const newGraph = naming !== null && (
    <NameBox title={kind ? `New graph for “${kind}”` : 'New graph'} example="vehicle.boost" note="What it is about, then what it does" tidy={(v) => v.toLowerCase()} issue={nameIssue} make={fresh} close={() => setNaming(null)} />
  );
  const stage = (
    <div className="gx-stage" ref={stageRef} tabIndex={-1}
      onPointerMove={(e) => { pointer.current = { x: e.clientX, y: e.clientY }; }} onPointerLeave={() => { pointer.current = null; }}>
      {none ? (
        <div className="gx-empty">
          <Workflow size={22} />
          <p>No graph is written for “{kind}” yet.<br />Its settings are in Properties.</p>
          <div className="gx-newacts">
            <button type="button" className="gx-chip" onClick={() => { setLib(true); setNaming(''); }}><Plus size={13} /> New graph</button>
            <button type="button" className="gx-chip" onClick={() => setFollow(false)}>Every graph</button>
          </div>
        </div>
      ) : tab === 'graph' ? (
        <ReactFlow
          nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
          onNodesChange={(c) => {
            if (c.some((x) => x.type === 'remove')) remember('delete');
            onNodesChange(c);
            if (c.some((x) => x.type === 'position' || x.type === 'remove' || (x.type === 'dimensions' && x.resizing !== undefined))) setDirty(true);
          }}
          onEdgesChange={(c) => { if (c.some((x) => x.type === 'remove')) remember('delete'); onEdgesChange(c); if (c.some((x) => x.type === 'remove')) setDirty(true); }}
          onConnect={onConnect} isValidConnection={isValidConnection}
          onNodeDragStart={(_e, _n, ns) => onDragStart(ns)} onNodeDrag={(_e, _n, ns) => onDrag(ns)}
          onConnectEnd={(ev, cs) => {
            if (cs.isValid || cs.toHandle || !cs.fromNode || !cs.fromHandle || cs.fromNode.type !== 'g') return;
            const p = 'changedTouches' in ev ? ev.changedTouches[0] : ev;
            const side = cs.fromHandle.type === 'source' ? 'out' : 'in';
            const type = typeAt(cs.fromNode.id, cs.fromHandle.id, side);
            if (type) setSearch({ x: p.clientX, y: p.clientY, from: { node: cs.fromNode.id, pin: cs.fromHandle.id ?? '', side, type } });
          }}
          onPaneContextMenu={(e) => { e.preventDefault(); setSearch({ x: e.clientX, y: e.clientY }); }}
          elevateNodesOnSelect={false}
          multiSelectionKeyCode={MULTI} selectionKeyCode={MULTI}
          deleteKeyCode={doc && !doc.front ? null : ['Backspace', 'Delete']} colorMode="dark" fitView fitViewOptions={{ padding: fitPad }} minZoom={0.08} proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1.5} color="rgba(255,255,255,.16)" />
        </ReactFlow>
      ) : (
        <div className="gx-json">
          <textarea spellCheck={false} value={jsonText} onChange={(e) => fromJson(e.target.value)} aria-label="The graph as JSON" />
          <p className={jsonErr ? 'bad' : ''}>{jsonErr ? `Not a graph yet: ${jsonErr}` : 'The graph as its file has it (without places). Paste a graph here, written by hand or by an AI from docs/game/nodes.md: it is checked at once and laid out by its flow.'}</p>
        </div>
      )}
      {search && <NodeSearch at={search} items={searchItems} comment={!search.from} onPick={pick} onClose={endSearch} />}
    </div>
  );
  const state = !list.some((l) => l.file === graphFile && l.graph) ? <span>{list.length ? 'No graph open' : 'Listing the graphs…'}</span>
    : <span className={errors ? 'bad' : warns ? 'warn' : 'ok'}>{errors ? `${errors} error${errors === 1 ? '' : 's'}` : warns ? `${warns} warning${warns === 1 ? '' : 's'}` : 'Compiles'}</span>;
  const count = `${gnodes.length} node${gnodes.length === 1 ? '' : 's'} · ${edges.length} wire${edges.length === 1 ? '' : 's'}`;
  const helpBox = help && (
    <div className="veh-help-scrim gx-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setHelp(false); }}>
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
  );
  if (doc) {
    const B = (id: string, name: string, icon: string, run: () => void, x: Partial<PTool> = {}): PTool => ({ id, name, icon, on: false, run, off: none ? 'no graph is open' : tab === 'json' ? 'the graph is shown as JSON' : undefined, ...x });
    return (
      <DocShell kit={kit} front={doc.front} title="Graphs" icon="graphs" label="Graphs" className="gx-doc" close={closeGraphs}
        bar={<>
          <ViewSwitch at="tab" />
          <button type="button" className="fr-ib" aria-disabled={!past.current.length} onClick={undo} {...tipAttrs({ name: 'Undo', key: keyHere('⌘Z') })}><Icon name="undo" /></button>
          <button type="button" className="fr-ib" aria-disabled={!future.current.length} onClick={redo} {...tipAttrs({ name: 'Redo', key: keyHere('⇧⌘Z') })}><Icon name="redo" /></button>
          <SaveButton dirty={dirty && !!graphFile} onSave={() => void save()} keys="⌘S" hint="Save the graph and compile every graph: the game runs them from its next load" />
        </>}
        tool={{ icon: 'graphs', name: title || 'Graphs' }}
        hint="Drag from a pin to a pin of its colour to wire them · right-click adds a node · Ctrl or ⌘ and a drag boxes nodes in"
        chips={!none && (
          <div className="fmod-tools" role="tablist" aria-label="Graph or JSON">
            <button type="button" role="tab" aria-selected={tab === 'graph'} className={tab === 'graph' ? 'on' : ''} onClick={() => setTab('graph')}>Graph</button>
            <button type="button" role="tab" aria-selected={tab === 'json'} className={tab === 'json' ? 'on' : ''} title="The graph as JSON: paste one written by hand or by an AI" onClick={() => setTab('json')}>JSON</button>
          </div>
        )}
        list={{ title: kind ? 'Its graphs' : `Graphs · ${list.length}`, icon: 'graphs', find: kind ? undefined : 'Search the graphs', node: <div className="gx-pane">{newGraph}<PaneName.Provider value={kind ? null : `Graphs · ${list.length}`}><Panel body items={listItems} /></PaneName.Provider></div>, acts: <>
          <button type="button" className={`fr-ib ${follow ? 'on' : ''}`} aria-pressed={follow} aria-label="Follow the selection" onClick={() => setFollow(!follow)}
            {...tipAttrs({ name: 'Follow the selection', hint: follow ? 'Something selected in the city shows its own graphs only' : 'Every graph is listed' })}>{follow ? <Pin size={15} /> : <PinOff size={15} />}</button>
          <button type="button" className="fr-ib" aria-label="A new graph" onClick={() => setNaming(naming === null ? '' : null)} {...tipAttrs({ name: kind ? `A new graph for “${kind}”` : 'A new graph' })}><Plus size={15} /></button>
        </> }}
        tabs={{ details: { title: 'Details', icon: 'fr.props', node: <Panel body items={ctlItems} /> }, nodes: { title: 'Nodes', icon: 'gx.nodes', node: <Panel body items={nodeItems} /> } }}
        view={
          <main className="viewport-host">
            {stage}
            <Palette items={[B('add', 'Add a node', 'plus', addAt, { key: 'A' }), B('note', 'Comment box', 'gx.note', () => comment(), { key: 'C', hint: 'Round the nodes selected, or on its own' }), null,
              B('lay', 'Lay out', 'gx.lay', relayout, { hint: 'The graph laid out again by its flow' }),
              B('script', 'Make a script of it', 'gx.script', () => void toScript(), { off: none ? 'no graph is open' : undefined, hint: 'The same in code, in Scripts. What a script cannot do yet is noted there; the graph stays as it is' }),
              B('live', 'Live values', 'gx.live', () => setLive(!live), { on: live, off: undefined, hint: live ? 'A value typed on a "Set game value" node is set in the running game at once' : 'Off: values on nodes wait for the graph to run' }),
              B('watch', 'Watch it run', 'gx.watch', toggleWatch, { on: watching, off: undefined, hint: watching ? 'The nodes light as the game reaches them, with what goes into them; the dot at a node\'s corner stops the game there' : 'Light the nodes as the running game reaches them, and stop at one' }),
              ...(held ? [B('go', 'Go on', 'fr.play', () => goOn(false), { off: undefined, hint: 'To the next stop' }), B('step', 'One node on', 'gx.step', () => goOn(true), { off: undefined })] : [])]} />
            <DocCamera tools={[B('out', 'Zoom out', 'gx.out', () => void flow.zoomOut({ duration: 120 }), { off: undefined }), B('in', 'Zoom in', 'gx.in', () => void flow.zoomIn({ duration: 120 }), { off: undefined }), B('fit', 'Fit the graph', 'gx.fit', fitAll, { key: 'F', off: undefined })]} />
          </main>
        }
        status={<><span className="gx-state">{state}</span><span>{count}</span><WatchNote /><span className="push-right gx-msg">{status}</span>
          <button type="button" className="status-tool-btn" title="Help" aria-label="Help" onClick={() => setHelp(true)}><CircleHelp size={14} /></button></>}>
        {helpBox}
      </DocShell>
    );
  }

  const bar = (
      <div className="gx-bar" role="toolbar" aria-label="Graphs">
        <button type="button" className={`gx-ib ${lib ? 'on' : ''}`} title={lib ? 'Hide the list' : 'Show the list'} aria-label="The list" onClick={() => setLib(!lib)}>
          {lib ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
        </button>
        {!none && (
          <div className="gx-seg" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'graph'} className={tab === 'graph' ? 'on' : ''} onClick={() => setTab('graph')}>Graph</button>
            <button type="button" role="tab" aria-selected={tab === 'json'} className={tab === 'json' ? 'on' : ''} title="The graph as JSON: paste one written by hand or by an AI" onClick={() => setTab('json')}>JSON</button>
          </div>
        )}
        <span className="gx-title" title={title}>{title}</span>
        <button type="button" className={`gx-ib ${follow ? 'on' : ''}`} aria-pressed={follow}
          title={follow ? 'Following the selection: an entity selected shows its own graphs only (click to show every graph)' : 'Every graph (click to follow the selection)'}
          onClick={() => setFollow(!follow)}>{follow ? <Pin size={15} /> : <PinOff size={15} />}</button>
        {!none && (
          <>
            <button type="button" className={`gx-chip ${live ? 'on' : ''}`} aria-pressed={live}
              title={live ? 'Live: a value typed on a "Set game value" node is set in the running game at once' : 'Live is off: values on nodes wait for the graph to run'}
              onClick={() => setLive(!live)}><Radio size={13} /> <span>Live</span></button>
            <button type="button" className={`gx-chip ${watching ? 'on' : ''}`} aria-pressed={watching} title="Watch it run: the nodes light as the game reaches them; the dot at a node's corner stops the game there" onClick={toggleWatch}><Icon name="gx.watch" size={13} /> <span>Watch</span></button>
            {held && <><button type="button" className="gx-chip on" title="On to the next stop" onClick={() => goOn(false)}><Icon name="fr.play" size={13} /> <span>Go on</span></button>
              <button type="button" className="gx-chip" title="One node on" onClick={() => goOn(true)}><Icon name="gx.step" size={13} /> <span>Step</span></button></>}
            <button type="button" className="gx-chip" title="Lay the graph out again by its flow" onClick={relayout}><LayoutGrid size={13} /> <span>Lay out</span></button>
            <button type="button" className={`gx-chip ${dirty ? 'on' : ''}`} disabled={!dirty || !graphFile} onClick={() => void save()}
              title={dirty ? 'Save the graph and compile every graph (the game runs them from its next load)' : 'Saved: nothing new to save'}><Icon name="save" size={13} /> {dirty ? 'Save' : 'Saved'}</button>
          </>
        )}
        <button type="button" className="gx-ib" title="Fit the graph in view" aria-label="Fit" onClick={fitAll}><Maximize size={15} /></button>
        <button type="button" className="gx-ib" title="Help" aria-label="Help" onClick={() => setHelp(true)}><CircleHelp size={15} /></button>
        <button type="button" className={`gx-ib ${ctl ? 'on' : ''}`} title={ctl ? 'Hide the details' : 'Show the details'} aria-label="The details" onClick={() => setCtl(!ctl)}>
          {ctl ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
        </button>
        <ViewSwitch at={at} />
      </div>
  );
  return (
    <div className="gx-tab" onKeyDown={ownKeys}>
      {low ? lowBar && createPortal(bar, lowBar) : bar}
      <div className="gx-main">
        {lib && (
          <aside className="gx-side gx-lib" aria-label="Graphs and nodes">
            <div className="gx-side-head"><span>{kind ? 'Its graphs' : <>Graphs <em>{list.length}</em></>}</span>
              <button type="button" className={`gx-ib ${naming !== null ? 'on' : ''}`} title={kind ? `A new graph for “${kind}”` : 'A new graph'} aria-label="A new graph" aria-expanded={naming !== null}
                onClick={() => setNaming(naming === null ? '' : null)}><Plus size={14} /></button></div>
            <div className="gx-side-body">
              {newGraph}
              <PaneName.Provider value={kind ? null : `Graphs · ${list.length}`}><Panel body items={[...listItems, ...nodeItems]} /></PaneName.Provider>
            </div>
          </aside>
        )}

        {stage}

        {ctl && (
          <aside className="gx-side gx-ctl" aria-label="Details">
            <div className="gx-side-head"><span>Details</span></div>
            <div className="gx-side-body"><Panel body items={ctlItems} /></div>
          </aside>
        )}
      </div>

      <div className="gx-statusbar" role="status">
        {state}
        <span className="veh-keep-sep" />
        <span>{count}</span>
        <WatchNote />
        {status && <><span className="veh-keep-sep" /><span className="gx-msg">{status}</span></>}
      </div>

      {helpBox}
    </div>
  );
}

const HELP: { title: string; rows: [string[], string][] }[] = [
  { title: 'Wiring', rows: [
    [['drag'], 'from a pin to a pin of its colour: a wire'],
    [['white'], 'exec wires say when: a chain starts at an event'],
    [['colour'], 'value wires carry a value: bool red, int teal, float green, vector yellow, text pink, vehicle and person blue'],
    [['Delete'], 'removes the wires and nodes selected'],
    [['let go'], 'a wire let go on the background: the nodes that take it, to add one wired on'],
  ] },
  { title: 'Editing', rows: [
    [['Ctrl', '⌘', 'Z'], 'undo; with Shift, or Y, redo'],
    [['Ctrl', '⌘', 'C'], 'copy the selected nodes, the wires among them and the selected comments; X cuts'],
    [['Ctrl', '⌘', 'V'], 'paste where the pointer is, in this graph or another'],
    [['Ctrl', '⌘', 'D'], 'duplicate the selected nodes beside them'],
    [['Ctrl', '⌘', 'A'], 'select everything'],
    [['C'], 'a comment box round the selected nodes (or where the pointer is); dragging it carries the nodes in it'],
    [['right-click'], 'on the background: find a node to add there, or a comment'],
  ] },
  { title: 'Picking', rows: [
    [['click'], 'picks a node'],
    [['Ctrl', '⌘'], 'with a click adds a node to the selection or takes it out; with a drag boxes nodes in'],
    [['drag'], 'on the background moves the view'],
  ] },
  { title: 'Nodes', rows: [
    [['click'], 'a node in the list adds it in the middle of the view'],
    [['value'], 'an input with no wire takes the value on the node'],
    [['events'], 'when the game starts, an action, a hit, someone knocked down…'],
    [['pure'], 'nodes with no white pins are worked out where they are used'],
  ] },
  { title: 'Game values', rows: [
    [['Set'], '"Set game value": the AC units\' fan speed, the wind … set in the game when the graph runs'],
    [['Live'], 'on: a value typed on a Set node is set in the running game at once, to try it'],
    [['read-out'], 'under a value node: the value in the game now'],
  ] },
  { title: 'Watching it run', rows: [
    [['Watch'], 'the nodes light as the running game reaches them, each with how many times and what went into it'],
    [['dot'], 'at a node\'s corner: the game stops there, and waits'],
    [['Go on'], 'to the next stop; the button beside it goes one node on'],
    [['saved'], 'what runs is the graph as it was when the game was loaded, not what has been drawn since'],
  ] },
  { title: 'An entity', rows: [
    [['select'], 'an entity in the world: the tab shows its graphs only'],
    [['pin'], 'follow the selection, or keep every graph listed'],
  ] },
  { title: 'Keeping it', rows: [
    [['Save'], 'writes the graph and compiles every graph; the game runs them from its next load'],
    [['issues'], 'checked as you draw; click one to go to its node'],
    [['JSON'], 'the graph as text: paste one an AI wrote from docs/game/nodes.md'],
    [['place'], 'the four small screens in the bar: in the dock, in a window, along the bottom, in a tab of their own'],
  ] },
];

/** the dock tab (src/vendor/sculptor/ui/dockTabs.ts): the game runs beside it */
export function GraphsTab() {
  if (useGraphs((s) => s.open)) return <div className="gx-away"><p>The graphs are open in a tab of their own.</p><button type="button" className="car-btn" onClick={() => bringFront(GRAPHS)}>Show it</button></div>;
  return <ReactFlowProvider><Editor /></ReactFlowProvider>;
}
