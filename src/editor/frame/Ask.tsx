// A name asked for, in a window of its own (Kobina, 2 Jan 2027: "for things that should be in a modal dialog like renaming a file you choose to do it
// in lists"). One for the whole editor: `<NameBox>` where what is being named is already known as it is drawn, `askName()` from a menu or a key.
// What is wrong with a name is said as it is typed.
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '@sculptor/ui/icons';
import { Modal } from './Modal';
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
    <Modal close={close}>
      <form className="fr-mod fr-ask" role="dialog" aria-modal="true" aria-label={title} onSubmit={(e) => { e.preventDefault(); if (!id || bad) return; close(); if (!same) make(id); }}>
        <header><h2>{title}</h2><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button></header>
        <label className={`fr-askin ${bad ? 'bad' : ''}`}><input autoFocus value={v} placeholder={meant || example} aria-label="Its name" aria-invalid={!!bad} spellCheck={false} autoComplete="off"
          onFocus={(e) => e.target.setSelectionRange(start.lastIndexOf('/') + 1, start.length)} onChange={(e) => setV(tidy(e.target.value))} />{end && <span>{end}</span>}</label>
        {(bad || note) && <p className={bad ? 'bad' : ''} role={bad ? 'alert' : undefined}>{bad || note}</p>}
        {children?.(id)}
        <footer><button type="button" className="fr-bt" onClick={close}>Cancel</button><button type="submit" className="fr-go" disabled={!id || !!bad}>{does}</button></footer>
      </form>
    </Modal>, document.body);
}
/** are you sure: what goes, and what cannot be undone (Kobina, 2 Jan 2027, on a Delete whose list held one line: "why does Delete have a sub menu for
 *  only 1 child?"). Any more answers than yes and no are `also` */
export interface SureAsk { title: string; note?: string; does: string; run(): void; also?: { does: string; run(): void } }
function SureBox({ title, note, does, run, also, close }: SureAsk & { close(): void }) {
  return createPortal(
    <Modal close={close}>
      <form className="fr-mod fr-ask" role="alertdialog" aria-modal="true" aria-label={title} onSubmit={(e) => { e.preventDefault(); close(); run(); }}>
        <header><h2>{title}</h2><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button></header>
        {note && <p>{note}</p>}
        <footer><button type="button" className="fr-bt" onClick={close}>Cancel</button>{also && <button type="button" className="fr-bt" onClick={() => { close(); also.run(); }}>{also.does}</button>}<button type="submit" className="fr-go" autoFocus>{does}</button></footer>
      </form>
    </Modal>, document.body);
}
let root: ReturnType<typeof createRoot> | null = null;
/** asked from anywhere; nothing is drawn while nothing is asked */
function ask(box: (close: () => void) => ReactNode): void {
  root ??= createRoot(document.createElement('div'));
  const by = document.activeElement, close = (): void => { root!.render(null); if (by instanceof HTMLElement && by.isConnected) by.focus(); };
  root.render(box(close));
}
export const askName = (a: NameAsk): void => ask((close) => <NameBox key={Math.random()} does="Rename" {...a} close={close} />);
export const askSure = (a: SureAsk): void => ask((close) => <SureBox key={Math.random()} {...a} close={close} />);
