# 11. The regions, by name, and how a window turns each on

Kobina, 2 Jan 2027: "let's give proper names to all the UI regions and sub regions, now that we're extensible and document them together the API for
enabling them". These are the names used in talk, in the guide, in the code's comments and in menus. Every window of Clay is the same frame
(`src/editor/frame/DocShell.tsx`); a window says which regions it wants and what is in them.

```
┌───────────────────────────────────────────────────────────────┐
│ Top bar      Clay menu · Window tabs · ＋      Window actions  │
├───────────────────────────────────────────────────────────────┤
│ Options bar  Tool · Options · Hint               View options │
├──────┬──────┬──────┬─────────────────────────┬───────┬────────┤
│ Left │ List │ Left │ View                    │ Right │ Right  │
│ rail │ pane │ dock │ Toolbox  Chips  View bar│ dock  │ rail   │
│      │      │      ├─────────────────────────┤       │        │
│      │      │      │ Under pane              │       │        │
├──────┴──────┴──────┴─────────────────────────┴───────┴────────┤
│ Bottom pane                                                   │
├───────────────────────────────────────────────────────────────┤
│ Status bar                                                    │
└───────────────────────────────────────────────────────────────┘
   Over all of it: Floating panel · Window · Question · Menu
```

## The regions

`kit` is `makeKit(id, layout, { … })`; `<DocShell …>` is the window itself.

| Region | What it is | Turned on by | Unless said |
|---|---|---|---|
| **Top bar** | One for the whole editor | always there | |
| · Clay menu, · Window tabs | What is open, and how to open more | `useDoc(id, { title, icon, kit, close })` puts a window's tab there | |
| · Window actions | Undo, redo, Save, Play | `bar={…}` | empty |
| **Options bar** | The tool in hand and its options | `makeKit(…, { bar: true })`; the person's own choice: `setBar(kit, on)`, read with `useBarOn(kit)` | on |
| · Tool, · Options, · Hint, · View options | From left to right | `tool={{ icon, name }}`, `options={…}`, `hint="…"`, `optionsEnd={…}` | empty |
| **List pane** | The frame's own list, with its search | `list={{ title, icon, node, acts, find }}` | none |
| **Left rail**, **Right rail** | A button for each panel of that side | `makeKit(…, { rails: 'both' })` | the right one alone |
| **Left dock**, **Right dock** | Groups of panels, up to five a side | `makeKit(id, layoutOf([[['a', 'b'], 'a', 'left'], [['c'], 'c']]))`: each group its panels, the one in front, its side | one group, on the right |
| · Panel | One tab of a dock | `tabs={{ id: { title, icon, node } }}` | |
| · Panel head | Its name, its count, its own buttons, pop out, put away, menu | `acts`, `count` in the same | its name |
| **View** | What the window is for | `view={<main className="viewport-host">…</main>}` | |
| · Toolbox | The strip of tools at its top left | `<Palette items={…} />` in the view | none |
| · Chips | Small bars at its top: which side is shown, in what light | `chips={…}` | none |
| · View bar | At its top right: how the view is looked at. The camera's tools, or Code, Graph and Both | `<ViewBar label="…">` with buttons or `<Choices value of pick>` in it (`frame/ViewBar.tsx`) | none |
| · View tabs | The row of open files over a view; a view can be split into two **tab groups** | `<CompactTabbedView tabs … onKebab onMenu>` | none |
| **Under pane** | Along the bottom of the view, between the docks | `makeKit(…, { lows: ['under'] })`: any panel can then be put there | none |
| **Bottom pane** | Along the bottom of the whole window, under the docks too | `makeKit(…, { lows: ['bottom'] })` | none |
| **Status bar** | The last line | `status={…}` | none |
| **Floating panel** | A panel let go of its dock | its head's button or menu; `popOutTab(id, null, undefined, kit)` | every panel can |
| **Window** | Settings, Assets, Sounds: in the middle, carried by its head, sized by its edges | `<Modal name sizes={{ w, h, least }} close>` (`frame/Modal.tsx`) | |
| **Question** | A name asked for, or "are you sure" | `askName({ … })`, `askSure({ … })` (`frame/Ask.tsx`) | |
| **Menu** | On a right click or a ⋮ | `menuAt(sections, { x, y })` | |

Which pane a panel begins in: `makeKit(…, { lows: ['under', 'bottom'], low: { console: 'under' } })`. From then on it is the person's: the panel's menu
has **Dock it back**, **Pop out**, **Under the view** and **Along the bottom** (the last two only where the window turned them on), and where it was put is
kept in the browser. `showTab(id, false, kit)` shows a panel wherever it is.

## Who has what

| Window | Rails | Options bar | List pane | Under pane | Bottom pane |
|---|---|---|---|---|---|
| The world | right | yes | Scene entities | | Assets, Sounds and Graphs |
| Scripts | both | no | no: Files is a panel | the console at first | if it is put there |
| Models, vehicles, people, tables, panels, graphs | right | yes | yes | People: the animation's bar | |

## For a plugin

A plugin (`public/clay/plugins.md`) has three of these today: `clay.panels.add` is a **panel** in the right dock of the world, `clay.tools.add` a tool in its
**toolbox**, and that tool's `options()` its part of the **options bar**. The person can carry its panel anywhere a panel goes. A window of a plugin's own, with
the regions it chooses, is not open to plugins yet.
