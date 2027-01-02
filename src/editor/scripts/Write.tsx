// Where scripts are written: one group of tabs, or two beside or over each other (./views.ts), each file as code, as a graph or both by its view bar. A tab is carried along its row, to the other
// view, or to the right half of the only one, which makes the second. The last tab closed takes its view with it.
import { useRef, useState, type DragEvent, type ReactNode, type UIEvent } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import type { MenuSection } from '@sculptor/core/contextMenu';
import { Code, type CodeProps } from '../code/Code';
import { iconOf } from '../code/fileIcons';
import { drawn } from '../frame/drawn';
import { drag } from '../frame/resize';
import { feelSize } from '../../platform/haptics';
import { Choices, ViewBar, type Choice } from '../frame/ViewBar';
import { CompactTabbedView } from '../ui/CompactTabbedView';
import { menuAt } from '../ui/dockFloat';
import { lastOf } from '../../script/files';
import { closeIn, fileMenu, groupMenu } from './acts';
import { openFile, type, useScripts } from './play';
import { Graph } from './graph/Graph';
import { hasGraph, howOf, inHand, innerShared, move, setHow, shared, split, take, useViews, type How } from './views';
import './write.css';

registerIcon('sc.graph', drawn(['M3.500 5.500h6v5h-6zM14.500 13.500h6v5h-6z', 'M9.500 8h3.500c2 0 2 2 2 4c0 2 0 4-.500 4']));
registerIcon('sc.split', drawn(['M4 5.500h16v13H4z', 'M12 5.500v13']));
registerIcon('sc.down', drawn(['M4 5.500h16v13H4z', 'M4 12h16']));
registerIcon('sc.both', drawn(['M4 5.500h16v13H4z', 'M12 5.500v13', 'M8.500 9.500L6.500 12l2 2.500', 'M14.500 9h3v2h-3zM14.500 13.500h3v2h-3z']));
registerIcon('sc.whole', drawn(['M4 5.500h16v13H4z']));
const HOWS: readonly Choice<How>[] = [{ id: 'code', name: 'Code', icon: 'gx.script' }, { id: 'graph', name: 'Graph', icon: 'sc.graph' }, { id: 'both', name: 'Both', icon: 'sc.both', hint: 'The code and its graph beside each other' }];
const KIND = 'application/x-clay-tab';
/** without its folders, but where another by that name is open beside it */
const short = (f: string, all: readonly string[]): string => (all.some((x) => x !== f && lastOf(x) === lastOf(f)) ? f : lastOf(f));
const now = (): void => { const f = inHand(); if (f !== useScripts.getState().file) void openFile(f); };

