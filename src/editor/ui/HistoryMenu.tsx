// Undo and redo, each with its list of changes. A click takes one step; the button held down opens the list (Kobina,
// 26 Dec 2026: no more chevrons, "showing the histories by long clicking"; a right click and the down arrow open it
// too). A list holds the steps its button would take, the nearest first; pointing at one marks it and every one before
// it in the list, and a click takes them all back (or does them again) as one change of the scene graph (the store's
// undoSteps and redoSteps), so the game is brought up to date once. The arrow keys move the mark and Enter takes it; Esc
// or a click outside closes the list. Under each list (Kobina, 17 Oct 2026: "add clear history options") its own list or
// both are cleared, a second click making sure: what is cleared cannot be undone or redone any more, and the scene stays
// as it is.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { MOD } from '../toolKeys';
import { tipAttrs } from './ToolTip';

type Which = 'undo' | 'redo';
/** a document's own steps: the names of what undo would take back (the last first) and redo do again (the next first) */
export interface Steps { undo: string[]; redo: string[]; take(which: Which, n: number): void; /** (none: its lists cannot be cleared) */ clear?(which: Which | 'all'): void }

/** one list: the changes undo would take back, or redo would do again */
function HistoryList({ which, of, close }: { which: Which; of: Steps; close: () => void }) {
  const steps = of[which], every = of.undo.length + of.redo.length;
  const [mark, setMark] = useState(-1);
  /** a clear clicked once (the second click clears) */
  const [sure, setSure] = useState<'mine' | 'all' | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  // (kept inside the window: a list that would run off its right edge is moved back in)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const over = el.getBoundingClientRect().right - (innerWidth - 8);
    if (over > 0) el.style.left = `${-over}px`;
  }, []);
  useEffect(() => { if (mark >= 0) row.current[mark]?.scrollIntoView({ block: 'nearest' }); }, [mark]);
  // (nothing left to list: the list goes)
  useEffect(() => { if (!steps.length) close(); }, [steps.length, close]);
  const take = (i: number) => {
    of.take(which, i + 1);
    close();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setMark((m) => Math.min(steps.length - 1, m + 1));
    else if (e.key === 'ArrowUp') setMark((m) => Math.max(0, m - 1));
    else if (e.key === 'Home') setMark(0);
    else if (e.key === 'End') setMark(steps.length - 1);
    else if (e.key === 'Enter' && mark >= 0) take(mark);
    else return;
    // (the editor's own keys do not see these: Enter would end a line being drawn)
    e.preventDefault();
    e.stopPropagation();
  };
  const verb = which === 'undo' ? 'Undo' : 'Redo';
  return (
    <div ref={box} className="hist-menu" role="menu" aria-label={`${verb} history`} tabIndex={-1} onKeyDown={key} onMouseLeave={() => setMark(-1)}>
      <div className="hist-title">{verb} history<span>{steps.length} change{steps.length === 1 ? '' : 's'}</span></div>
      <div className="hist-list">
        {steps.map((label, i) => (
          <button key={i} ref={(el) => { row.current[i] = el; }} type="button" role="menuitem" className={`hist-row${i <= mark ? ' on' : ''}`}
            onMouseEnter={() => setMark(i)} onFocus={() => setMark(i)} onClick={() => take(i)}>
            <span className="hist-n">{i + 1}</span><span className="hist-label">{label}</span>
          </button>
        ))}
      </div>
      <div className="hist-foot">
        {mark >= 0
          ? `${verb} ${mark + 1} change${mark ? 's' : ''}${mark ? `, ${which === 'undo' ? 'back to before' : 'up to'} “${steps[mark]}”` : ''}`
          : which === 'undo' ? 'Pick how far back: the changes above it are undone too' : 'Pick how far forward: the changes above it are done again too'}
      </div>
      {of.clear && <div className="hist-clear" onMouseEnter={() => setMark(-1)} onMouseLeave={() => setSure(null)}>
        {([['mine', `Clear ${which} history`, steps.length], ['all', 'Clear all', every]] as const).map(([k, label, n]) => (
          <button key={k} type="button" className={`hist-clear-btn${sure === k ? ' sure' : ''}`}
            title={`${k === 'all' ? 'Empty both lists' : `Empty the ${which} list`}: the ${n} change${n === 1 ? '' : 's'} in ${k === 'all' ? 'them' : 'it'} can no longer be ${k === 'all' ? 'undone or redone' : `${which}ne`}; the scene stays as it is`}
            onClick={() => {
              if (sure !== k) { setSure(k); return; }
              of.clear!(k === 'all' ? 'all' : which);
              close();
            }}>
            {sure === k ? `Clear ${n} change${n === 1 ? '' : 's'}? Click again` : label}
          </button>
        ))}
      </div>}
    </div>
  );
}

/** how long a press is a hold (ms) */
const HOLD = 350;

/** the undo and redo buttons of a document, each held for its list */
export function UndoRedoOf({ of }: { of: Steps }) {
  const [open, setOpen] = useState<Which | null>(null);
  const ref = useRef<HTMLDivElement>(null), timer = useRef(0), held = useRef(false);
  const close = () => setOpen(null), rest = () => clearTimeout(timer.current);
  useDismissOnOutside(open !== null, ref, close);
  useEffect(() => rest, []);
  const button = (which: Which) => {
    const n = of[which].length, verb = which === 'undo' ? 'Undo' : 'Redo', keys = which === 'undo' ? `${MOD}Z` : MOD === '⌘' ? '⌘⇧Z' : 'Ctrl+Y';
    const show = () => { if (n) setOpen(which); };
    return (
      <span className="hist-pair">
        <button type="button" className={`tool${n ? '' : ' tool-off'}${open === which ? ' on' : ''}`} aria-disabled={!n} aria-haspopup="menu" aria-expanded={open === which} data-history={which}
          {...tipAttrs({ name: verb, key: keys, hint: n ? `${of[which][0]}. Hold for the history` : `Nothing to ${which}` })}
          onPointerDown={(e: PointerEvent) => { held.current = false; rest(); if (e.button === 0 && n) timer.current = window.setTimeout(() => { held.current = true; show(); }, HOLD); }}
          onPointerUp={rest} onPointerLeave={rest} onPointerCancel={rest}
          onContextMenu={(e) => { e.preventDefault(); rest(); held.current = false; show(); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); show(); } }}
          onClick={() => { if (held.current) { held.current = false; return; } if (open) { close(); return; } if (n) of.take(which, 1); }}>
          <Icon name={which} />
        </button>
        {open === which && <HistoryList which={which} of={of} close={close} />}
      </span>
    );
  };
  return <div ref={ref} className="hist">{button('undo')}{button('redo')}</div>;
}

/** the city's */
export function UndoRedo() {
  const past = useEditor((s) => s.past), future = useEditor((s) => s.future);
  return <UndoRedoOf of={{
    undo: past.map((e) => e.label).reverse(), redo: future.map((e) => e.label),
    take: (w, n) => { const s = useEditor.getState(); if (w === 'undo') s.undoSteps(n); else s.redoSteps(n); },
    clear: (w) => useEditor.getState().clearHistory(w),
  }} />;
}
