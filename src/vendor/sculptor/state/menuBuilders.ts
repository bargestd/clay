/**
 * Constructors for the context-menu item model.
 *
 * `core/contextMenu.ts` declares what a row *is*; this declares the four ways a
 * provider says it. Four menus were written against the raw literals first and
 * every one of them repeated `kind: MENU_ITEM.ACTION` twenty times, which is
 * both noise and a place for a typo to hide — a row built with the wrong `kind`
 * is announced to assistive tech as the wrong thing and nothing fails.
 *
 * Two rules are enforced here rather than left to each provider:
 *
 * - **`disabled` is a reason, and an empty reason is not one.** The item model
 *   already refuses `disabled: true` by typing the field as a string; a blank
 *   or whitespace string is the same bug wearing a different coat, so it is
 *   normalised away to `undefined` and the row stays live rather than greying
 *   out silently with nothing to say.
 * - **A section drops its holes.** Providers build rows conditionally, and the
 *   natural spelling of "not here" is a `null` in the list. Filtering at the
 *   section boundary keeps that out of every call site, and keeps composition's
 *   own "an empty section is not rendered" rule reachable.
 */
import {
  MENU_ITEM,
  type MenuActionItem,
  type MenuItem,
  type MenuSection,
  type MenuSubmenuItem,
} from '@sculptor/core/contextMenu';

/** The fields every row shares. See `MenuEntryBase`. */
interface RowSpec {
  readonly id: string;
  readonly label: string;
  /** A name in the `ui/icons.tsx` registry. Unregistered names render a ◆. */
  readonly icon?: string;
  /** Displayed only — never bound here. */
  readonly shortcut?: string;
  /** The **reason** the row is unavailable, in a sentence the author can act on. */
  readonly disabled?: string;
}

interface ActionSpec extends RowSpec {
  readonly destructive?: boolean;
  readonly run: () => void;
}

interface ToggleSpec extends ActionSpec {
  readonly checked: boolean;
}

/** Blank is not a reason. See the header. */
const reason = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed.length === 0 ? undefined : trimmed;
};

export const menuAction = (spec: ActionSpec): MenuActionItem => ({
  id: spec.id,
  kind: MENU_ITEM.ACTION,
  label: spec.label,
  icon: spec.icon,
  shortcut: spec.shortcut,
  disabled: reason(spec.disabled),
  destructive: spec.destructive,
  run: spec.run,
});

/** An independent on/off. Announced `menuitemcheckbox`. */
export const menuCheckbox = (spec: ToggleSpec): MenuActionItem => ({
  ...menuAction(spec),
  kind: MENU_ITEM.CHECKBOX,
  checked: spec.checked,
});

/** One of a set. Announced `menuitemradio`. */
export const menuRadio = (spec: ToggleSpec): MenuActionItem => ({
  ...menuAction(spec),
  kind: MENU_ITEM.RADIO,
  checked: spec.checked,
});

/**
 * A nested pane.
 *
 * `items` takes holes for the same reason a section does; a submenu that ends
 * up empty is handed a `disabled` reason by its caller, because unlike a
 * section the core has no way to drop it — it is one row, not a run of them.
 */
export const menuSubmenu = (
  spec: RowSpec & { readonly items: readonly (MenuItem | null)[] },
): MenuSubmenuItem => ({
  id: spec.id,
  kind: MENU_ITEM.SUBMENU,
  label: spec.label,
  icon: spec.icon,
  shortcut: spec.shortcut,
  disabled: reason(spec.disabled),
  items: spec.items.filter((item): item is MenuItem => item !== null),
});

/** A run of related rows, with the holes filtered out. */
export const menuSection = (
  id: string,
  items: readonly (MenuItem | null)[],
  label?: string,
): MenuSection => ({
  id,
  label,
  items: items.filter((item): item is MenuItem => item !== null),
});
