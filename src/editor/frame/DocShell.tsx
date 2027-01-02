// The frame round every document that is not the city: a model, a vehicle, the people, the blocks, the graphs (Kobina,
// 26 Dec 2026). The same places as the city's own: the options bar, the list on the left, the toolbox and the camera over
// the view, one dock on the right with its rail, the status bar. What goes in each is the editor's; its undo, redo and
// Save go up into the top bar. On a page with no top bar (Adam's sandbox) they get a row here, with the title and a close.
// One that is not in front stays as it is, out of sight and out of reach (`front`); its keys and its drawing are its own to
// stop.
import { useLayoutEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDockLayout } from '@sculptor/state/dockLayout';
import { Icon } from '@sculptor/ui/icons';
import { FloatingDockWindows, KitCtx, KitPortals, useBarOn, type DockKit } from '../ui/dockFloat';
import ToolTips, { tipAttrs } from '../ui/ToolTip';
import { DockPanels, DockRail, ListPane, dockVars } from './DockSide';
import { KitLow } from './LowPane';
import { useDocs } from './docs';
import { keyHere } from './docKeys';
import { registerFrameIcons } from './icons';
import { startMotion } from './motion';
import { counted, setFind, useFind } from './listFind';
import { useFrame } from './prefs';
import type { PTool } from './Toolbox';
import { ViewBar } from './ViewBar';
import './font.css';
import './frame.css';
import './props.css';
import './menus.css';
import './docs.css';
import './docparts.css';
import './windows.css';

// (the frame's icons and its movement come with it, so a page that shows one window alone has both: playground/interiors.html had a lozenge for each
// icon, and strips whose choice jumped)
registerFrameIcons();
startMotion();

export interface ShellTab { title: string; icon: string; node: ReactNode; /** in its head: its own buttons, and how many it has */ acts?: ReactNode; count?: ReactNode }
export interface ShellProps {
  kit: DockKit;
  front: boolean;
  /** the document's name (a page with no top bar), and what the window is to a screen reader */
  title: string;
  icon: string;
  label: string;
  /** the tab last clicked or focused in (the panel groups' keys) */
  onTab?: (e: { target: EventTarget }) => void;
  className?: string;
  close(): void;
  /** undo, redo, Save and what goes with them, in the top bar; `bare`: those a page with no top bar has to have besides */
  bar?: ReactNode;
  bare?: ReactNode;
  /** the tool in hand, its options, and what to do next */
  tool?: { icon: string; name: string };
  options?: ReactNode;
  /** over the view at its top left, a small bar each: which side of the thing is shown, in what light */
  chips?: ReactNode;
  /** at the row's right end, whatever the tool: how the view is framed, whose keys */
  optionsEnd?: ReactNode;
  hint?: string;
  /** the frame's own list, for a window that wants one. `find`: a search over the list, what it looks for (the list keeps what matches: listFind.ts) */
  list?: ShellTab & { acts?: ReactNode; find?: string };
  tabs: Record<string, ShellTab>;
  /** the view: a `main.viewport-host` with what is over it */
  view: ReactNode;
  /** always under the view, over any tab put there */
  under?: ReactNode;
  status?: ReactNode;
  /** its questions and its help, over everything of its own */
  children?: ReactNode;
}