export function Write({ writes, props, empty }: { writes: boolean; props(file: string, inHand: boolean): Omit<CodeProps, 'path' | 'view' | 'menu'>; empty: ReactNode }) {
  const s = useViews(), { views, at, share, stacked, together, inner } = s, texts = useScripts((s) => s.texts), box = useRef<HTMLDivElement>(null), lead = useRef(0), [over, setOver] = useState(-1);
  const put = (id: string, from: string, to: number, before: string | null): void => { move(id, Number(from) || 0, to, before); now(); };
  const menu = (i: number) => (id: string | null, p: { x: number; y: number }): void => menuAt(id ? fileMenu(id, writes, { at: i }) : groupMenu(i), p);
  // (over the code, not its row of tabs: the whole of the other view, or the right half of the only one)
  const where = (e: DragEvent, i: number): number => { if (!e.dataTransfer.types.includes(KIND)) return -1; if (views.length > 1) return i; const r = e.currentTarget.getBoundingClientRect(); return views[0].tabs.length > 1 && e.clientX > r.left + r.width / 2 ? 1 : 0; };
  // (both at once: the other goes as far down its own; the same file stands on the same line)
  const sync = (i: number) => (e: UIEvent): void => {
    const el = e.target as HTMLElement; if (!together || views.length < 2 || !el.classList.contains('cm-scroller') || i !== lead.current) return;
    const to = box.current?.querySelectorAll('.sc-one')[1 - i]?.querySelector<HTMLElement>('.cm-scroller'); if (!to) return;
    const room = el.scrollHeight - el.clientHeight; to.scrollTop = views[0].on === views[1].on ? el.scrollTop : room > 0 ? (el.scrollTop / room) * (to.scrollHeight - to.clientHeight) : 0;
  };
  const pull = (name: '--share' | '--inner', down: boolean, done: (n: number) => void) => (e: React.PointerEvent<HTMLElement>): void => {
    const r = e.currentTarget.parentElement!, all = down ? r.offsetHeight : r.offsetWidth, was = name === '--share' ? share : inner, to = feelSize(was, 0.15, 0.85, 0.5); let n = was;
    drag(e, (dx, dy) => { n = to(was + (down ? dy : dx) / all); r.style.setProperty(name, String(n)); }, () => done(n));
  };
  if (!views[0].tabs.length) return <p className="en-empty">{empty}</p>;
  return (
    <div className={`sc-views ${views.length > 1 ? 'two' : ''} ${stacked ? 'down' : ''}`} ref={box} style={{ ['--share' as string]: share }}>
      {views.map((v, i) => {
        const t = texts[v.on], how = howOf(s, i, v.on);
        return (
          <section key={i} className={`sc-one ${i === at ? 'on' : ''}`} aria-label={views.length > 1 ? (stacked ? (i ? 'The lower view' : 'The upper view') : i ? 'The right view' : 'The left view') : 'The code'} onPointerEnter={() => { lead.current = i; }} onKeyDownCapture={() => { lead.current = i; }} onScrollCapture={sync(i)} onFocusCapture={() => { take(i); now(); }} onPointerDownCapture={() => { take(i); now(); }}
            onDragOverCapture={(e) => { const to = (e.target as HTMLElement).closest('.ctv-head') ? -1 : where(e, i); if (to >= 0) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; } if (to !== over) setOver(to); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(-1); }}
            onDropCapture={(e) => { if ((e.target as HTMLElement).closest('.ctv-head')) { setOver(-1); return; } const to = where(e, i), [id, from] = e.dataTransfer.getData(KIND).split('\n'); setOver(-1); if (to < 0 || !id) return; e.preventDefault(); e.stopPropagation(); if (to !== Number(from)) put(id, from, to, null); }}>
            <CompactTabbedView className="sc-tabs" paneClassName="sc-pane" ariaLabel="Open scripts" activeId={v.on} onActiveChange={(f) => { take(i); void openFile(f); }} onClose={(f) => closeIn(i, [f])} onMenu={menu(i)} carry={KIND} carryFrom={String(i)} onDropAt={(id, from, before) => put(id, from, i, before)}
              onKebab={(p) => menuAt(groupMenu(i), p)}
              trailing={views.length < 2 && <button type="button" className="fr-ib sc-split" title="Split: two views" aria-label="Split the view" onClick={() => { split(v.on, i); now(); }}><Icon name="sc.split" size={15} /></button>}
              tabs={v.tabs.map((f) => ({ id: f, label: short(f, v.tabs), icon: <Icon name={iconOf(f)} size={13} />, dirty: !!texts[f] && texts[f].text !== texts[f].saved,
                content: f === v.on && t ? <div className={`sc-how ${how}`} style={{ ['--inner' as string]: inner }}>
                  {how !== 'graph' && <Code path={`scripts/${f}`} view={String(i)} {...props(f, i === at)} menu={(): MenuSection[] => fileMenu(f, writes, { at: i, short: true })} />}
                  {how === 'both' && <div className="sc-mid" role="separator" aria-orientation="vertical" title="Drag to size; double-click for two halves" onPointerDown={pull('--inner', false, innerShared)} onDoubleClick={() => innerShared(0.5)} />}
                  {how !== 'code' && <div className="sc-graph"><Graph file={f} text={t.text} still={!writes} type={(x) => type(f, x)} /></div>}
                  {hasGraph(f) && <ViewBar label="How it is shown"><Choices label="How it is shown" value={how} of={HOWS} pick={(h) => { take(i); setHow(i, f, h); now(); }} /></ViewBar>}
                </div> : null }))} />
            {over >= 0 && (views.length > 1 ? over === i : true) && <div className={`sc-drop ${views.length < 2 && over === 1 ? 'half' : ''}`} />}
          </section>
        );
      })}
      {views.length > 1 && <div className="sc-mid" role="separator" aria-orientation={stacked ? 'horizontal' : 'vertical'} title="Drag to size; double-click for two halves" onPointerDown={pull('--share', stacked, shared)} onDoubleClick={() => shared(0.5)} />}
    </div>
  );
}
