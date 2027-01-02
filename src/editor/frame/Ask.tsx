// A name asked for, in a window of its own (Kobina, 2 Jan 2027: "for things that should be in a modal dialog like renaming a file you choose to do it
// in lists"). One for the whole editor: `<NameBox>` where what is being named is already known as it is drawn, `askName()` from a menu or a key.
// What is wrong with a name is said as it is typed.
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '@sculptor/ui/icons';
import './frame.css';

export interface NameAsk {
  /** what the window is called, and its button */
  title: string;
  does?: string;
  /** what stands there to begin with (all of it picked, but for the folders it is in), and what it is called if nothing is typed */
  start?: string;
  meant?: string;
  example?: string;
  /** what comes of it, under the name */
  note?: string;
  /** put right as it is typed: small letters only, say */
  tidy?(v: string): string;
  /** what is wrong with it, or '' */
  issue?(v: string): string;
  /** after the name, in grey: its ending */
  end?: string;
  make(v: string): void;
}
export function NameBox({ title, does = 'Create', start = '', meant = '', example, note, tidy = (v) => v, issue, end, make, close, children }: NameAsk & { close(): void; children?(v: string): ReactNode }) {
  const [v, setV] = useState(start), id = v.trim() || meant, bad = id ? issue?.(id) ?? '' : '', same = !!start && id === start;
  return createPortal(
    <div className="fr-veil clay" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
      <form className="fr-mod fr-ask" role="dialog" aria-modal="true" aria-label={title} onSubmit={(e) => { e.preventDefault(); if (!id || bad) return; close(); if (!same) make(id); }}>
        <header><h2>{title}</h2><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button></header>
        <label className={`fr-askin ${bad ? 'bad' : ''}`}><input autoFocus value={v} placeholder={meant || example} aria-label="Its name" aria-invalid={!!bad} spellCheck={false} autoComplete="off"
          onFocus={(e) => e.target.setSelectionRange(start.lastIndexOf('/') + 1, start.length)} onChange={(e) => setV(tidy(e.target.value))} />{end && <span>{end}</span>}</label>
        {(bad || note) && <p className={bad ? 'bad' : ''} role={bad ? 'alert' : undefined}>{bad || note}</p>}
        {children?.(id)}
        <footer><button type="button" className="fr-bt" onClick={close}>Cancel</button><button type="submit" className="fr-go" disabled={!id || !!bad}>{does}</button></footer>
      </form>
    </div>, document.body);
}
let root: ReturnType<typeof createRoot> | null = null;
/** asked from anywhere; nothing is drawn while nothing is asked */
export function askName(a: NameAsk): void {
  root ??= createRoot(document.createElement('div'));
  const by = document.activeElement, close = (): void => { root!.render(null); if (by instanceof HTMLElement && by.isConnected) by.focus(); };
  root.render(<NameBox key={Math.random()} does="Rename" {...a} close={close} />);
}
