// Undo and redo, each with its list of changes (Kobina, 17 Oct 2026: "upgrade the undo and redo tools such that they'll
// have dropdown small cyan chevron icon only button by their side, the clicking of which shows the list of changes;
// this will allow going back for several actions"). A list holds the steps its button would take, the nearest first;
// pointing at one marks it and every one before it in the list, and a click takes them all back (or does them again)
// as one change of the scene graph (the store's undoSteps and redoSteps), so the game is brought up to date once.
// The arrow keys move the mark and Enter takes it; Esc or a click outside closes the list. Under each list (Kobina, the
// same day: "add clear history options") its own list or both are cleared, a second click making sure: what is cleared
// cannot be undone or redone any more, and the scene stays as it is.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { MOD } from '../toolKeys';
import { tipAttrs } from './ToolTip';

type Which = 'undo' | 'redo';

/** one list: the changes undo would take back (the last first), or redo would do again (the next first) */
function HistoryList({ which, close }: { which: Which; close: () => void }) {
  const past = useEditor((s) => s.past), future = useEditor((s) => s.future);
  const steps = which === 'undo' ? [...past].reverse() : future;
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
    const s = useEditor.getState();
    if (which === 'undo') s.undoSteps(i + 1); else s.redoSteps(i + 1);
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
        {steps.map((e, i) => (
          <button key={i} ref={(el) => { row.current[i] = el; }} type="button" role="menuitem" className={`hist-row${i <= mark ? ' on' : ''}`}
            onMouseEnter={() => setMark(i)} onFocus={() => setMark(i)} onClick={() => take(i)}>
            <span className="hist-n">{i + 1}</span><span className="hist-label">{e.label}</span>
          </button>
        ))}
      </div>
      <div className="hist-foot">
        {mark >= 0
          ? `${verb} ${mark + 1} change${mark ? 's' : ''}${mark ? `, ${which === 'undo' ? 'back to before' : 'up to'} “${steps[mark]?.label}”` : ''}`
          : which === 'undo' ? 'Pick how far back: the changes above it are undone too' : 'Pick how far forward: the changes above it are done again too'}
      </div>
      <div className="hist-clear" onMouseEnter={() => setMark(-1)} onMouseLeave={() => setSure(null)}>
        {([['mine', `Clear ${which} history`, steps.length], ['all', 'Clear all', past.length + future.length]] as const).map(([k, label, n]) => (
          <button key={k} type="button" className={`hist-clear-btn${sure === k ? ' sure' : ''}`}
            title={`${k === 'all' ? 'Empty both lists' : `Empty the ${which} list`}: the ${n} change${n === 1 ? '' : 's'} in ${k === 'all' ? 'them' : 'it'} can no longer be ${k === 'all' ? 'undone or redone' : `${which}ne`}; the scene stays as it is`}
            onClick={() => {
              if (sure !== k) { setSure(k); return; }
              useEditor.getState().clearHistory(k === 'all' ? 'all' : which);
              close();
            }}>
            {sure === k ? `Clear ${n} change${n === 1 ? '' : 's'}? Click again` : label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** the toolbar's undo and redo buttons, each with the chevron that opens its list */
export function UndoRedo() {
  const past = useEditor((s) => s.past), future = useEditor((s) => s.future);
  const undo = useEditor((s) => s.undo), redo = useEditor((s) => s.redo);
  const [open, setOpen] = useState<Which | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(null);
  useDismissOnOutside(open !== null, ref, close);
  const pair = (which: Which) => {
    const list = which === 'undo' ? past : future, next = which === 'undo' ? past[past.length - 1] : future[0];
    const verb = which === 'undo' ? 'Undo' : 'Redo', keys = which === 'undo' ? `${MOD}Z` : MOD === '⌘' ? '⌘⇧Z' : 'Ctrl+Y';
    return (
      <span className="hist-pair">
        <button className={`tool${list.length ? '' : ' tool-off'}`} {...tipAttrs({ name: verb, key: keys, hint: next ? next.label : `Nothing to ${which}` })}
          aria-disabled={!list.length} onClick={() => { if (list.length) (which === 'undo' ? undo : redo)(); }}>
          <Icon name={which} />
        </button>
        <button className={`tool hist-chev${open === which ? ' on' : ''}`} aria-label={`${verb} history`} aria-haspopup="menu" aria-expanded={open === which}
          {...tipAttrs({ name: `${verb} history`, hint: list.length ? `${list.length} change${list.length === 1 ? '' : 's'}: pick how far to go` : `Nothing to ${which}` })}
          disabled={!list.length} onClick={() => setOpen(open === which ? null : which)}>
          <Icon name="chevronDown" size={12} strokeWidth={2.5} />
        </button>
        {open === which && <HistoryList which={which} close={close} />}
      </span>
    );
  };
  return <div ref={ref} className="hist">{pair('undo')}{pair('redo')}</div>;
}
