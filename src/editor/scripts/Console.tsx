// What the scripts said as they ran (console.log), and where: a click goes there. Along the bottom to begin with; in the dock at the side or in a
// window of its own where somebody puts it, and it is there the next time.
import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import { drag } from '../frame/resize';
import { popOutTab, type DockKit } from '../ui/dockFloat';
import { goLine, useScripts } from './play';

interface Low { /** along the bottom; else the dock knows where it is */ low: boolean; shown: boolean; h: number }
const KEY = 'clay.console';
const kept = (): Low => { try { const j = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Low>; return { low: j.low !== false, shown: j.shown !== false, h: Math.min(700, Math.max(90, Number(j.h) || 200)) }; } catch { return { low: true, shown: true, h: 200 }; } };
export const useConsole = create<Low>(kept);
const put = (p: Partial<Low>): void => { useConsole.setState(p); try { localStorage.setItem(KEY, JSON.stringify(useConsole.getState())); } catch { /* private mode */ } };
export function consoleTo(where: 'bottom' | 'dock' | 'window', kit: DockKit): void {
  if (where === 'bottom') { kit.useFloat.getState().shut('console'); put({ low: true, shown: true }); return; }
  // (drawn at once: the dock has its tab before it is asked for)
  flushSync(() => put({ low: false }));
  if (where === 'dock') { kit.useFloat.getState().shut('console'); kit.useDock.getState().show('console'); } else popOutTab('console', undefined, undefined, kit);
}
export function toggleConsole(kit: DockKit): void { const s = useConsole.getState(); if (s.low) put({ shown: !s.shown }); else if (kit.useFloat.getState().wins.console) kit.useFloat.getState().raise('console'); else kit.useDock.getState().toggle('console'); }
const clear = (): void => useScripts.setState((s) => ({ said: [], cleared: s.cleared + 1 }));

function Lines() {
  const said = useScripts((s) => s.said), bad = useScripts((s) => s.bad), end = useRef<HTMLDivElement>(null), n = said.length;
  useEffect(() => { const p = end.current?.parentElement; if (p && p.scrollHeight - p.scrollTop - p.clientHeight < 120) p.scrollTop = p.scrollHeight; }, [said]);
  return (
    <div className="sc-says su-thin" role="log" aria-label="What the scripts said">
      {said.map((x, i) => <button type="button" key={i} className={x.kind} onClick={() => void goLine(x.file, x.line)}><span>{x.text}</span>{x.times > 1 && <i>{x.times}</i>}<small>{x.file}:{x.line}</small></button>)}
      {bad.map((x, i) => <button type="button" key={`b${i}`} className={x.soft ? 'warn' : 'error'} onClick={() => void goLine(x.file, x.line ?? 1)}><span>{x.text}</span><small>{x.file}{x.line ? `:${x.line}` : ''}</small></button>)}
      {!n && !bad.length && <p className="hint">What a script writes with console.log shows here while it plays.</p>}
      <div ref={end} />
    </div>
  );
}
const Places = ({ kit, low }: { kit: DockKit; low?: boolean }) => (
  <>
    <button type="button" className="fr-ib" title="Clear" aria-label="Clear the console" onClick={clear}><Icon name="sc.clear" size={14} /></button>
    {low && <><button type="button" className="fr-ib" title="In the dock, at the side" aria-label="Console in the dock" onClick={() => consoleTo('dock', kit)}><Icon name="gx.dock" size={14} /></button>
      <button type="button" className="fr-ib" title="In a window" aria-label="Console in a window" onClick={() => consoleTo('window', kit)}><Icon name="gx.window" size={14} /></button>
      <button type="button" className="fr-ib" title="Hide" aria-label="Hide the console" onClick={() => put({ shown: false })}><Icon name="x" size={14} /></button></>}
    {!low && <button type="button" className="fr-ib" title="Along the bottom" aria-label="Console along the bottom" onClick={() => consoleTo('bottom', kit)}><Icon name="gx.bottom" size={14} /></button>}
  </>
);
/** as a tab of the dock's, or in its window */
export const ConsoleTab = ({ kit }: { kit: DockKit }) => <div className="sc-low tab"><header><span className="fr-sp" /><Places kit={kit} /></header><Lines /></div>;
/** along the bottom, under the code */
export function ConsoleLow({ kit }: { kit: DockKit }) {
  const h = useConsole((s) => s.h), box = useRef<HTMLElement>(null);
  const pull = (e: React.PointerEvent<HTMLElement>): void => { const was = box.current!.offsetHeight; let n = was; drag(e, (_, dy) => { n = Math.round(Math.min(innerHeight * 0.7, Math.max(90, was - dy))); box.current!.style.height = `${n}px`; }, () => put({ h: n })); };
  return (
    <section ref={box} className="sc-low" style={{ height: h }} aria-label="Console">
      <div className="fr-lowrz" role="separator" aria-orientation="horizontal" title="Drag to size; double-click for its first height" onPointerDown={pull} onDoubleClick={() => put({ h: 200 })} />
      <header><h3><Icon name="fr.console" size={14} /> Console</h3><span className="fr-sp" /><Places kit={kit} low /></header>
      <Lines />
    </section>
  );
}
/** in the status bar: shown or hidden, and how much went wrong */
export function ConsoleButton({ kit }: { kit: DockKit }) {
  const on = useConsole((s) => s.low && s.shown), said = useScripts((s) => s.said.length), bad = useScripts((s) => s.bad.filter((b) => !b.soft).length);
  return <button type="button" className={`sc-foot-btn ${on ? 'on' : ''}`} aria-pressed={on} title={on ? 'Hide the console' : 'Show the console'} onClick={() => toggleConsole(kit)}><Icon name="fr.console" size={13} />Console{bad ? <b className="bad">{bad} wrong</b> : said ? <b>{said}</b> : null}</button>;
}