export function DocShell(p: ShellProps) {
  const { kit, tabs } = p;
  const q = useFind((s) => s.q[kit.id] ?? '');
  const head = p.list && counted(p.list.title);
  const list = p.list && (p.list.find ? { ...p.list, title: head!.name, node: <><Find id={kit.id} label={p.list.find} q={q} />{p.list.node}</> } : { ...p.list, title: head!.name });
  const bar = useDocs((s) => s.bar), widths = useDockLayout((s) => s.widths);
  const side = useFrame((s) => s.list), listOpen = useFrame((s) => s.listOpen), size = useFrame((s) => s.size), next = useFrame((s) => s.next), calm = useFrame((s) => s.calm);
  const docked = list && side === 'dock', options = useBarOn(kit), both = kit.rails === 'both', all: Record<string, ShellTab> = list ? { layers: list, ...tabs } : tabs;
  kit.info.clear();
  for (const [id, t] of Object.entries(all)) kit.info.set(id, { title: t.title, icon: t.icon, acts: t.acts, count: t.count });
  const ids = [...(docked ? ['layers'] : []), ...Object.keys(tabs)].join();
  useLayoutEffect(() => { kit.useDock.getState().install(ids ? ids.split(',') : []); }, [kit, ids]);
  return (
    <KitCtx.Provider value={kit}>
      <div className={`fr-docw clay ${bar ? '' : 'bare'} ${p.front ? '' : 'back'} ${calm ? 'fr-calm' : ''} ${p.className ?? ''}`} style={{ '--fr-tl': `${size}px` } as CSSProperties}
        role="region" aria-label={p.label} inert={!p.front} onPointerDownCapture={p.onTab} onFocusCapture={p.onTab} data-doc={kit.id}>
        {bar ? p.front && createPortal(p.bar, bar) : (
          <div className="fr-top">
            <ToolTips />
            <h2 className="fr-bare"><Icon name={p.icon} size={16} /> {p.title}</h2>
            <span className="fr-sp" />
            {p.bare}{p.bar}
            <button type="button" className="fr-ib" onClick={p.close} {...tipAttrs({ name: 'Close', key: 'Esc' })}><Icon name="x" /></button>
          </div>
        )}
        {options && <div className="tool-options">
          {p.tool && <span className="fr-o1"><Icon name={p.tool.icon} /><b>{p.tool.name}</b></span>}
          {p.options}
          {next && p.hint ? <span className="fr-next" title={p.hint}>{p.hint}</span> : <span className="fr-sp" />}
          {p.optionsEnd && <div className="fr-oend">{p.optionsEnd}</div>}
        </div>}
        <div className="workspace" data-kit={kit.id} style={dockVars(widths)}>
          {both && <DockRail side="left" />}
          {list && <ListPane title={list.title} acts={list.acts} count={head!.count && <small>{head!.count}</small>} />}
          {both && <DockPanels side="left" />}
          {p.view}
          {p.chips && <div className="fr-chips">{p.chips}</div>}
          <div className="fr-under">{p.under}<KitLow where="under" /></div>
          <KitLow where="bottom" />
          <DockPanels />
          {ids && <DockRail />}
        </div>
        {p.status && <footer className="statusbar">{p.status}</footer>}
        {p.front && <FloatingDockWindows />}
        <KitPortals nodes={Object.fromEntries(Object.entries(all).map(([id, t]) => [id, t.node]))} list={!!list && side === 'left' && listOpen} />
        {p.children}
      </div>
    </KitCtx.Provider>
  );
}

function Find({ id, label, q }: { id: string; label: string; q: string }) {
  return (
    <label className="fr-find" onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setFind(id, ''); } }}>
      <Icon name="search" size={13} />
      <input value={q} onChange={(e) => setFind(id, e.target.value)} placeholder="Search" aria-label={label} spellCheck={false} />
      {q && <button type="button" className="fr-ib" aria-label="Clear the search" onClick={() => setFind(id, '')}><Icon name="x" size={12} /></button>}
    </label>
  );
}

/** "Line (L)" as its name and its key */
export const labelled = (label: string): { name: string; key?: string } => {
  const m = /^(.*?) \(([^)]+)\)(?::.*)?$/.exec(label);
  return m ? { name: m[1], key: m[2] } : { name: label };
};
/** a button of a tools' table as the toolbox and the camera bar take it */
export const toolOf = (x: { id: string; icon?: string; label: string; hint?: string }, on: boolean, run: () => void, off?: string): PTool =>
  ({ id: x.id, icon: x.icon ?? x.id, hint: x.hint || undefined, ...labelled(x.label), on, run, off });

/** the camera's tools at the view's top right, and what else frames the view */
export function DocCamera({ tools, children }: { tools: PTool[]; children?: ReactNode }) {
  return (
    <ViewBar label="Camera">
      {tools.map((t) => (
        <button key={t.id} type="button" className={`fr-tl ${t.on ? 'on' : ''}`} aria-pressed={t.on} onClick={() => t.run()} {...tipAttrs({ name: t.name, key: keyHere(t.key), hint: t.hint })}><Icon name={t.icon} /></button>
      ))}
      {children}
    </ViewBar>
  );
}

/** Save, as the top bar has it */
export function SaveButton({ dirty, busy, onSave, hint, keys }: { dirty: boolean; busy?: boolean; onSave: () => void; hint?: string; keys?: string }) {
  return (
    <button type="button" className={`fr-save ${dirty ? 'dirty' : ''}`} aria-disabled={!dirty || busy} onClick={() => { if (dirty && !busy) onSave(); }}
      {...tipAttrs({ name: dirty ? 'Save' : 'Saved', key: keys, hint: dirty ? hint : 'Nothing new to save' })}>{busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
  );
}
