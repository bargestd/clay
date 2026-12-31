/**
 * The editor's right-click menus, as a registry.
 *
 * There was no context-menu system here at all — `ui/ToolGroupButton.tsx` was
 * the only thing in the sculptor that had ever handled a `contextmenu` event,
 * and it handles its own button rather than the viewport. So this is
 * infrastructure rather than a feature: a module contributes a *provider* and
 * (optionally) a *hit-test*, and the core composes whatever the modules said
 * into one menu. Adding a menu to a subsystem must never touch this file, for
 * the same reason adding a subsystem never touches `moduleRegistry.ts`.
 *
 * ## The two halves, and why they are separate
 *
 * A provider answers "what can be done here", and it can only answer that once
 * something has answered "what *is* here". The second question is module-local
 * — only the roads module knows what a road node looks like along a ray — so
 * every module brings its own hit-test, the core picks the winner, and *then*
 * runs every provider against the one agreed hit. Providers therefore all see
 * the same `hit`, including the ones that did not find it: that is what lets a
 * generic selection menu append "Delete · Rename" underneath a module's own
 * items without knowing what the module found.
 *
 * ## Most specific wins
 *
 * One entity can own several distinct subjects — a spline's centreline node, a
 * handle hanging off it, the ribbon between two nodes — and the cursor is
 * usually over more than one of them at once. The rule is the one every editor
 * uses and nobody writes down: **the most specific subject wins**, ties go to
 * the nearest along the ray, and a still-tied pair goes to whichever module
 * registered first. `MENU_HIT` names the three rungs so two modules cannot
 * disagree about what "specific" means by each inventing a scale.
 *
 * ## `run()` calls the module's own action
 *
 * A menu item is a *label on an existing action*, never a second implementation
 * of one. The panel's button and the menu item must end up in the same exported
 * function, or the two paths drift and only one of them stays undoable. There
 * is nothing in the type system that can enforce that, so it is enforced in the
 * suites instead — see `contextMenu.test.ts`, which spies on a shared action and
 * asserts both callers reach it.
 */
import type { Ray } from 'three';
import type { EntityKind, ToolId } from './types';

/* -------------------------------------------------------------------------- */
/*  The item model                                                            */
/* -------------------------------------------------------------------------- */

/**
 * What a row is. `checkbox` and `radio` differ only in how they are announced
 * and drawn — both carry their own `checked`, because a provider recomputes the
 * whole menu every time it opens and so always knows the answer.
 */
export const MENU_ITEM = {
  ACTION: 'action',
  CHECKBOX: 'checkbox',
  RADIO: 'radio',
  SUBMENU: 'submenu',
} as const;

export type MenuItemKind = (typeof MENU_ITEM)[keyof typeof MENU_ITEM];

interface MenuEntryBase {
  /** Unique within its pane. Used as the React key and the DOM row id. */
  readonly id: string;
  readonly label: string;
  /** A name in the `ui/icons.tsx` registry. Unregistered names render a ◆. */
  readonly icon?: string;
  /**
   * Displayed only — the shortcut itself is bound by whoever owns it (usually
   * `state/bootstrap.ts`). A menu that bound its own would be a second binding
   * of the same key, silently shadowing the first.
   */
  readonly shortcut?: string;
  /**
   * The **reason** the row is unavailable. Presence is what disables it.
   *
   * Deliberately not a boolean: a greyed item that will not say why is a bug
   * report waiting to happen, and a `disabled: true` flag makes it easy to ship
   * one without noticing. The string is rendered as the row's tooltip and read
   * out to assistive tech, so the answer is always one hover away.
   */
  readonly disabled?: string;
}

export interface MenuActionItem extends MenuEntryBase {
  readonly kind: typeof MENU_ITEM.ACTION | typeof MENU_ITEM.CHECKBOX | typeof MENU_ITEM.RADIO;
  /** Required by `checkbox`/`radio`, ignored by `action`. */
  readonly checked?: boolean;
  /**
   * Draws the row as a warning. For anything that discards authored work — and
   * such a row's *label* should say what it discards, not merely that it is
   * destructive.
   */
  readonly destructive?: boolean;
  /** Must be the module's own exported action. See the header. */
  readonly run: () => void;
}

