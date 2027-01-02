// Where scripts are written: one view or two beside each other, each with its tabs (./views.ts). A tab is carried along its row, to the other
// view, or to the right half of the only one, which makes the second. The last tab closed takes its view with it.
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import type { MenuSection } from '@sculptor/core/contextMenu';
import { Code, type CodeProps } from '../code/Code';
import { iconOf } from '../code/fileIcons';
import { drawn } from '../frame/drawn';
import { drag } from '../frame/resize';
import { CompactTabbedView } from '../ui/CompactTabbedView';
import { menuAt } from '../ui/dockFloat';
import { lastOf } from '../../script/files';
import { closeIn, fileMenu } from './acts';
import { openFile, type, useScripts } from './play';
import { Graph } from './graph/Graph';
import { asGraph, hasGraph, inHand, move, shared, split, take, useViews } from './views';
import './write.css';

registerIcon('sc.graph', drawn(['M3.500 5.500h6v5h-6zM14.500 13.500h6v5h-6z', 'M9.500 8h3.500c2 0 2 2 2 4c0 2 0 4-.500 4']));
registerIcon('sc.split', drawn(['M4 5.500h16v13H4z', 'M12 5.500v13']));
const KIND = 'application/x-clay-tab';
/** without its folders, but where another by that name is open beside it */
const short = (f: string, all: readonly string[]): string => (all.some((x) => x !== f && lastOf(x) === lastOf(f)) ? f : lastOf(f));
const now = (): void => { const f = inHand(); if (f !== useScripts.getState().file) void openFile(f); };

export function Write({ writes, props, empty }: { writes: boolean; props(file: string, inHand: boolean): Omit<CodeProps, 'path' | 'view' | 'menu'>; empty: ReactNode }) {
  const { views, at, share, graph } = useViews(), texts = useScripts((s) => s.texts), box = useRef<HTMLDivElement>(null), [over, setOver] = useState(-1);
  const put = (id: string, from: string, to: number, before: string | null): void => { move(id, Number(from) || 0, to, before); now(); };
  const menu = (i: number) => (id: string | null, p: { x: number; y: number }): void => { if (id) menuAt(fileMenu(id, writes, { at: i }), p); };
  // (over the code, not its row of tabs: the whole of the other view, or the right half of the only one)
  const where = (e: DragEvent, i: number): number => { if (!e.dataTransfer.types.includes(KIND)) return -1; if (views.length > 1) return i; const r = e.currentTarget.getBoundingClientRect(); return views[0].tabs.length > 1 && e.clientX > r.left + r.width / 2 ? 1 : 0; };
  const pull = (e: React.PointerEvent<HTMLElement>): void => { const w = box.current!.offsetWidth, was = share; let n = was; drag(e, (dx) => { n = Math.min(0.85, Math.max(0.15, was + dx / w)); box.current!.style.setProperty('--share', String(n)); }, () => shared(n)); };
  if (!views[0].tabs.length) return <p className="en-empty">{empty}</p>;
  return (
    <div className={`sc-views ${views.length > 1 ? 'two' : ''}`} ref={box} style={{ ['--share' as string]: share }}>
      {views.map((v, i) => {
        const t = texts[v.on];
        return (
          <section key={i} className={`sc-one ${i === at ? 'on' : ''}`} aria-label={views.length > 1 ? (i ? 'The right view' : 'The left view') : 'The code'} onFocusCapture={() => { take(i); now(); }} onPointerDownCapture={() => { take(i); now(); }}
            onDragOverCapture={(e) => { const to = (e.target as HTMLElement).closest('.ctv-head') ? -1 : where(e, i); if (to >= 0) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; } if (to !== over) setOver(to); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(-1); }}
            onDropCapture={(e) => { if ((e.target as HTMLElement).closest('.ctv-head')) { setOver(-1); return; } const to = where(e, i), [id, from] = e.dataTransfer.getData(KIND).split('\n'); setOver(-1); if (to < 0 || !id) return; e.preventDefault(); e.stopPropagation(); if (to !== Number(from)) put(id, from, to, null); }}>
            <CompactTabbedView className="sc-tabs" paneClassName="sc-pane" ariaLabel="Open scripts" activeId={v.on} onActiveChange={(f) => { take(i); void openFile(f); }} onClose={(f) => closeIn(i, [f])} onMenu={menu(i)} carry={KIND} carryFrom={String(i)} onDropAt={(id, from, before) => put(id, from, i, before)}
              trailing={<>{hasGraph(v.on) && <button type="button" className={`fr-ib sc-split ${graph[`${i} ${v.on}`] ? 'on' : ''}`} aria-pressed={!!graph[`${i} ${v.on}`]} title={graph[`${i} ${v.on}`] ? 'Back to the code' : 'As a graph. Split first to have both'} aria-label="As a graph" onClick={() => { take(i); asGraph(i, v.on); now(); }}><Icon name="sc.graph" size={15} /></button>}
                {i === views.length - 1 && views.length < 2 && <button type="button" className="fr-ib sc-split" title="Split: two views beside each other" aria-label="Split the view" onClick={() => { split(v.on, i); now(); }}><Icon name="sc.split" size={15} /></button>}</>}
              tabs={v.tabs.map((f) => ({ id: f, label: short(f, v.tabs), icon: <Icon name={iconOf(f)} size={13} />, dirty: !!texts[f] && texts[f].text !== texts[f].saved,
                content: f === v.on && t ? graph[`${i} ${f}`] && hasGraph(f) ? <Graph file={f} text={t.text} still={!writes} type={(x) => type(f, x)} /> : <Code path={`scripts/${f}`} view={String(i)} {...props(f, i === at)} menu={(): MenuSection[] => fileMenu(f, writes, { at: i, short: true })} /> : null }))} />
            {over >= 0 && (views.length > 1 ? over === i : true) && <div className={`sc-drop ${views.length < 2 && over === 1 ? 'half' : ''}`} />}
          </section>
        );
      })}
      {views.length > 1 && <div className="sc-mid" role="separator" aria-orientation="vertical" title="Drag to size; double-click for two halves" onPointerDown={pull} onDoubleClick={() => shared(0.5)} />}
    </div>
  );
}
