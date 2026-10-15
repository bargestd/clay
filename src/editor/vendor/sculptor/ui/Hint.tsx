/**
 * A hint: one glyph, and the prose it stands for in a panel that floats over
 * everything.
 *
 * This started as the tool-options bar's ⓘ, for a reason that turned out to
 * apply twice as hard one row down. The zoom tool's usage text ran to sixty
 * characters of "drag right/up to zoom in, left/down to zoom out · click to
 * step in · Alt-click to step out", which is read once and then sits in the bar
 * forever, pushing the controls that are used every minute off to the left.
 *
 * The dock panels had the same prose in a heavier wrapper — `InfoCard`, a
 * bordered box with a glyph — and there it was worse, because a panel is a
 * narrow column and a paragraph in a 240 px column is very tall. The Clouds
 * panel opened as three stacked cards with a single `<select>` wedged between
 * them: five lines of explanation framing one line of control. So the card is
 * gone and its content lives here, behind the same 18 px glyph, hoisted into
 * the section header beside the title it explains (see `Section` in
 * `controls.tsx`).
 *
 * ## Hover to read, click to keep
 *
 * A tooltip that only opens on hover is unreachable from a keyboard and on
 * touch, and `title` cannot hold `<b>` or a paragraph. A disclosure that only
 * opens on click makes you commit a click to read one sentence. So both:
 * pointing at the glyph (or tabbing to it) opens the panel, and clicking
 * *pins* it open so it survives the pointer leaving — which is what you want
 * the moment the prose is long enough to want scrolling or selecting.
 *
 * The panel is portalled to `document.body`, because a dock panel is a scroll
 * box and neither `absolute` nor `fixed` gets out of one — see
 * `hintPlacement.ts` for why, and for the arithmetic that replaces the anchor
 * a portalled panel does not have.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { useDismissOnOutside } from './useDismissOnOutside';
import { HINT_PREFERRED_WIDTH, placeHint, type HintPlacement } from './hintPlacement';
import { HINT_TEXT_CLASS } from './hintMarkup';

/**
 * Three tones, deliberately, and the same three `InfoCard` had: "here is how it
 * works", "here is something worth trying", "mind this". A hint that can be any
 * colour becomes decoration.
 */
export type HintTone = 'info' | 'tip' | 'warn';

const TONE_GLYPH: Readonly<Record<HintTone, string>> = {
  info: 'info',
  tip: 'sparkle',
  warn: 'alert',
};

const TONE_LABEL: Readonly<Record<HintTone, string>> = {
  info: 'How this works',
  tip: 'Tip',
  warn: 'Caution',
};

/** How long the panel survives the pointer leaving, in ms. */
const CLOSE_DELAY = 120;

export interface HintChipProps {
  readonly children: ReactNode;
  readonly tone?: HintTone;
  /** Overrides the tone's own name in the button's accessible label. */
  readonly label?: string;
  /** Accra Flight: a glyph other than the tone's (the Blocks window's help is a question mark) */
  readonly glyph?: string;
}