export interface MenuSubmenuItem extends MenuEntryBase {
  readonly kind: typeof MENU_ITEM.SUBMENU;
  readonly items: readonly MenuItem[];
}

export type MenuItem = MenuActionItem | MenuSubmenuItem;

export const isSubmenu = (item: MenuItem): item is MenuSubmenuItem =>
  item.kind === MENU_ITEM.SUBMENU;

/**
 * A run of related rows. Sections are the *only* separator mechanism — there is
 * no separator item — so a provider cannot leave a hanging rule above nothing:
 * an empty section is dropped during composition rather than rendered as a gap.
 */
export interface MenuSection {
  readonly id: string;
  /** Optional heading. Most sections want none; a submenu of modes wants one. */
  readonly label?: string;
  readonly items: readonly MenuItem[];
}

/* -------------------------------------------------------------------------- */
/*  What the menu is opened against                                           */
/* -------------------------------------------------------------------------- */

/** Everything known before any hit-test has run. */
export interface MenuProbe {
  /** Viewport-relative client coordinates of the press, in CSS pixels. */
  readonly pointer: { readonly x: number; readonly y: number };
  /** The world ray under the pointer — what a module's hit-test intersects. */
  readonly ray: Ray;
  readonly selection: readonly string[];
  readonly tool: ToolId;
}

/**
 * How specific a hit is. Higher wins.
 *
 * Three rungs rather than a free-for-all, so "specific" means the same thing in
 * every module. Intermediate values are legal — a module with two grades of
 * part can use 21 and 22 — but crossing a rung should mean crossing a real
 * change in what the author is pointing at.
 */
export const MENU_HIT = {
  /** The whole entity: the body of a road, the surface of a lake. */
  BODY: 10,
  /** A named piece of one: a span, a segment, a face. */
  PART: 20,
  /** A single authored control point: a node, a handle. */
  HANDLE: 30,
} as const;

export interface MenuHitCandidate {
  readonly entityId: string;
  readonly kind: EntityKind;
  /**
   * The module-specific thing under the cursor. Opaque to the core; a provider
   * that did not produce it should check `hit.source` before reading it rather
   * than duck-typing another module's payload.
   */
  readonly subject: unknown;
  /** See `MENU_HIT`. */
  readonly specificity: number;
  /** Along the ray, for breaking a specificity tie. Absent sorts last. */
  readonly distance?: number;
}

export interface MenuHit extends MenuHitCandidate {
  /** The id of the contribution whose hit-test produced this. */
  readonly source: string;
}

export interface MenuContext extends MenuProbe {
  readonly hit: MenuHit | null;
}

export type MenuHitTest = (probe: MenuProbe) => MenuHitCandidate | null;

export type MenuProvider = (ctx: MenuContext) => readonly MenuSection[] | null;

/* -------------------------------------------------------------------------- */
/*  The registry                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Where a contribution's sections land in the composed menu. Lower is nearer
 * the top; equal orders keep registration order, which for modules is the order
 * `modules/index.ts` registers them in.
 *
 * The three names exist so the common intent — "mine belongs above the generic
 * ones" — does not have to be spelled as a magic number in five modules.
 */
export const MENU_ORDER = {
  /** What the cursor is actually on. */
  SUBJECT: 0,
  /** Anything about the selection as a whole. */
  SELECTION: 100,
  /** View and camera: always last, because it is never what you came for. */
  VIEW: 200,
} as const;

/** What a module (or anything else) contributes. */
export interface MenuContribution {
  /** Unique. For a module this is its module id. */
  readonly id: string;
  /** Defaults to `MENU_ORDER.SUBJECT`. */
  readonly order?: number;
  /** Optional: a contribution may answer only "what can be done here". */
  readonly hitTest?: MenuHitTest;
  readonly provider: MenuProvider;
}

/** The seam a module reaches the registry through; the id comes from the module. */
export type ModuleMenuContribution = Omit<MenuContribution, 'id'>;

interface RegisteredContribution extends MenuContribution {
  /** Registration index — the stable tie-break behind `order`. */
  readonly seq: number;
}

const contributions: RegisteredContribution[] = [];
let sequence = 0;

