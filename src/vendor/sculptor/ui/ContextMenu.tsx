/**
 * The right-click menu: one session at a time, portalled over everything.
 *
 * Split in three on purpose, and the split is what makes it testable in a repo
 * with no DOM library in it:
 *
 * - **the session** — a module-level store, because the thing that opens a menu
 *   is a pointer handler inside the R3F canvas and the thing that draws it is
 *   plain DOM outside it. Neither is an ancestor of the other, so a React
 *   context could not join them without hoisting state into `App.tsx`.
 * - **`ContextMenu`** — presentational and self-contained. It takes a model, a
 *   point and an `onClose`, touches no store, and server-renders, so its markup
 *   and its ARIA can be asserted with `react-dom/server`.
 * - **`ContextMenuHost`** — the one that subscribes and portals.
 *
 * Everything the keyboard does lives in `core/contextMenu.ts`'s `menuKeyDown`
 * and everything the geometry does lives in `ui/contextMenuPlacement.ts`; this
 * file feeds them and obeys. That is deliberate — the two hard parts are the
 * ones a suite can reach only if they are pure.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  buildContextMenu,
  isSubmenu,
  MENU_CURSOR_NONE,
  MENU_ITEM,
  menuKeyDown,
  menuPaneRows,
  type ContextMenuModel,
  type MenuActionItem,
  type MenuCursor,
  type MenuContext,
  type MenuItem,
  type MenuProbe,
  type MenuSection,
} from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import {
  placeContextMenu,
  placeSubmenu,
  type MenuPlacement,
  type MenuViewport,
} from './contextMenuPlacement';
import { HINT_TEXT_CLASS } from './hintMarkup';
import { Icon } from './icons';
import { useDismissOnOutside } from './useDismissOnOutside';

/* -------------------------------------------------------------------------- */
/*  The session                                                               */
/* -------------------------------------------------------------------------- */

export interface ContextMenuSession {
  readonly model: ContextMenuModel;
  /** Where the press landed, in client coordinates. */
  readonly at: { readonly x: number; readonly y: number };
  /** Accra Flight: what stands over the menu (the quick row: src/editor/ui/QuickMenu.tsx) */
  readonly above?: ReactNode;
}

let session: ContextMenuSession | null = null;
const subscribers = new Set<() => void>();

const emit = () => {
  for (const notify of [...subscribers]) notify();
};

/**
 * Build a menu for `probe` and open it. Returns whether anything opened.
 *
 * `false` means no provider had anything to say, and the correct response to
 * that is nothing at all — an empty box on a right-click reads as a broken
 * editor. With zero providers registered this always returns `false`, which is
 * the state this system ships in.
 */
export function openContextMenu(probe: MenuProbe): boolean {
  const model = buildContextMenu(probe);
  if (model === null) {
    closeContextMenu();
    return false;
  }
  session = { model, at: { x: probe.pointer.x, y: probe.pointer.y } };
  emit();
  return true;
}

/**
 * Accra Flight: open a menu of given sections at a point (the Layers rows' right-click: src/editor/layerMenu.ts),
 * outside the canvas's hit-and-provider path.
 */
export function openMenuAt(sections: readonly MenuSection[], at: { x: number; y: number }, context: MenuContext, above?: ReactNode): void {
  if (!sections.some((sec) => sec.items.length > 0)) { closeContextMenu(); return; }
  session = { model: { context, sections }, at, above };
  emit();
}

export function closeContextMenu(): void {
  if (session === null) return;
  session = null;
  emit();
}

/** The open session, or `null`. A plain read, for anything outside React. */
export const contextMenuSession = (): ContextMenuSession | null => session;

const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
};

// Server rendering has no session by construction: a menu only ever exists in
// response to a pointer. A constant, not an inline arrow, so React does not see
// a new snapshot function on every render and re-subscribe.
const NO_SESSION = () => null;

export function useContextMenuSession(): ContextMenuSession | null {
  return useSyncExternalStore(subscribe, contextMenuSession, NO_SESSION);
}

/* -------------------------------------------------------------------------- */
/*  Rows and panes                                                            */
/* -------------------------------------------------------------------------- */

/** One open pane: the rows of the submenu that `path` addresses. */
interface Pane {
  readonly path: readonly number[];
  readonly rows: readonly MenuItem[];
}

/** A pane's rows, split back into the sections they came from. */
interface PaneGroup {
  readonly id: string;
  readonly label?: string;
  /** Index of this group's first row within the flat pane. */
  readonly from: number;
  readonly items: readonly MenuItem[];
}

