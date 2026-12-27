# 10. The engine's windows

27 Dec 2026. Tables, Panels, Errors, trigger areas, playing from the editor and watching a graph. What each is for and how a game uses it:
[`docs/game/kit.md`](../game/kit.md). Code: `src/editor/engine/`.

Tables, Panels and Errors open from **＋** as tabs, with the frame every tab has: list on the left, toolbox, view, dock on the right, status bar.
Undo, redo and Save are at the top right; **⌘S** saves, **⌘Z** and **⇧⌘Z** step, **Esc** closes. A dot on the tab says something is not saved. A
change is in the running game at once; Save writes the file.

## Tables

List: every table, with its rows counted; **+** makes one (it asks its name).

| In the sheet | Does |
|---|---|
| Type in a cell | Kept as soon as it fits the column; red while it does not, and put back if you leave it so |
| Enter, ⇧Enter, ↑, ↓ | Down, up |
| Paste | Rows from a spreadsheet, from the cell you are in; rows are added below as needed |
| A row's number | Picks it. **Ctrl or ⌘** adds or takes out, **Shift** takes all between |
| A column's name | Picks it for the **Column** tab |

Toolbox: Add a row, Add a column, Duplicate the rows, Move the row up, Move the row down, Delete the rows (also the Delete key).
**Column**: Name, Holds (Number, Whole number, Yes or no, Text, One of a list), its list, What it is, Move left, Move right, Delete.
**Table**: its id, Title, What it is for, Size, Open a CSV, Download as CSV, Delete; which graphs read it; what is wrong with it.

## Panels

The view is the game's own drawing of the panel on a screen you choose in the options bar: **Screen** (1600 × 900), **Laptop** (1280 × 720) or
**Phone** (844 × 390). Click a part to pick it. **Try it in the game** shows it over the running game.

Toolbox: Add Box, Text, Button, Bar, Slider, Switch, Choice, Picture, Line, Space, Saved games; Duplicate (⌘D), Move it up (⌥↑), Move it down (⌥↓),
Take it out of its box, Delete.

| Tab | Holds |
|---|---|
| Parts | The parts as a tree; drag one to move it, into a box too. Under it, what the picked part says, does, is of, its size, and when it shows |
| Panel | Id, Title, where on the screen and how far from the edge, whether it is a menu, whether Esc closes it, how dark the game goes behind it; which graphs show it; issues |
| Look | Colours, how solid, round corners, letters' size, typeface: for every panel |

## Errors

Opens from **＋** or from the red count in the status bar, which goes once you have looked. Each error: when first and last, how often, in which
worker, where in the city, what had just been done. **Copy this one**, **Copy all**, **Clear the list** (pressed twice). Nothing is sent anywhere.

## Trigger area

Toolbox ▸ Scene ▸ **Trigger Area**: click round a place, Enter or a double-click closes it. It stands in the city as blue walls while you edit.
Properties: who it notices, how deep and how high, which graphs name it, and who came and went while you play. Its nodes are moved as every
outline's are.

## Playing from the editor

| Where | What |
|---|---|
| Right-click ▸ Play from here | The player stands there, facing the way you look |
| Arrow beside Play | Play from the middle of the view · Play a saved game · Keep what you changed (n) · Stop the game |
| As the game stops | **Keep what you changed while playing?** One tick a value, with what it was and is. **Keep** writes them into the graphs; **Let them go** drops them |

## Watching a graph

The eye in the Graphs toolbox (or **Watch** in the bar). Nodes light with a count, wired inputs show their value, the red dot at a corner stops the
game there. While it is held, the toolbox has **Go on** and **One node on**, and the status bar says where it stands.

## Physics shapes

Bug button ▸ **Physics shapes**: on or off, each kind with its colour, how far round you, and how many lines and how long they take.
