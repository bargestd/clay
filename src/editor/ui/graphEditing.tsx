// The graph editor's editing basics (Kobina, 12 Dec 2026, "start on the editing basics"): comment boxes, the node
// search that opens where a wire is let go in empty space or the canvas is right-clicked, and the clipboard nodes are
// copied to. GraphEditor.tsx wires them in, with its undo and redo.
//
// Cost: editor only (the shipped build has no editor); nothing in the game's frame.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { MessageSquare } from 'lucide-react';
import type { GraphComment, NodeDef, NodeInst } from '../../game/graph/types';

// ---------------------------------------------------------------------------------------------------- comment boxes

/** a comment box's colours (Unreal's comment, Blender's frame): the first is the default */
export const NOTE_COLOURS = ['#6d737b', '#3a7bd5', '#3fa34d', '#d4a72c', '#c27c2c', '#c0392b', '#8e5bd0'];

export interface CData extends Record<string, unknown> {
  text: string;
  colour?: string;
  /** made just now: its title is being typed */
  fresh?: boolean;
  onText(id: string, text: string): void;
  onColour(id: string, colour: string): void;
  /** a resize is about to start (one undo step) */
  onBegin(): void;
}
export type CNode = Node<CData, 'note'>;

/** a comment box: a titled frame behind the nodes; dragging it carries the nodes inside it (GraphEditor), its edges and
 *  corners size it while it is selected, a double-click on its title renames it */
export function CommentNode({ id, data, selected }: NodeProps<CNode>) {
  const [edit, setEdit] = useState(!!data.fresh);
  const colour = data.colour ?? NOTE_COLOURS[0];
  const done = (el: HTMLInputElement) => { data.onText(id, el.value.trim()); setEdit(false); };
  return (
    <div className={`gx-note ${selected ? 'gx-note-sel' : ''}`} style={{ '--note': colour } as CSSProperties}>
      <NodeResizer isVisible={selected} minWidth={160} minHeight={80} color={colour} onResizeStart={() => data.onBegin()}
        lineClassName="gx-note-line" handleClassName="gx-note-handle" />
      <div className="gx-note-head" onDoubleClick={() => setEdit(true)} title="Double-click to rename; drag to move it and the nodes in it">
        <MessageSquare size={13} />
        {edit ? (
          <input className="nodrag" autoFocus defaultValue={data.text} aria-label="The comment"
            onFocus={(e) => e.target.select()}
            onBlur={(e) => done(e.target)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
        ) : <span>{data.text || 'Comment'}</span>}
        {selected && !edit && (
          <span className="gx-note-swatches nodrag">
            {NOTE_COLOURS.map((c) => (
              <button key={c} type="button" style={{ background: c }} className={c === colour ? 'on' : ''} aria-label={`Colour ${c}`}
                onClick={(e) => { e.stopPropagation(); data.onColour(id, c); }} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

/** a comment box as the graph's file keeps it */
export const commentOf = (n: CNode): GraphComment => ({
  id: n.id, text: n.data.text,
  at: [Math.round(n.position.x), Math.round(n.position.y), Math.round(n.width ?? n.measured?.width ?? 320), Math.round(n.height ?? n.measured?.height ?? 200)],
  ...(n.data.colour && n.data.colour !== NOTE_COLOURS[0] ? { colour: n.data.colour } : {}),
});

// ---------------------------------------------------------------------------------------------------- the clipboard

/** what Copy keeps: the nodes with their places, the wires among them, the comments; any graph of this page can take it */
export interface Clip { nodes: NodeInst[]; layout: Record<string, [number, number]>; links: string[]; comments: GraphComment[] }
let clip: Clip | null = null;
export const getClip = () => clip;
export function setClip(c: Clip): void {
  clip = c;
  // (and as text, for the JSON tab or an AI: best effort, the page may not have the clipboard's permission)
  try { void navigator.clipboard?.writeText(JSON.stringify({ accraGraphNodes: c }, null, 1)).catch(() => {}); } catch { /* none */ }
}

// ---------------------------------------------------------------------------------------------------- the node search

export interface SearchAt {
  /** where it opens, on the screen */
  x: number; y: number;
  /** a wire let go in empty space: the pin it came from, and its type */
  from?: { node: string; pin: string; side: 'out' | 'in'; type: string };
}

/** the node search: a field and the nodes that fit, by category; arrows move, Enter adds, Esc or a click outside closes */
export function NodeSearch({ at, items, comment, onPick, onClose }: {
  at: SearchAt; items: readonly NodeDef[]; comment: boolean; onPick(d: NodeDef | 'comment'): void; onClose(): void;
}) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((d) => !s || `${d.title} ${d.type} ${d.category}`.toLowerCase().includes(s));
  }, [items, q]);
  const rows: (NodeDef | 'comment')[] = useMemo(() => [...(comment && (!q || 'comment'.includes(q.trim().toLowerCase())) ? ['comment' as const] : []), ...found], [comment, q, found]);
  useEffect(() => { setI(0); }, [q]);
  useEffect(() => {
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as globalThis.Node)) onClose(); };
    addEventListener('pointerdown', out, true);
    return () => removeEventListener('pointerdown', out, true);
  }, [onClose]);
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [i]);
  const keys = (e: RKeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(rows.length - 1, x + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const r = rows[i]; if (r) onPick(r); }
  };
  // (on the screen: opened by the pointer, kept inside the page)
  const W = 280, H = 360;
  const left = Math.max(8, Math.min(at.x, innerWidth - W - 8)), top = Math.max(8, Math.min(at.y, innerHeight - H - 8));
  let lastCat = '';
  // (over the page, in Clay's tokens: inside a window, whose glass makes it the frame of anything fixed, it would sit in
  // the window and scroll it when its field takes the focus)
  return createPortal(<div className="ctx-root">
    <div ref={ref} className="gx-search" style={{ left, top, width: W, maxHeight: H }} role="dialog" aria-label="Add a node" onKeyDown={keys}
      onContextMenu={(e) => e.preventDefault()}>
      <input autoFocus placeholder={at.from ? `A node that takes ${at.from.side === 'out' ? 'this' : 'its value from'}: ${at.from.type}` : 'Find a node…'}
        value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a node" />
      <div className="gx-search-list">
        {rows.length === 0 && <p className="gx-search-none">No node fits{q ? ` “${q}”` : ''}.</p>}
        {rows.map((r, k) => {
          const cat = r === 'comment' ? '' : r.category;
          const head = cat !== lastCat ? (lastCat = cat) : null;
          return (
            <div key={r === 'comment' ? '@comment' : r.type}>
              {head && <div className="gx-search-cat">{head}</div>}
              <button type="button" className={k === i ? 'on' : ''} onPointerEnter={() => setI(k)} onClick={() => onPick(r)}
                title={r === 'comment' ? 'A box with a title round nodes, to say what a part of the graph does' : r.doc}>
                {r === 'comment' ? <><b>Comment</b><kbd>C</kbd></> : <><b>{r.title}</b><small>{r.type}</small></>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  </div>, document.body);
}
