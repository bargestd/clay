// What the scripts said as they ran (console.log), and where: a click goes there. A tab of the dock's as the others are; it begins under the code
// (./Scripts.tsx, `low`), and is where somebody last put it: under the view, along the whole bottom, in the dock or in a window.
import { useEffect, useRef } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { flipTab, type DockKit } from '../ui/dockFloat';
import { goLine, useScripts } from './play';

const clear = (): void => useScripts.setState((s) => ({ said: [], cleared: s.cleared + 1 }));
export const ConsoleActs = () => <button type="button" className="dock-group-action" title="Clear" aria-label="Clear the console" onClick={clear}><Icon name="sc.clear" size={14} /></button>;
export function ConsoleTab() {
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
/** in the status bar: shown or hidden, and how much went wrong */
export function ConsoleButton({ kit }: { kit: DockKit }) {
  const low = kit.useLow((s) => Object.values(s.on).includes('console')), docked = kit.useDock((s) => s.groups.some((g) => g.active === 'console')), win = kit.useFloat((s) => !!s.wins.console), on = low || docked || win;
  const said = useScripts((s) => s.said.length), bad = useScripts((s) => s.bad.filter((b) => !b.soft).length);
  return <button type="button" className={`sc-foot-btn ${on ? 'on' : ''}`} aria-pressed={on} title={on ? 'Hide the console' : 'Show the console'} onClick={() => flipTab('console', kit)}><Icon name="fr.console" size={13} />Console{bad ? <b className="bad">{bad} wrong</b> : said ? <b>{said}</b> : null}</button>;
}
