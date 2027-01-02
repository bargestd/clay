// A tabbed view for tight spaces (Kobina, 20 Nov 2026): a row of 20 px tab heads over one pane. While the heads fit
// their container they are a plain row. When they do not, the row becomes a carousel: it scrolls sideways (wheel,
// trackpad or the chevrons) with no scrollbar showing, a chevron shows at each end only while there is more that
// way, and a kebab (⋮) at the right drops down every tab head as a list to jump to.
//
// The pane fills the container's width and its height less the 20 px row, and never more: whatever does not fit
// scrolls inside the pane. The container must give the view a size (it is width and height 100%).
//
// ACCRA (Kobina, 26 Nov 2026): each pane's content is a part of the scope its panel groups' order is kept under, when
// the view stands in one (panel/Panel.tsx PanelOrderPart: Adam's dock tab, then the tab's id); none, nothing changes.
//
// Cost: no work per frame. One ResizeObserver (the row and its heads) and the row's scroll events set three booleans;
// React skips the render when none of them changed. The list is only in the DOM while it is open.
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, EllipsisVertical, X } from 'lucide-react';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { PanelOrderPart } from './panel/Panel';
import './compactTabbedView.css';

export interface CompactTab {
  /** stable and unique within the view */
  readonly id: string;
  /** the head's text (and the list's) */
  readonly label: ReactNode;
  /** a 12 px glyph before the label */
  readonly icon?: ReactNode;
  /** a tooltip; a string label is its own tooltip when this is left out, as long labels are cut short */
  readonly title?: string;
  readonly disabled?: boolean;
  /** a dot after the label: something in it is not saved */
  readonly dirty?: boolean;
  /** the pane's content */
  readonly content: ReactNode;
}

export interface CompactTabbedViewProps {
  readonly tabs: readonly CompactTab[];
  /** the tab showing, when the parent holds it */
  readonly activeId?: string;
  /** the tab showing first, when the view holds it */
  readonly defaultActiveId?: string;
  readonly onActiveChange?: (id: string) => void;
  /** keep panes that have been shown mounted (hidden) rather than unmounting them on leaving */
  readonly keepMounted?: boolean;
  /** what stands at the row's right end, whatever tab shows */
  readonly trailing?: ReactNode;
  /** names the row for screen readers */
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly paneClassName?: string;
  readonly style?: CSSProperties;
  /** each head has a small cross that closes it; a middle click, or Delete on the head, does the same */
  readonly onClose?: (id: string) => void;
  /** a right click on a head (none: on the row beside them) */
  /** a menu of its own, always at the row's end: the list of every tab is then that menu's to give */
  readonly onKebab?: (at: { x: number; y: number }) => void;
  readonly onMenu?: (id: string | null, at: { x: number; y: number }) => void;
  /** heads that can be carried: what is carried, by its kind and id. `onDropAt`: put down before a head (none: at the end) */
  readonly carry?: string;
  readonly onDropAt?: (id: string, from: string, before: string | null) => void;
  /** what the row's own `carry` says of where it is from, handed to the other row's onDropAt */
  readonly carryFrom?: string;
}

/** the chevrons' width: the room kept clear at each end when a head is scrolled into view */
const CHEVRON_W = 22;
/** the gap kept between the list and the window's edge */
const MENU_MARGIN = 6;

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const firstEnabled = (tabs: readonly CompactTab[]): string | undefined => tabs.find((t) => !t.disabled)?.id;

/** the next enabled tab from `from`, `step` at a time, wrapping round; `from` itself when no other is enabled */
function stepEnabled(tabs: readonly CompactTab[], from: number, step: 1 | -1): number {
  const n = tabs.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + step * k + n * k) % n;
    if (!tabs[i].disabled) return i;
  }
  return from;
}