/**
 * Add a contribution. Returns its removal function, so a suite (or a module
 * that is torn down) can undo exactly what it did rather than clearing the lot.
 */
export function registerMenuProvider(contribution: MenuContribution): () => void {
  if (contributions.some((c) => c.id === contribution.id)) {
    console.warn(`[contextMenu] provider "${contribution.id}" already registered`);
    return () => undefined;
  }
  const entry: RegisteredContribution = { ...contribution, seq: sequence++ };
  contributions.push(entry);
  return () => {
    const at = contributions.indexOf(entry);
    if (at >= 0) contributions.splice(at, 1);
  };
}

/** Every contribution, in the order the menu composes them. */
export function menuContributions(): readonly MenuContribution[] {
  // Sorted on read rather than on insert: registration is once per session and
  // a menu opens on a human gesture, so neither is hot, and sorting here keeps
  // `registerMenuProvider` free of an ordering invariant to maintain.
  return [...contributions].sort((a, b) => {
    const order = (a.order ?? MENU_ORDER.SUBJECT) - (b.order ?? MENU_ORDER.SUBJECT);
    return order !== 0 ? order : a.seq - b.seq;
  });
}

/** Drop every contribution. For suites; nothing in the app should call it. */
export function clearMenuProviders(): void {
  contributions.length = 0;
}

/** Nearest-and-most-specific ordering. Strict, so a tie keeps the incumbent. */
const beats = (candidate: MenuHitCandidate, incumbent: MenuHitCandidate): boolean => {
  if (candidate.specificity !== incumbent.specificity) {
    return candidate.specificity > incumbent.specificity;
  }
  return (candidate.distance ?? Infinity) < (incumbent.distance ?? Infinity);
};

/** Ask every hit-test what is under the cursor and keep the most specific answer. */
export function resolveMenuHit(probe: MenuProbe): MenuHit | null {
  let best: MenuHit | null = null;
  for (const contribution of menuContributions()) {
    const candidate = contribution.hitTest?.(probe);
    if (!candidate) continue;
    if (best === null || beats(candidate, best)) {
      best = { ...candidate, source: contribution.id };
    }
  }
  return best;
}

export interface ContextMenuModel {
  readonly context: MenuContext;
  readonly sections: readonly MenuSection[];
}

/**
 * Resolve the hit, run every provider against it, and merge what comes back.
 *
 * `null` means **no menu** — no provider had anything to say. The caller must
 * treat that as "do not open", not as "open an empty box": an empty menu on a
 * right-click reads as a broken editor, whereas nothing reads as nothing.
 */
export function buildContextMenu(probe: MenuProbe): ContextMenuModel | null {
  const context: MenuContext = { ...probe, hit: resolveMenuHit(probe) };
  const sections: MenuSection[] = [];
  for (const contribution of menuContributions()) {
    for (const section of contribution.provider(context) ?? []) {
      if (section.items.length > 0) sections.push(section);
    }
  }
  return sections.length === 0 ? null : { context, sections };
}

/* -------------------------------------------------------------------------- */
/*  Keyboard navigation over the model                                        */
/* -------------------------------------------------------------------------- */

/**
 * Where the keyboard is. `path` is the trail of open submenus as row indices in
 * their parent pane; `index` is the focused row of the deepest pane.
 *
 * Indices rather than ids because a menu is built once when it opens and is
 * immutable while it is up, so an index cannot go stale — and unlike an id it
 * cannot collide between two modules that both called a row `delete`.
 */
export interface MenuCursor {
  readonly path: readonly number[];
  readonly index: number;
}

/** Open, with nothing focused yet, so the pointer is free to hover. */
export const MENU_CURSOR_NONE: MenuCursor = { path: [], index: -1 };

/** The rows of the pane `path` addresses. An unreachable path yields none. */
export function menuPaneRows(
  sections: readonly MenuSection[],
  path: readonly number[],
): readonly MenuItem[] {
  let rows: readonly MenuItem[] = sections.flatMap((section) => [...section.items]);
  for (const step of path) {
    const row = rows[step];
    if (!row || !isSubmenu(row)) return [];
    rows = row.items;
  }
  return rows;
}

