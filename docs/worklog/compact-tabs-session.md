# CompactTabbedView (20 Nov 2026)

Kobina asked for a tabbed view for tight spaces: 20 px tab heads, a carousel with chevrons that show only when needed
plus a vertical kebab listing every tab once the heads overflow, a scrollable row with no scrollbar, and a pane that
fills the container (less the row) and never exceeds it. Mid-way: "the pane should have the well color for bg", then,
with a picture of the Entities dock: "the well color is the dark color here" — the dock's `--bg` (#1c1c1c), which a
dock's list sits on, not `--sunken` (#1e1e1e), which is what inputs are cut into.

## What is there

- `src/editor/ui/CompactTabbedView.tsx`, `src/editor/ui/compactTabbedView.css`. Not used by any editor window yet.
- Try it: `npm run dev`, then `/src/editor/ui/demo/compact-tabs.html` (dev server only; four containers, the first
  resizable by its corner and by width buttons).
- API: `tabs: { id, label, icon?, title?, disabled?, content }[]`, `activeId` + `onActiveChange` (controlled) or
  `defaultActiveId`, `keepMounted` (panes once shown stay mounted, hidden), `ariaLabel`, `className`, `paneClassName`,
  `style`.

## How it behaves

- Overflow is the heads' own width (`.ctv-track`, `width: max-content`) against the whole row's, so the kebab and
  chevrons taking room cannot flip the answer back and forth.
- Chevrons lie over the strip's ends (22 px, solid behind the glyph, a 7 px fade before it), each only while there is
  more that way. A press pages: the head cut off at that end comes round to the other.
- A vertical wheel scrolls the row sideways (only when it moved, so a row at its end lets the page have the wheel).
- The active head is kept in view clear of the chevrons. Moves of a view's width or less glide; longer jumps (a pick
  from the list) are instant. `strip.scrollTo` only, never `scrollIntoView`, which would also scroll the editor.
- Keyboard: ←/→/Home/End on the heads (disabled ones skipped); ↓/↑ on the kebab opens the list; in the list ↑/↓/Home/
  End, Enter picks, Escape closes back to the kebab (through Clay's `useDismissOnOutside`, so Escape does not also
  clear the selection), Tab closes.
- The list is portalled to the body (in a `.ctx-root`, which carries Clay's tokens there) so no scroll box clips it;
  under the kebab, right-aligned, opens upward when there is more room above, scrolls when taller than the room,
  closes on a window resize or any scroll outside it. Placement is CSS-zoom safe (`currentCSSZoom`).
- Colours: row `--panel-2` (as a dock's group header), pane and active head `--bg` (the well, as under the Entities
  list) with a 2 px `--accent` line, hover `--raised`.
  Every token has the editor's value as fallback, so the view reads right without Clay's stylesheet.

## Checked (Browser pane, 20 Nov)

Geometry by script in all four demo containers: head and every head 20 px, strip scrollbar 0 px, pane = container
less 20 px exactly (Fill pane 160×220 in a 160×240 view, no scroll). Kebab and chevrons appear only on overflow and
go (with an open list) when widened to fit. Chevron paging, arrows past the disabled tab, Home/End, list keyboard,
Escape, outside press, list placement down / up / at 1× and 2.5× CSS zoom (2 px from the kebab, inside the window).
Shot at 4× for the chevron fades: the first build let letters show beside the glyph; fixed and re-shot.

Not checked: inside a real editor window (none uses it yet); Firefox and Safari (only the pane's Chromium).

Perf: editor-only DOM, not in the shipped build; no per-frame work (one ResizeObserver, scroll events setting three
booleans, React skipping renders when unchanged).