export function CompactTabbedView({
  tabs,
  activeId: activeProp,
  defaultActiveId,
  onActiveChange,
  keepMounted = false,
  trailing,
  ariaLabel,
  className,
  paneClassName,
  style,
  onClose,
  onKebab,
  onMenu,
  carry,
  carryFrom = '',
  onDropAt,
}: CompactTabbedViewProps) {
  const uid = useId();
  const [activeOwn, setActiveOwn] = useState<string | undefined>(defaultActiveId);
  const wanted = activeProp ?? activeOwn;
  // a tab that has gone (or is disabled) falls back to the first that can show
  const active = tabs.some((t) => t.id === wanted && !t.disabled) ? wanted : firstEnabled(tabs);

  const headRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const kebabRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const tabEls = useRef(new Map<string, HTMLButtonElement>());

  const [overflow, setOverflow] = useState(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // the head the carried one would be put before: an id, '' for the end, none while nothing is carried over the row
  const [before, setBefore] = useState<string | null>(null);

  // panes once shown, for keepMounted (adding the same id twice is harmless, so this may run during render)
  const visited = useRef(new Set<string>());
  if (active !== undefined) visited.current.add(active);

  const select = useCallback(
    (id: string) => {
      if (activeProp === undefined) setActiveOwn(id);
      onActiveChange?.(id);
    },
    [activeProp, onActiveChange],
  );

  // ---------------------------------------------------------------- does the row fit, and which ways can it scroll

  const measureEnds = useCallback(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const max = strip.scrollWidth - strip.clientWidth;
    setCanLeft(strip.scrollLeft > 0.5);
    setCanRight(strip.scrollLeft < max - 0.5);
  }, []);

  const measure = useCallback(() => {
    const head = headRef.current;
    const track = trackRef.current;
    if (!head || !track) return;
    // the heads' own width against the whole row's: the kebab and the chevrons never change either, so showing them
    // cannot flip the answer back
    setOverflow(track.getBoundingClientRect().width > head.getBoundingClientRect().width + 0.5);
    measureEnds();
  }, [measureEnds]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (headRef.current) ro.observe(headRef.current);
    if (trackRef.current) ro.observe(trackRef.current);
    return () => ro.disconnect();
  }, [measure]);

  // the kebab taking its room narrows the strip, which moves its ends
  useLayoutEffect(measureEnds, [overflow, measureEnds]);

  // a vertical wheel scrolls the row sideways; only when it moved, so a row at its end lets the page have the wheel
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const before = strip.scrollLeft;
      strip.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (strip.scrollLeft !== before) e.preventDefault();
    };
    strip.addEventListener('wheel', onWheel, { passive: false });
    return () => strip.removeEventListener('wheel', onWheel);
  }, []);

  // ------------------------------------------------------------------------------------ scrolling heads into view

  const scrollTo = useCallback((left: number, smooth: boolean) => {
    const strip = stripRef.current;
    if (!strip) return;
    const max = strip.scrollWidth - strip.clientWidth;
    const target = Math.max(0, Math.min(left, max));
    // a page or less glides; a longer jump (a tab picked from the list) is at once, as a glide that long drags
    const glide = smooth && Math.abs(target - strip.scrollLeft) <= strip.clientWidth && !reducedMotion();
    // scrollTo on the strip, never scrollIntoView: that also scrolls every ancestor, the editor's own frame included
    strip.scrollTo({ left: target, behavior: glide ? 'smooth' : 'auto' });
  }, []);

  /** bring a head fully into view, clear of the chevron over each end */
  const reveal = useCallback(
    (id: string, smooth: boolean) => {
      const strip = stripRef.current;
      const el = tabEls.current.get(id);
      if (!strip || !el) return;
      const left = el.offsetLeft;
      const right = left + el.offsetWidth;
      const viewL = strip.scrollLeft + CHEVRON_W;
      const viewR = strip.scrollLeft + strip.clientWidth - CHEVRON_W;
      if (left < viewL) scrollTo(left - CHEVRON_W, smooth);
      else if (right > viewR) scrollTo(right - strip.clientWidth + CHEVRON_W, smooth);
    },
    [scrollTo],
  );

  // the head showing stays in view: on first layout at once, after that as it changes
  const shownOnce = useRef(false);
  useLayoutEffect(() => {
    if (active === undefined || !overflow) return;
    reveal(active, shownOnce.current);
    shownOnce.current = true;
  }, [active, overflow, reveal]);

  /** a page of the carousel: the head cut off at that end comes round to the other */
  const page = (dir: 1 | -1) => {
    const strip = stripRef.current;
    if (!strip) return;
    const heads = tabs.map((t) => tabEls.current.get(t.id)).filter((el): el is HTMLButtonElement => !!el);
    const at = strip.scrollLeft;
    // a head wider than the view would not move the row: then a view's width less the chevrons
    const stride = Math.max(CHEVRON_W, strip.clientWidth - 2 * CHEVRON_W);
    if (dir > 0) {
      const viewR = at + strip.clientWidth - CHEVRON_W;
      const next = heads.find((el) => el.offsetLeft + el.offsetWidth > viewR + 1);
      const target = next ? next.offsetLeft - CHEVRON_W : strip.scrollWidth;
      scrollTo(target > at + 1 ? target : at + stride, true);
    } else {
      const viewL = at + CHEVRON_W;
      const prev = [...heads].reverse().find((el) => el.offsetLeft < viewL - 1);
      const target = prev ? prev.offsetLeft + prev.offsetWidth - strip.clientWidth + CHEVRON_W : 0;
      scrollTo(target < at - 1 ? target : at - stride, true);
    }
  };

  // ---------------------------------------------------------------------------------------------------- keyboard

  const onTabKey = (e: ReactKeyboardEvent, index: number) => {
    let next = -1;
    if (onClose && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      onClose(tabs[index].id);
      return;
    }
    if (e.key === 'ArrowRight') next = stepEnabled(tabs, index, 1);
    else if (e.key === 'ArrowLeft') next = stepEnabled(tabs, index, -1);
    else if (e.key === 'Home') next = stepEnabled(tabs, -1 + tabs.length, 1);
    else if (e.key === 'End') next = stepEnabled(tabs, 0, -1);
    else return;
    e.preventDefault();
    const id = tabs[next]?.id;
    if (id === undefined || tabs[next].disabled) return;
    select(id);
    tabEls.current.get(id)?.focus({ preventScroll: true });
  };

  // -------------------------------------------------------------------------------------------------------- list

  const closeMenu = useCallback((refocus: boolean) => {
    setMenuOpen(false);
    if (refocus) kebabRef.current?.focus({ preventScroll: true });
  }, []);

  useDismissOnOutside(menuOpen, [kebabRef, menuRef], () => {
    // Escape, or a press outside: back to the kebab only when the focus was in the list
    closeMenu(!!menuRef.current?.contains(document.activeElement));
  });

  // the row going back to fitting takes the kebab away, and its list with it
  useEffect(() => {
    if (!overflow) setMenuOpen(false);
  }, [overflow]);

  const pick = (id: string) => {
    select(id);
    closeMenu(true);
  };

  const label = (t: CompactTab): string | undefined => t.title ?? (typeof t.label === 'string' ? t.label : undefined);

  // ------------------------------------------------------------------------------------------------------- render

  const tabId = (id: string) => `${uid}-tab-${id}`;
  const paneId = (id: string) => `${uid}-pane-${id}`;
  const shown = keepMounted ? tabs.filter((t) => visited.current.has(t.id)) : tabs.filter((t) => t.id === active);

  return (
    <div className={className ? `ctv ${className}` : 'ctv'} style={style}>
      <div
        className="ctv-head"
        ref={headRef}
        data-overflow={overflow || undefined}
        onContextMenu={onMenu && ((e) => {
          e.preventDefault();
          onMenu((e.target as HTMLElement).closest<HTMLElement>('.ctv-tab')?.dataset.id ?? null, { x: e.clientX, y: e.clientY });
        })}
        onDragOver={carry && onDropAt ? (e) => {
          if (!e.dataTransfer.types.includes(carry)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          const over = tabs.find((t) => {
            const r = tabEls.current.get(t.id)?.getBoundingClientRect();
            return r && e.clientX < r.left + r.width / 2;
          });
          setBefore(over?.id ?? '');
        } : undefined}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setBefore(null); }}
        onDrop={carry && onDropAt ? (e) => {
          const [id, from] = (e.dataTransfer.getData(carry) || '').split('\n');
          if (!id) return;
          e.preventDefault();
          e.stopPropagation();
          onDropAt(id, from, before || null);
          setBefore(null);
        } : undefined}
      >
        <div className="ctv-strip-wrap">
          <div className="ctv-strip" ref={stripRef} onScroll={measureEnds}>
            <div className="ctv-track" ref={trackRef} role="tablist" aria-label={ariaLabel} aria-orientation="horizontal">
              {tabs.map((t, i) => {
                const on = t.id === active;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      if (el) tabEls.current.set(t.id, el);
                      else tabEls.current.delete(t.id);
                    }}
                    type="button"
                    role="tab"
                    id={tabId(t.id)}
                    className={onClose ? 'ctv-tab ctv-tab-shuts' : 'ctv-tab'}
                    data-id={t.id}
                    data-drop={before === t.id ? 'before' : before === '' && i === tabs.length - 1 ? 'after' : undefined}
                    draggable={!!carry}
                    onDragStart={carry ? (e) => { e.dataTransfer.setData(carry, `${t.id}\n${carryFrom}`); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                    onDragEnd={() => setBefore(null)}
                    onAuxClick={onClose && ((e) => { if (e.button === 1) { e.preventDefault(); onClose(t.id); } })}
                    aria-selected={on}
                    aria-controls={on || keepMounted ? paneId(t.id) : undefined}
                    tabIndex={on ? 0 : -1}
                    disabled={t.disabled}
                    title={label(t)}
                    onClick={() => select(t.id)}
                    onKeyDown={(e) => onTabKey(e, i)}
                  >
                    {t.icon && <span className="ctv-tab-icon">{t.icon}</span>}
                    <span className="ctv-tab-label">{t.label}</span>
                    {t.dirty && <i className="ctv-tab-dirty" title="Not saved" />}
                    {/* (a button inside a button is not allowed: by key it is Delete on the head) */}
                    {onClose && <span className="ctv-tab-x" aria-hidden="true" title="Close" onClick={(e) => { e.stopPropagation(); onClose(t.id); }}><X size={12} strokeWidth={1.5} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
          {overflow && canLeft && (
            <button
              type="button"
              className="ctv-chevron ctv-chevron-left"
              tabIndex={-1}
              aria-label="Scroll tabs left"
              onClick={() => page(-1)}
            >
              <ChevronLeft size={12} strokeWidth={2.25} />
            </button>
          )}
          {overflow && canRight && (
            <button
              type="button"
              className="ctv-chevron ctv-chevron-right"
              tabIndex={-1}
              aria-label="Scroll tabs right"
              onClick={() => page(1)}
            >
              <ChevronRight size={12} strokeWidth={2.25} />
            </button>
          )}
        </div>
        {overflow && !onKebab && (
          <button
            ref={kebabRef}
            type="button"
            className="ctv-kebab"
            aria-label="All tabs"
            title="All tabs"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            data-open={menuOpen || undefined}
            onClick={() => setMenuOpen((o) => !o)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setMenuOpen(true);
              }
            }}
          >
            <EllipsisVertical size={12} strokeWidth={2.25} />
          </button>
        )}
        {trailing}
        {onKebab && <button type="button" className="ctv-kebab" aria-label="Tabs menu" title="Tabs menu" aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onKebab({ x: Math.round(r.right - 220), y: Math.round(r.bottom + 4) }); }}><EllipsisVertical size={14} strokeWidth={1.5} /></button>}
      </div>

      {shown.map((t) => (
        <div
          key={t.id}
          id={paneId(t.id)}
          role="tabpanel"
          aria-labelledby={tabId(t.id)}
          className={paneClassName ? `ctv-pane su-thin ${paneClassName}` : 'ctv-pane su-thin'}
          hidden={t.id !== active}
        >
          <PanelOrderPart name={t.id}>{t.content}</PanelOrderPart>
        </div>
      ))}

      {menuOpen && kebabRef.current && (
        <TabList
          anchor={kebabRef.current}
          menuRef={menuRef}
          tabs={tabs}
          active={active}
          labelOf={label}
          onPick={pick}
          onClose={() => closeMenu(true)}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ the drop-down list

interface TabListProps {
  readonly anchor: HTMLElement;
  readonly menuRef: RefObject<HTMLDivElement | null>;
  readonly tabs: readonly CompactTab[];
  readonly active: string | undefined;
  readonly labelOf: (t: CompactTab) => string | undefined;
  readonly onPick: (id: string) => void;
  readonly onClose: () => void;
}

/** every tab head as a list under the kebab, in the body so no scroll box over the view clips it */
function TabList({ anchor, menuRef, tabs, active, labelOf, onPick, onClose }: TabListProps) {
  const [place, setPlace] = useState<{ left: number; top: number; maxHeight: number; up: boolean } | null>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  /** focus a row and scroll the list (and only the list) to show it */
  const focusRow = useCallback(
    (i: number) => {
      const el = items.current[i];
      const pane = menuRef.current;
      if (!el || !pane) return;
      el.focus({ preventScroll: true });
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;
      if (top < pane.scrollTop) pane.scrollTop = top - 4;
      else if (bottom > pane.scrollTop + pane.clientHeight) pane.scrollTop = bottom - pane.clientHeight + 4;
    },
    [menuRef],
  );

  // placed after it mounts, when its natural size is known: under the kebab, right edges lined up, above it when
  // there is more room there; never past the window, scrolling when taller than the room it has. Worked out in the
  // window's pixels and set in the list's own, which differ under a CSS zoom on the page
  useLayoutEffect(() => {
    const pane = menuRef.current;
    if (!pane) return;
    const z = (pane as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;
    const a = anchor.getBoundingClientRect();
    // its whole box, borders included; unplaced it has no max-height, so this is its natural size
    const { width: w, height: h } = pane.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = vh - a.bottom - MENU_MARGIN - 2;
    const above = a.top - MENU_MARGIN - 2;
    const up = h > below && above > below;
    const room = up ? above : below;
    const height = Math.min(h, room);
    const left = Math.max(MENU_MARGIN, Math.min(a.right - w, vw - MENU_MARGIN - w));
    const top = up ? a.top - 2 - height : a.bottom + 2;
    setPlace({ left: left / z, top: top / z, maxHeight: Math.max(0, room) / z, up });
  }, [anchor, menuRef]);

  // the keyboard starts on the tab showing, with that row in view: once, when the list is placed
  const placed = place !== null;
  const startAt = useRef(Math.max(0, tabs.findIndex((t) => t.id === active)));
  useEffect(() => {
    if (placed) focusRow(startAt.current);
  }, [placed, focusRow]);

  // a window resized or any scroll box moving under it takes it away from its kebab: close
  useEffect(() => {
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      onClose();
    };
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menuRef, onClose]);

  const onKey = (e: ReactKeyboardEvent) => {
    const at = items.current.findIndex((el) => el === document.activeElement);
    const go = (i: number) => {
      e.preventDefault();
      focusRow(i);
    };
    const enabled = (i: number) => !tabs[i]?.disabled;
    const step = (dir: 1 | -1) => {
      for (let k = 1; k <= tabs.length; k++) {
        const i = (at + dir * k + tabs.length * k) % tabs.length;
        if (enabled(i)) return go(i);
      }
    };
    if (e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Home') {
      const i = tabs.findIndex((t) => !t.disabled);
      if (i >= 0) go(i);
    } else if (e.key === 'End') {
      for (let i = tabs.length - 1; i >= 0; i--) if (enabled(i)) return go(i);
    } else if (e.key === 'Tab') onClose();
  };

  return createPortal(
    // `ctx-root` carries the editor's colour tokens to things it puts in the body (styles.css); the list's own
    // stylesheet falls back to the same values where the editor is not loaded
    <div className="ctx-root">
      <div
        ref={menuRef}
        className={`ctv-menu su-thin${place ? '' : ' ctv-menu-unplaced'}${place?.up ? ' ctv-menu-up' : ''}`}
        role="menu"
        aria-label="All tabs"
        style={place ? { left: place.left, top: place.top, maxHeight: place.maxHeight } : undefined}
        onKeyDown={onKey}
      >
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={on}
              aria-disabled={t.disabled || undefined}
              tabIndex={-1}
              className={`ctv-menu-item${on ? ' ctv-menu-item-on' : ''}`}
              title={labelOf(t)}
              onClick={() => {
                if (!t.disabled) onPick(t.id);
              }}
            >
              <span className="ctv-menu-mark">{on && <Check size={12} strokeWidth={2.5} />}</span>
              {t.icon && <span className="ctv-tab-icon">{t.icon}</span>}
              <span className="ctv-menu-label">{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}

export default CompactTabbedView;