/** The focused row, or `null` when nothing is focused. */
export function menuRowAt(
  sections: readonly MenuSection[],
  cursor: MenuCursor,
): MenuItem | null {
  return menuPaneRows(sections, cursor.path)[cursor.index] ?? null;
}

export type MenuKeyOutcome =
  | { readonly type: 'cursor'; readonly cursor: MenuCursor }
  | { readonly type: 'activate'; readonly item: MenuActionItem }
  | { readonly type: 'dismiss' }
  | { readonly type: 'ignored' };

const IGNORED: MenuKeyOutcome = { type: 'ignored' };

const move = (cursor: MenuCursor, index: number): MenuKeyOutcome => ({
  type: 'cursor',
  cursor: { path: cursor.path, index },
});

/**
 * One keystroke against the model. Pure, and the whole of the menu's keyboard
 * behaviour — the component only feeds it `event.key` and obeys the answer,
 * which is what lets the behaviour be pinned in a suite with no DOM in it.
 *
 * ## Disabled rows are still focusable
 *
 * Arrow keys land on them rather than skipping them, which is the opposite of
 * what a native menu does and is deliberate here: an unavailable row carries the
 * *reason* it is unavailable (see `MenuEntryBase.disabled`), and a row the
 * keyboard cannot reach is a reason a keyboard user can never read. `Enter` on
 * one does nothing, so nothing is lost by stopping there.
 */
export function menuKeyDown(
  sections: readonly MenuSection[],
  cursor: MenuCursor,
  key: string,
): MenuKeyOutcome {
  const rows = menuPaneRows(sections, cursor.path);
  if (rows.length === 0) return key === 'Escape' ? { type: 'dismiss' } : IGNORED;

  const last = rows.length - 1;
  const focused = rows[cursor.index] ?? null;

  switch (key) {
    case 'ArrowDown':
      return move(cursor, cursor.index < 0 || cursor.index === last ? 0 : cursor.index + 1);
    case 'ArrowUp':
      return move(cursor, cursor.index <= 0 ? last : cursor.index - 1);
    case 'Home':
      return move(cursor, 0);
    case 'End':
      return move(cursor, last);

    case 'ArrowRight':
      // Only ever opens a submenu. At a leaf it is nothing — a context menu has
      // no menubar to walk sideways into.
      if (!focused || !isSubmenu(focused) || focused.disabled !== undefined) return IGNORED;
      return { type: 'cursor', cursor: { path: [...cursor.path, cursor.index], index: 0 } };

    case 'ArrowLeft': {
      // Closes one submenu and puts the focus back on the row that opened it.
      // At the root it does nothing: dismissing the whole menu on a stray ← is
      // the sort of thing that loses an author their place mid-menu.
      if (cursor.path.length === 0) return IGNORED;
      const path = cursor.path.slice(0, -1);
      return { type: 'cursor', cursor: { path, index: cursor.path[cursor.path.length - 1] } };
    }

    case 'Enter':
    case ' ':
      if (!focused || focused.disabled !== undefined) return IGNORED;
      if (isSubmenu(focused)) {
        return { type: 'cursor', cursor: { path: [...cursor.path, cursor.index], index: 0 } };
      }
      return { type: 'activate', item: focused };

    case 'Escape':
      // The whole menu, not one pane. There is exactly one Escape in the editor
      // and it means "put this away" — `ui/useDismissOnOutside.ts` binds the
      // same key for every other overlay, and a menu that needed two presses to
      // leave would be the odd one out.
      return { type: 'dismiss' };

    default: {
      // Type-ahead: one character, jumping to the next row whose label starts
      // with it and wrapping past the end. Single-character rather than a
      // buffered prefix because a buffer needs a timer, and a timer would make
      // this impure for no gain a menu of a dozen rows can feel. (Space never
      // arrives here — it activates, above — so there is no space to exclude.)
      if (key.length !== 1) return IGNORED;
      const wanted = key.toLowerCase();
      for (let step = 1; step <= rows.length; step++) {
        const at = (Math.max(cursor.index, 0) + step) % rows.length;
        if (rows[at].label.toLowerCase().startsWith(wanted)) return move(cursor, at);
      }
      return IGNORED;
    }
  }
}