/**
 * The root pane keeps its section boundaries — that is what the separators are
 * drawn from. A submenu is one anonymous run, because a submenu deep enough to
 * want sections of its own wants to be a panel instead.
 */
function paneGroups(sections: readonly MenuSection[] | null, rows: readonly MenuItem[]): PaneGroup[] {
  if (sections === null) return [{ id: 'items', from: 0, items: rows }];
  let from = 0;
  return sections.map((section) => {
    const group: PaneGroup = { id: section.id, label: section.label, from, items: section.items };
    from += section.items.length;
    return group;
  });
}

const samePath = (a: readonly number[], b: readonly number[] | null): boolean =>
  b !== null && a.length === b.length && a.every((step, i) => step === b[i]);

/** Is `a` `b` itself, or the trail that leads to it? */
const isPrefix = (a: readonly number[], b: readonly number[]): boolean =>
  a.length <= b.length && a.every((step, i) => step === b[i]);

/**
 * The row the keyboard is on.
 *
 * When a submenu has been opened by *hovering* its parent there is no focused
 * row inside it yet (`index === -1`), and the thing to announce then is the
 * parent — which is also the row still drawn as active. Returning it here is
 * what keeps `aria-activedescendant` pointing at something real instead of
 * going empty every time the pointer crosses a ▸.
 */
function activeRowPath(cursor: MenuCursor): readonly number[] | null {
  if (cursor.index >= 0) return [...cursor.path, cursor.index];
  return cursor.path.length > 0 ? cursor.path : null;
}

const rowId = (base: string, path: readonly number[]): string => `${base}-row-${path.join('-')}`;

/* -------------------------------------------------------------------------- */
/*  The component                                                             */
/* -------------------------------------------------------------------------- */

export interface ContextMenuProps {
  readonly model: ContextMenuModel;
  /** Client coordinates of the press the menu opened on. */
  readonly at: { readonly x: number; readonly y: number };
  readonly onClose: () => void;
  /** Accra Flight (26 Dec 2026): what was pressed on, over the rows, where no section of the menu names it */
  readonly title?: string;
  /** Injected by suites and by anything rendering into a sub-window. */
  readonly viewport?: MenuViewport;
  /** Accra Flight: a row over the menu, moved, kept in the window and put away with it. */
  readonly above?: ReactNode;
}

/** The gap between that row and the menu, px. */
const ABOVE_GAP = 6;

/**
 * `useLayoutEffect` in a browser, `useEffect` on a server.
 *
 * The panes are measured and *then* positioned, so the measuring pass has to
 * run before the browser paints, or the menu is visibly drawn at the wrong
 * corner first — which is what `useLayoutEffect` is for. Calling it during
 * server rendering only earns a console warning, so the server takes the effect
 * that never runs there anyway.
 */
const useMeasureEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const windowViewport = (): MenuViewport =>
  typeof document === 'undefined'
    ? { width: 0, height: 0 }
    : {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      };