export function HintChip({ children, tone = 'info', label, glyph }: Readonly<HintChipProps>) {
  const [open, setOpen] = useState(false);
  /** Set by a click. A pinned panel ignores the pointer leaving. */
  const [pinned, setPinned] = useState(false);
  const [placement, setPlacement] = useState<HintPlacement | null>(null);

  const chipRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popId = useId();

  const cancelClose = useCallback(() => {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  const close = useCallback(() => {
    cancelClose();
    setOpen(false);
    setPinned(false);
    setPlacement(null);
  }, [cancelClose]);

  // A pinned panel is dismissed the way every other overlay here is — an
  // outside press, or Escape. Both refs, because the panel is portalled and so
  // is not inside the chip's subtree.
  useDismissOnOutside(open, [chipRef, popRef], close);

  const openNow = useCallback(() => {
    cancelClose();
    setOpen(true);
  }, [cancelClose]);

  const closeSoon = useCallback(() => {
    // Not immediate: the panel is portalled, so the pointer travelling from the
    // glyph to the panel crosses ordinary page between them and would otherwise
    // close the thing it is on its way to.
    if (pinned) return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
  }, [cancelClose, pinned]);

  useEffect(() => cancelClose, [cancelClose]);

  /**
   * Measure once the panel is in the document, and again whenever anything
   * under it moves.
   *
   * `useLayoutEffect` so the panel is never painted at its unplaced origin
   * first — it renders hidden until `placement` exists, and this runs before
   * the browser draws. Scroll is captured because the thing that scrolls is the
   * dock's own body, not the window, and a scroll event on an inner element
   * does not bubble.
   */
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = buttonRef.current;
    const pop = popRef.current;
    if (!trigger || !pop) return;

    const measure = () => {
      const next = placeHint(
        trigger.getBoundingClientRect(),
        { width: HINT_PREFERRED_WIDTH, height: pop.offsetHeight },
        {
          width: document.documentElement.clientWidth,
          height: document.documentElement.clientHeight,
        },
      );
      // Compared rather than assigned: a scroll fires this dozens of times a
      // second, and a fresh object each time would re-render the panel on every
      // one of them for a position that has usually not changed.
      setPlacement((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.side === next.side
          ? prev
          : next,
      );
    };
    measure();

    window.addEventListener('resize', measure);
    // Captured: what scrolls under a hint is the dock's own body, and a scroll
    // event on an inner element does not bubble to the window.
    window.addEventListener('scroll', measure, true);
    // The panel's own height decides whether it goes above or below, so a
    // change to *it* has to re-measure too — and the panel's content can change
    // under a hint that is already open (a technique description follows the
    // `<select>` above it). An observer catches that; `children` in the
    // dependency list could not, because it is a new node on every render and
    // the `setPlacement` inside this effect would then cause the next one.
    const observer = new ResizeObserver(measure);
    observer.observe(pop);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open]);

  const name = label ?? TONE_LABEL[tone];

  return (
    <span
      className="hint-chip"
      ref={chipRef}
      onMouseEnter={openNow}
      onMouseLeave={closeSoon}
    >
      <button
        type="button"
        ref={buttonRef}
        className={`hint-btn hint-btn-${tone} ${open ? 'hint-btn-on' : ''}`}
        aria-expanded={open}
        aria-describedby={popId}
        aria-label={name}
        onFocus={openNow}
        onBlur={closeSoon}
        // Pin on the way in, dismiss on the way out. Without the dismiss half a
        // click on an already-hovered glyph would look like it did nothing.
        onClick={() => {
          if (pinned) close();
          else {
            setPinned(true);
            openNow();
          }
        }}
      >
        <Icon name={glyph ?? TONE_GLYPH[tone]} size={13} />
      </button>
      {/*
        The prose itself, always in the document and never visible.

        It is the button's `aria-describedby` target, which is what makes this a
        tooltip rather than a shrug: the panel below only exists while the hint
        is open, and a note that is only in the DOM during a hover is a note a
        screen reader can never reach, a touch user has to guess at, and
        find-in-page cannot see. Rendered once here and read out by the portal
        below, so the two can never disagree about what the hint says.
      */}
      <span id={popId} className={HINT_TEXT_CLASS}>
        {children}
      </span>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            // Hidden from assistive tech: it is a second, visual copy of the
            // description the button already points at, and announcing it again
            // would read the same paragraph twice.
            aria-hidden="true"
            className={`hint-pop hint-pop-${tone} ${placement ? `hint-pop-${placement.side}` : 'hint-pop-unplaced'}`}
            style={
              placement
                ? { left: placement.left, top: placement.top, width: placement.width }
                : undefined
            }
            onMouseEnter={cancelClose}
            onMouseLeave={closeSoon}
          >
            <Icon name={TONE_GLYPH[tone]} size={13} />
            <div className="hint-pop-body">{children}</div>
          </div>,
          document.body,
        )}
    </span>
  );
}

/**
 * A tool's usage prose in the options bar. The bar's hints are all the plain
 * "how this works" tone, so it is `HintChip` with the tone spent for it.
 */
export function Hint({ children }: Readonly<{ children: ReactNode }>) {
  return <HintChip>{children}</HintChip>;
}

export default Hint;
