/** Small reusable, dependency-free control widgets used across all panels. */
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Children, cloneElement, createContext, Fragment, isValidElement, useContext, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import RangeSlider from './RangeSlider';
import { HintChip, type HintTone } from './Hint';
import { Icon } from './icons';
import { AllFields, ScrubField, fitsScrub } from '../../../editor/ui/ScrubField'; // ACCRA: Kobina's scrub field for small ranges
import { browserPreferenceStore, readPreference, writePreference } from '../state/preferences';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onEditStart,
  onEditEnd,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  /**
   * Called once per drag, before the first change — the undo hook.
   *
   * See `RangeSliderProps.onEditStart`. Passing `() => pushHistory(label)` is
   * what makes a slider undoable in one step instead of sixty, or none.
   */
  onEditStart?: () => void;
  /** Called when that gesture ends — see `RangeSliderProps.onEditEnd`. */
  onEditEnd?: () => void;
}) {
  // ACCRA: a range of few steps is Kobina's scrub field (src/editor/ui/ScrubField.tsx, `fitsScrub`; 9 Nov 2026), and
  // every one in Properties (`AllFields`; 26 Dec 2026)
  const all = useContext(AllFields);
  if (all || fitsScrub(min, max, step)) {
    return <ScrubField label={label} value={value} min={min} max={max} step={step} onChange={onChange} history={false} onStart={onEditStart} onEnd={onEditEnd} />;
  }
  return (
    <RangeSlider
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={onChange}
      onEditStart={onEditStart}
      onEditEnd={onEditEnd}
      showMinMax
    />
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Btn({
  children,
  onClick,
  active,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  title?: string;
}) {
  return (
    <button className={`btn ${active ? 'btn-active' : ''}`} onClick={onClick} title={title}>
      {children}
    </button>
  );
}

/**
 * ACCRA: a switch, as the road sides' are (src/editor/modules/roadSides.tsx): the label at the left, the switch at the
 * right edge (Kobina, 18 Oct 2026). The label switches it too: it wraps the switch and names it (`htmlFor`), so a
 * click anywhere on the row is a click on the switch. `mixed`: on for some of what it sets and off for the rest.
 * Clay had a check box before its label here; that is `Check` below.
 */
export function Toggle({
  label,
  value,
  onChange,
  mixed,
  disabled,
  title,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  mixed?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const id = useId();
  return (
    <label className={`switch-row${disabled ? ' off' : ''}`} htmlFor={id} title={title ?? (mixed ? `${label}: on for some, off for others` : undefined)}>
      <span className="switch-label">{label}</span>
      <button id={id} type="button" role="switch" aria-checked={value} disabled={disabled}
        className={`sw${value ? ' on' : ''}${mixed ? ' mixed' : ''}`} onClick={() => onChange(!value)}><i /></button>
    </label>
  );
}

/** ACCRA: a check box before its label (Clay's Toggle as it was), the label wrapping it and naming it (`htmlFor`) */
export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <label className="toggle" htmlFor={id}>
      <input id={id} type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/**
 * A colour swatch + hex field.
 *
 * The native picker is the swatch itself, so the control is one row rather than
 * two. The text input is kept alongside it because an author copying a colour
 * out of a reference image has a hex string, not a mouse gesture — and because
 * `<input type="color">` alone gives no way to see what you picked.
 *
 * `onChange` only fires for a well-formed `#rrggbb`, lowercased. Half-typed
 * input is held in local state rather than written through: committing `#a` on
 * the way to `#a8e8dd` would push six undo entries and repaint the water black
 * five times.
 */
export function Color({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const commit = (next: string) => {
    const normalized = next.trim().toLowerCase();
    setDraft(normalized);
    if (/^#[0-9a-f]{6}$/.test(normalized)) {
      setDraft(null);
      onChange(normalized);
    }
  };
  return (
    <Field label={label}>
      <div className="color-row">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/.test(shown) ? shown : value}
          onChange={(e) => commit(e.target.value)}
          aria-label={`${label} swatch`}
        />
        <input
          type="text"
          className="color-hex"
          value={shown}
          spellCheck={false}
          onChange={(e) => commit(e.target.value)}
          onBlur={() => setDraft(null)}
          aria-label={`${label} hex`}
        />
      </div>
    </Field>
  );
}

/**
 * A rule between runs of sections.
 *
 * "Smart" only in that its length follows the layout rather than the element:
 * in a one-column panel it is a full-width rule, and in a panel wide enough to
 * have flowed into a grid it spans every column instead of ending at the first
 * gutter. That is a `grid-column: 1 / -1` in the stylesheet, not arithmetic
 * here — the number of columns is the container query's business and this has no
 * way to know it.
 */
export function Divider() {
  return <hr className="divider" />;
}

/**
 * A band grouping the sections that do one *kind* of job.
 *
 * The two jobs a dock panel mixes are adding things to the scene and adjusting
 * the thing already selected, and until now they sat in one undifferentiated
 * stack of identical section headers — so "＋ Add Bridge" and "Deck Y" read as
 * peers when one changes the world and the other changes a number on one object.
 * Banding them apart, with the selection band naming what it is editing, is the
 * cheapest way to make that legible.
 *
 * The band spans the whole panel and runs its own grid inside itself, so a wide
 * panel still flows into columns *within* each band rather than interleaving the
 * two kinds across one shared set of columns.
 */
/** ACCRA: every band in a pane shut or opened at once (Kobina, 12 Nov 2026: with the Properties pane in focus,
 *  Ctrl/⌘+Shift+− shuts its open bands and Ctrl/⌘+Shift++ opens them, as Ctrl/⌘ −/+ do in Entities): `root` the pane */
const bandListeners = new Set<(root: Element, open: boolean) => void>();
export function setPanelGroupsOpen(root: Element, open: boolean): void {
  for (const f of bandListeners) f(root, open);
}

/** ACCRA: Ctrl/⌘+Shift++ (open every band) or Ctrl/⌘+Shift+− (shut them), whichever the key is, else null: the keys
 *  setPanelGroupsOpen answers (the Properties pane's, and Adam's dock tabs'; Kobina, 26 Nov 2026). Shift+= is +
 *  and Shift+− is _ on most layouts, so the key's place counts as well as its character */
export function panelGroupsKey(e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; code: string; key: string }): boolean | null {
  if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) return null;
  return e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=' ? true
    : e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_' ? false : null;
}

/** ACCRA: the bands' open or shut kept across reloads (Kobina, 26 Nov 2026: "panel groups should persist
 *  collapsed/expanded state across page reloads"), in the editor's preferences (this machine's), by each band's
 *  `stateKey`. Only a band set otherwise than its pane opens it is kept (a click on its head, or the Ctrl/⌘+Shift keys),
 *  so a band left as it was follows its pane's default, and a pane changing its default sets nothing down */
const OPEN_KEY = 'panel-group-open';
const openPrefs = browserPreferenceStore();
let openKept: Record<string, boolean> | null = null;
const keptOpens = (): Record<string, boolean> => (openKept ??= readPreference(openPrefs, OPEN_KEY, (raw) =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean> : null) ?? {});
function keepOpen(key: string, open: boolean, byDefault: boolean): void {
  const all = keptOpens();
  if (open === byDefault ? !(key in all) : all[key] === open) return;
  if (open === byDefault) delete all[key]; else all[key] = open;
  writePreference(openPrefs, OPEN_KEY, all);
}

/** ACCRA: "Sedans · 7": the count after a band's name is the quieter grey (the text itself as it was) */
const bandName = (name: string): ReactNode => {
  const m = /^(.*?)( · )([\d,]+)$/.exec(name);
  return m ? <>{m[1]}<i>{m[2]}</i><small>{m[3]}</small></> : name;
};

/** ACCRA: where the head over the pane takes the tips of a band without a head; whether a tip is of such a band; and
 *  whether the tab it is in is the one showing */
export const useHeadHints = create<{ el: HTMLElement | null }>(() => ({ el: null }));
const HintsUp = createContext(false);
export const TabShown = createContext(true);

export function PanelGroup({
  kind,
  title,
  children,
  defaultOpen,
  hue,
  grip,
  className,
  onHeadKeyDown,
  stateKey,
  bare,
}: {
  /** ACCRA: no head and always open: the band named after the thing picked, whose name is over the pane already */
  bare?: boolean;
  /** ACCRA: `plain`, a band of its own subject (neither adding to the world nor the selection) */
  kind: 'create' | 'selection' | 'plain';
  /** Defaults to the band's own name; a selection band should pass what is selected. */
  title?: string;
  children: ReactNode;
  /** ACCRA: open on first render (default open), unless its `stateKey` has the user's kept; the band then keeps its
   *  own flag, as a Section does */
  defaultOpen?: boolean;
  /** ACCRA: a colour of its own for its head and tint (a CSS colour) */
  hue?: string;
  /** ACCRA: a handle to drag the band by, at its head's far left before the title, faint until the head is hovered
   *  (a pane's bands put in the user's order: src/editor/ui/panel/Panel.tsx; Kobina, 26 Nov 2026). It is not inside
   *  the head's button (a control inside a button is neither valid nor its own), and none leaves the band as it was */
  grip?: ReactNode;
  /** ACCRA: classes of the band's own besides its kind's (the reordering's: being dragged) */
  className?: string;
  /** ACCRA: the head's keys besides its click (the reordering's Alt+↑/↓) */
  onHeadKeyDown?: (e: ReactKeyboardEvent<HTMLButtonElement>) => void;
  /** ACCRA: where the band's open or shut is kept across reloads (above: Panel.tsx gives each band its pane's scope and
   *  its key); none, it starts as `defaultOpen` every time */
  stateKey?: string;
}) {
  // ACCRA: the band collapses as a section does (Kobina, 18 Oct 2026): its label is the button, with a cyan chevron at
  // its right end (as the undo and redo lists have), down while open
  const byDefault = defaultOpen ?? true;
  const [open, setOpen] = useState(() => (stateKey !== undefined ? keptOpens()[stateKey] : undefined) ?? byDefault);
  const ref = useRef<HTMLDivElement>(null), up = useContext(TabShown);
  // (the user's setting kept as it is made, by the key and the default the band has then)
  const now = useRef({ stateKey, byDefault });
  now.current = { stateKey, byDefault };
  const put = (v: boolean) => {
    setOpen(v);
    const { stateKey: k, byDefault: d } = now.current;
    if (k !== undefined) keepOpen(k, v, d);
  };
  const putRef = useRef(put);
  putRef.current = put;
  useEffect(() => {
    // (a band in a pane that is not showing, a tab view's kept pane, is left as it is: the keys are for what is seen)
    const f = (root: Element, v: boolean) => { if (ref.current && root.contains(ref.current) && !ref.current.closest('[hidden]')) putRef.current(v); };
    bandListeners.add(f);
    return () => { bandListeners.delete(f); };
  }, []);
  if (bare) return <div ref={ref} className="panel-group panel-group-bare"><div className="panel-group-body"><HintsUp.Provider value={up}>{children}</HintsUp.Provider></div></div>;
  const name = title ?? (kind === 'create' ? 'Add to scene' : kind === 'plain' ? '' : 'Selected');
  return (
    <div ref={ref} className={`panel-group panel-group-${kind}${hue ? ' panel-group-hued' : ''}${open ? '' : ' panel-group-collapsed'}${className ? ` ${className}` : ''}`}
      style={hue ? ({ '--group-hue': hue } as CSSProperties) : undefined}>
      {grip}
      <button type="button" className="panel-group-label" onClick={() => put(!open)} onKeyDown={onHeadKeyDown} aria-expanded={open}>
        <span className="panel-group-name">{bandName(name)}</span>
        <Icon name="chevronDown" size={12} strokeWidth={2.5} className="panel-group-chev" />
      </button>
      {open && <HintsUp.Provider value={false}><div className="panel-group-body">{children}</div></HintsUp.Provider>}
    </div>
  );
}

/** The sections that put something new into the world. */
export function CreateGroup({ children, title }: { children: ReactNode; title?: string }) {
  return <PanelGroup kind="create" title={title}>{children}</PanelGroup>;
}

/** The sections that edit whatever is selected. `title` is what is selected. */
export function SelectionGroup({ children, title }: { children: ReactNode; title?: string }) {
  return <PanelGroup kind="selection" title={title}>{children}</PanelGroup>;
}

/**
 * Explanatory prose, folded behind a glyph beside the control it explains.
 *
 * The panels are full of sentences that describe how something behaves —
 * "pillars drop to terrain", "exports as one applyDisplacement op" — and this
 * used to draw each of them as a bordered card with a rule and an icon. That
 * was an improvement on the bare `<p class="hint">` it replaced, and it went
 * much too far: a card is as wide as the panel and a paragraph in a 240 px
 * column is five or six lines, so a panel with two or three of them opened as a
 * wall of grey prose with the controls wedged between. The Clouds panel was the
 * worst of them — three stacked cards around a single `<select>`.
 *
 * So the prose is the same and its housing is an 18 px glyph. `Section` lifts
 * the hints written directly inside it into a slot at the right-hand end of its
 * title row, which is the "same row as the label" this is explaining; one with
 * no section around it falls back to a row of its own. Either way it is a
 * `HintChip` — hover or focus to read, click to pin.
 *
 * The name and the props are unchanged on purpose. There are 63 of these across
 * fifteen panels and none of them had to be touched.
 *
 * `tone` is deliberately only three values. A hint that can be any colour
 * becomes decoration; these are "here is how it works", "here is something
 * worth trying", and "mind this".
 */
export function InfoCard({ children, tone = 'info' }: { children: ReactNode; tone?: HintTone }) {
  // ACCRA: of a band with no head of its own, it goes up beside the name over the pane (frame/Picked.tsx)
  const up = useContext(HintsUp), el = useHeadHints((s) => s.el);
  if (up && el) return createPortal(<HintChip tone={tone}>{children}</HintChip>, el);
  return (
    <div className="hint-row">
      <HintChip tone={tone}>{children}</HintChip>
    </div>
  );
}

/**
 * Split a section's children into the hints it should hoist and everything
 * else.
 *
 * A render-time partition rather than a context or a portal, for one reason:
 * the editor's component suites render with `react-dom/server` and have no DOM,
 * so anything that only assembles itself in an effect would be invisible to
 * every test in `ui/*.test.tsx` — and a layout rule nothing can see is a layout
 * rule that quietly stops being true.
 *
 * It reaches through fragments, because `{cond && <>…</>}` is an ordinary way
 * to write two hints, but no further. A hint nested inside a `<div>` or emitted
 * by a sub-component keeps its own row instead of being hoisted, which is the
 * documented fallback rather than a failure — see `InfoCard` above.
 */
function partitionHints(children: ReactNode): { hints: ReactNode[]; rest: ReactNode[] } {
  const hints: ReactNode[] = [];
  const rest: ReactNode[] = [];

  /**
   * `prefix` is the path of fragments walked through to get here, and it is not
   * decoration. `Children.toArray` keys by position and starts again from `.0`
   * on every call — so descending into a fragment produces a second `.0` that
   * collides with the outer one, and React drops one of the two children as a
   * duplicate. Prefixing by the fragment's own key makes the path the key.
   */
  const walk = (nodes: ReactNode, prefix: string) => {
    for (const child of Children.toArray(nodes)) {
      if (!isValidElement(child)) {
        // Text and numbers: no key, so nothing to collide.
        rest.push(child);
        continue;
      }
      const key = `${prefix}${String(child.key)}`;
      if (child.type === Fragment) {
        walk((child.props as { children?: ReactNode }).children, `${key}/`);
      } else if (child.type === InfoCard) {
        // Rendered as a bare chip, not as the `InfoCard` element: the element's
        // own output is a full-width row, which is exactly what hoisting it out
        // of the body is meant to avoid.
        const { tone, children: body } = child.props as { tone?: HintTone; children: ReactNode };
        hints.push(
          <HintChip key={key} tone={tone}>
            {body}
          </HintChip>,
        );
      } else {
        // Re-keyed only when it came through a fragment; at the top level the
        // key `toArray` assigned is already unique, and cloning every child of
        // every section to change nothing would be pure waste.
        rest.push(prefix ? cloneElement(child, { key }) : child);
      }
    }
  };

  walk(children, '');
  return { hints, rest };
}

/**
 * What a titled block of a panel looks like. Three of them, and the difference
 * is what each is *for*.
 *
 * - **`Section`** — a bare titled run of controls, collapsible. The default, and
 *   what every panel was built out of. It draws no surface of its own, so a
 *   dozen of them in a column read as one continuous list, which is right when
 *   they really are one list.
 * - **`CollapsibleCard`** — the same thing on a raised surface. For a panel
 *   whose blocks are *separate subjects* rather than steps of one, where the
 *   author is expected to have one open and the rest shut. The Sky panel is
 *   exactly that: five rows of the Layers tree flattened into one column, and as
 *   bare sections the boundary between "the moon's controls" and "the stars'"
 *   was a 14 px gap and nothing else.
 * - **`Card`** — a card that does not collapse, for a block short enough that
 *   collapsing it saves nothing and a caret would only invite a pointless click.
 *
 * They share one implementation because they differ by two booleans, and three
 * near-copies of the hint hoisting and the band lookup is how the three of them
 * would quietly stop agreeing about either.
 */
interface SectionShellProps {
  readonly title: string;
  readonly children: ReactNode;
  /**
   * Open on first render, defaulting to open.
   *
   * *Initial* state, not state: the block owns its own flag afterwards and the
   * author can toggle it by hand. A panel that wants to re-apply this — the Sky
   * panel does, every time a different row is selected — remounts the blocks
   * with a `key` rather than trying to hold them open from outside, which would
   * mean shutting a card the author had just opened.
   */
  readonly defaultOpen?: boolean;
  /**
   * Keep this block on a row of its own when the panel is wide enough to run
   * several columns.
   *
   * The one prop the responsive layout needed, and deliberately a boolean rather
   * than a width or a span count: a block knows whether its content is
   * *divisible* — prose, a statistics readout, a variable-length list of
   * full-width buttons are not — but it has no idea how many columns the panel
   * it has been dropped into is currently running. That is the container query's
   * business, and a block that tried to answer it would be wrong every time the
   * author dragged its tab somewhere else.
   */
  readonly wide?: boolean;
  /** ACCRA: what the block is for, as its title's tooltip (Kobina, 18 Oct 2026: descriptions as tooltips, not prose) */
  readonly tip?: string;
}

function SectionShell({
  title,
  children,
  defaultOpen,
  wide = false,
  card,
  collapsible,
  tip,
}: SectionShellProps & { card: boolean; collapsible: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? true);
  const { hints, rest } = partitionHints(children);
  // A card that cannot collapse has no shut state to be in.
  const shown = collapsible ? open : true;

  return (
    <div
      className={`section ${card ? 'section-card' : ''} ${wide ? 'section-wide' : ''} ${
        shown ? '' : 'section-collapsed'
      }`}
    >
      {/* The title and its hints are one row. The hints are outside the button
          rather than inside it because they are buttons themselves, and a
          button inside a button is neither valid nor clickable. */}
      <div className="section-head">
        {collapsible ? (
          <button className={`section-title${tip ? ' has-tip' : ''}`} title={tip} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <span className={`section-caret ${open ? 'open' : ''}`}>▸</span>
            {title}
          </button>
        ) : (
          // Not a button, and not merely for tidiness: a control that announces
          // itself to a screen reader and then does nothing when pressed is
          // worse than no control. A caret is dropped for the same reason.
          <h3 className={`section-title section-title-static${tip ? ' has-tip' : ''}`} title={tip}>{title}</h3>
        )}
        {/* Deliberately outside the `shown` guard: a hint explains what the
            block is for, which is exactly what you want to be able to read
            *before* deciding to open it. */}
        {hints.length > 0 && <span className="hint-slot">{hints}</span>}
      </div>
      {shown && <HintsUp.Provider value={false}><div className="section-content">{rest}</div></HintsUp.Provider>}
    </div>
  );
}

/** A bare titled run of controls. The default shape of a panel block. */
export function Section(props: SectionShellProps) {
  return <SectionShell {...props} card={false} collapsible />;
}

/** A titled block on a raised surface, collapsible. For separate subjects. */
export function CollapsibleCard(props: SectionShellProps) {
  return <SectionShell {...props} card collapsible />;
}

/** A titled block on a raised surface that is always open. */
export function Card(props: Omit<SectionShellProps, 'defaultOpen'>) {
  return <SectionShell {...props} card collapsible={false} />;
}