export function ContextMenu({ model, at, onClose, title, viewport, above }: Readonly<ContextMenuProps>) {
  const aboveEl = useRef<HTMLDivElement>(null);
  const [abovePlace, setAbovePlace] = useState<{ left: number; top: number } | null>(null);
  const [cursor, setCursor] = useState<MenuCursor>(MENU_CURSOR_NONE);
  const [placements, setPlacements] = useState<readonly MenuPlacement[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const paneEls = useRef<(HTMLDivElement | null)[]>([]);
  const baseId = useId();

  // Every pane from the root down to the deepest open submenu. Derived from the
  // cursor rather than held beside it, so "which submenus are open" cannot
  // disagree with "where the keyboard is".
  const panes = useMemo<readonly Pane[]>(() => {
    const list: Pane[] = [];
    for (let depth = 0; depth <= cursor.path.length; depth++) {
      const path = cursor.path.slice(0, depth);
      const rows = menuPaneRows(model.sections, path);
      if (rows.length === 0 && depth > 0) break;
      list.push({ path, rows });
    }
    return list;
  }, [model.sections, cursor.path]);

  useDismissOnOutside(true, rootRef, onClose);

  /**
   * Focus the menu, and give the focus back on the way out.
   *
   * A menu that swallows focus and drops it on `document.body` when it closes
   * costs a keyboard author their place in whatever they opened it from, which
   * is the whole reason Escape is specified as "dismisses *and restores*".
   */
  useEffect(() => {
    const previous = document.activeElement;
    paneEls.current[0]?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  // Measure, then place. A pane renders unplaced (and invisible) for exactly one
  // layout pass — see `.ctx-pane-unplaced`, which hides with `opacity` rather
  // than `visibility` precisely so the effect above can still focus it.
  useMeasureEffect(() => {
    const bounds = viewport ?? windowViewport();
    const next: MenuPlacement[] = [];
    for (let depth = 0; depth < panes.length; depth++) {
      const el = paneEls.current[depth];
      if (!el) break;
      const size = { width: el.offsetWidth, height: el.offsetHeight };
      if (depth === 0) {
        // (the row's height is kept free over the menu, wherever the menu ends up)
        const row = aboveEl.current;
        const lift = row ? row.offsetHeight + ABOVE_GAP : 0;
        const p = placeContextMenu({ x: at.x, y: at.y - lift }, size, { width: bounds.width, height: bounds.height - lift });
        next.push({ ...p, top: p.top + lift });
        if (row) setAbovePlace({ left: Math.max(8, Math.min(p.left, bounds.width - row.offsetWidth - 8)), top: p.top });
        continue;
      }
      const parentEl = paneEls.current[depth - 1];
      if (!parentEl) break;
      const parentRect = parentEl.getBoundingClientRect();
      // `:scope >` matters: panes nest in the DOM (see `MenuPane`), so a bare
      // attribute selector would happily return a row of the same index from a
      // deeper pane and place this one against the wrong thing. The rest of the
      // path has to be exact for the same reason — a selector that quietly
      // matches nothing falls back to the parent's own rect, and a submenu then
      // opens level with the top of its parent instead of level with its row.
      const openedBy = panes[depth].path[depth - 1];
      const rowEl = parentEl.querySelector<HTMLElement>(
        `:scope > [role="group"] > [data-row="${openedBy}"]`,
      );
      next.push(
        placeSubmenu(rowEl?.getBoundingClientRect() ?? parentRect, parentRect, size, bounds, {
          parentFlippedX: next[depth - 1].flippedX,
        }),
      );
    }
    setPlacements(next);
  }, [panes, at, viewport]);

  const activate = useCallback(
    (item: MenuActionItem) => {
      if (item.disabled !== undefined) return;
      // Closed first. `run()` is the module's own action and several of those
      // open a dialog or move the camera — leaving the menu up over the result
      // makes the editor look stuck.
      onClose();
      item.run();
    },
    [onClose],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const outcome = menuKeyDown(model.sections, cursor, event.key);
      if (outcome.type === 'ignored') return;
      event.preventDefault();
      // The editor's global hotkeys live on `window` (`state/bootstrap.ts`), and
      // a bare Escape there means "clear the selection". A menu that dismissed
      // *and* deselected would punish you for changing your mind.
      event.stopPropagation();
      if (outcome.type === 'cursor') setCursor(outcome.cursor);
      else if (outcome.type === 'activate') activate(outcome.item);
      else onClose();
    },
    [activate, cursor, model.sections, onClose],
  );

  const registerPane = useCallback((depth: number, el: HTMLDivElement | null) => {
    paneEls.current[depth] = el;
  }, []);

  const active = activeRowPath(cursor);

  return (
    // `display: contents`, so the wrapper is a DOM parent and not a box: it is
    // what `useDismissOnOutside` tests `contains()` against, while the panes
    // inside it stay `position: fixed`.
    <div ref={rootRef} className="ctx-root">
      {above != null && <div ref={aboveEl} className={`ctx-above${abovePlace ? '' : ' ctx-above-unplaced'}`} style={abovePlace ?? undefined}>{above}</div>}
      <MenuPane
        depth={0}
        panes={panes}
        sections={model.sections}
        cursor={cursor}
        activeId={active === null ? undefined : rowId(baseId, active)}
        baseId={baseId}
        title={title}
        placements={placements}
        onKeyDown={onKeyDown}
        registerPane={registerPane}
        onHover={setCursor}
        onActivate={activate}
      />
    </div>
  );
}

interface MenuPaneProps {
  readonly depth: number;
  readonly panes: readonly Pane[];
  readonly sections: readonly MenuSection[];
  readonly cursor: MenuCursor;
  readonly activeId?: string;
  readonly baseId: string;
  readonly title?: string;
  readonly placements: readonly MenuPlacement[];
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly registerPane: (depth: number, el: HTMLDivElement | null) => void;
  readonly onHover: (cursor: MenuCursor) => void;
  readonly onActivate: (item: MenuActionItem) => void;
}

/**
 * One pane, and the pane it opens.
 *
 * Panes **nest in the DOM** even though they are laid out as independent fixed
 * boxes, and that is not incidental: `aria-activedescendant` may only name a
 * descendant of the element that carries it, so a submenu rendered as a sibling
 * of the root menu would make every announcement in it invalid. Nesting costs
 * nothing — a `position: fixed` child is placed against the viewport whatever
 * its parent is — and it also gives `useDismissOnOutside` a single subtree.
 */
function MenuPane({
  depth,
  panes,
  sections,
  cursor,
  activeId,
  baseId,
  title,
  placements,
  onKeyDown,
  registerPane,
  onHover,
  onActivate,
}: Readonly<MenuPaneProps>) {
  const pane = panes[depth];
  const placement = placements[depth];
  const root = depth === 0;
  const active = activeRowPath(cursor);

  return (
    <div
      ref={(el) => registerPane(depth, el)}
      role="menu"
      // One tab stop for the whole menu, with `aria-activedescendant` moving the
      // announced row. The alternative — roving tabindex — would have to move
      // real focus between panes, and focus leaving a pane is precisely the
      // event that dismisses an overlay here.
      tabIndex={root ? -1 : undefined}
      aria-orientation="vertical"
      aria-activedescendant={root ? activeId : undefined}
      // Only the vertical flip is drawn: a pane that opened upward casts its
      // shadow upward (`--shadow-pop-up` exists for exactly this). The
      // horizontal flip changes nothing about how a pane looks — it is consumed
      // by `placeSubmenu`, so a chain that started leftwards keeps going — and a
      // class nothing styles is a class the next retheme has to work out.
      className={`ctx-pane${placement ? '' : ' ctx-pane-unplaced'}${
        placement?.flippedY ? ' ctx-pane-up' : ''
      }`}
      style={
        placement
          ? { left: placement.left, top: placement.top, maxHeight: placement.maxHeight }
          : undefined
      }
      onKeyDown={root ? onKeyDown : undefined}
    >
      {root && title && <div className="ctx-title" role="presentation">{title}</div>}
      {paneGroups(root ? sections : null, pane.rows).map((group, groupIndex) => (
        <div
          key={group.id}
          role="group"
          className="ctx-group"
          aria-label={group.label}
          // The separator rule, drawn as a top border on every group but the
          // first. An empty section never reaches here — composition drops it —
          // so a rule can never end up sitting above nothing.
          data-separated={groupIndex > 0 ? '' : undefined}
        >
          {group.label !== undefined && <div className="ctx-group-label">{group.label}</div>}
          {group.items.map((item, itemIndex) => {
            const index = group.from + itemIndex;
            const full = [...pane.path, index];
            const opensPane = isPrefix(full, cursor.path) && panes.length > depth + 1;
            return (
              <MenuRow
                key={item.id}
                item={item}
                index={index}
                id={rowId(baseId, full)}
                highlighted={samePath(full, active) || isPrefix(full, cursor.path)}
                expanded={isPrefix(full, cursor.path)}
                onHover={() =>
                  // Hovering a submenu opens it with nothing inside focused, so
                  // the parent row keeps the highlight — which is the row a
                  // pointer author is looking at.
                  onHover(isSubmenu(item) ? { path: full, index: -1 } : { path: pane.path, index })
                }
                onActivate={() =>
                  isSubmenu(item) ? onHover({ path: full, index: -1 }) : onActivate(item)
                }
              >
                {opensPane && (
                  <MenuPane
                    depth={depth + 1}
                    panes={panes}
                    sections={sections}
                    cursor={cursor}
                    activeId={activeId}
                    baseId={baseId}
                    placements={placements}
                    onKeyDown={onKeyDown}
                    registerPane={registerPane}
                    onHover={onHover}
                    onActivate={onActivate}
                  />
                )}
              </MenuRow>
            );
          })}
        </div>
      ))}
    </div>
  );
}

interface MenuRowProps {
  readonly item: MenuItem;
  readonly index: number;
  readonly id: string;
  readonly highlighted: boolean;
  readonly expanded: boolean;
  readonly onHover: () => void;
  readonly onActivate: () => void;
  /** The submenu this row has open, if any. */
  readonly children?: ReactNode;
}

const ROW_ROLE: Readonly<Record<string, 'menuitem' | 'menuitemcheckbox' | 'menuitemradio'>> = {
  [MENU_ITEM.ACTION]: 'menuitem',
  [MENU_ITEM.SUBMENU]: 'menuitem',
  [MENU_ITEM.CHECKBOX]: 'menuitemcheckbox',
  [MENU_ITEM.RADIO]: 'menuitemradio',
};

function MenuRow({
  item,
  index,
  id,
  highlighted,
  expanded,
  onHover,
  onActivate,
  children,
}: Readonly<MenuRowProps>) {
  const submenu = isSubmenu(item);
  const unavailable = item.disabled !== undefined;
  const checkable = item.kind === MENU_ITEM.CHECKBOX || item.kind === MENU_ITEM.RADIO;
  const whyId = `${id}-why`;

  return (
    // `role="none"` so the wrapper adds nothing to the tree: a menu's children
    // must be items and groups, and this is only here to own the submenu.
    //
    // `data-row` lives on the wrapper rather than on the button because the
    // wrapper is what the pane's own children are — it is how a submenu finds
    // the row it hangs off (see the measuring pass in `ContextMenu`). Its box is
    // the button's: the submenu inside it is `position: fixed` and so out of
    // flow, and contributes no height.
    <div role="none" className="ctx-row" data-row={index}>
      <button
        type="button"
        id={id}
        role={ROW_ROLE[item.kind]}
        // `aria-disabled`, never the `disabled` attribute: the row has to stay
        // reachable so the reason below can actually be read. See `menuKeyDown`.
        aria-disabled={unavailable || undefined}
        aria-describedby={unavailable ? whyId : undefined}
        aria-checked={checkable ? item.checked === true : undefined}
        aria-haspopup={submenu ? 'menu' : undefined}
        aria-expanded={submenu ? expanded : undefined}
        title={item.disabled}
        className={`ctx-item${highlighted ? ' ctx-item-on' : ''}${unavailable ? ' ctx-item-off' : ''}${
          !submenu && item.destructive === true ? ' ctx-item-danger' : ''
        }`}
        onMouseEnter={onHover}
        onClick={onActivate}
      >
        <span className="ctx-item-mark" aria-hidden="true">
          {checkable && item.checked === true ? '✓' : null}
          {!checkable && item.icon !== undefined ? <Icon name={item.icon} size={14} /> : null}
        </span>
        {/* ACCRA: one of several with a picture of its own (a bridge's kinds): the tick, then the picture */}
        {checkable && item.icon !== undefined ? <Icon name={item.icon} size={16} /> : null}
        <span className="ctx-item-label">{item.label}</span>
        {item.shortcut !== undefined && <span className="ctx-item-key">{item.shortcut}</span>}
        {submenu && (
          <span className="ctx-item-more" aria-hidden="true">
            <Icon name="chevronRight" size={14} />
          </span>
        )}
        {/*
          The reason it is unavailable, always in the document and never seen —
          the same clip `ui/Hint.tsx` uses for a hint's prose, and here for the
          same reason: `title` reaches a mouse and nothing else, and a greyed row
          that cannot say why is the bug report this whole field exists to stop.
        */}
        {unavailable && (
          <span id={whyId} className={HINT_TEXT_CLASS}>
            {item.disabled}
          </span>
        )}
      </button>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  The host                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Mounts the open session over the whole app.
 *
 * It also owns one of the two dismissals that are not a click: **the tool
 * changed under the menu**. A menu lists what can be done to what was
 * right-clicked *with the tool that was held at the time*, so one still up
 * after the tool moved on is describing a world that no longer exists. (The
 * other is the camera moving, which the viewport owns — it is the only thing
 * that knows.)
 */
export function ContextMenuHost() {
  const session = useContextMenuSession();
  const tool = useEditor((s) => s.activeTool);
  const openedWith = session?.model.context.tool;

  useEffect(() => {
    if (openedWith !== undefined && openedWith !== tool) closeContextMenu();
  }, [openedWith, tool]);

  // Accra Flight: a menu starts with the name of what it is for
  const { hit, selection = [] } = session?.model.context ?? {}, named = session?.model.sections[0]?.label !== undefined;
  const title = useEditor((s) => (named ? undefined : selection.length > 1 ? `${selection.length} picked` : s.entities[hit?.entityId ?? selection[0]]?.name));

  if (session === null || typeof document === 'undefined') return null;
  return createPortal(
    <ContextMenu model={session.model} at={session.at} above={session.above} title={title} onClose={closeContextMenu} />,
    document.body,
  );
}
