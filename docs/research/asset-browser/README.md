# The Assets window (26 Dec 2026)

Kobina: "now is the time to upgrade the assets browser: 1. with images for the ones that have and the correct icons for the ones that don't.
2. make the modal resizable 3. the category list, grid and preview panes should be resizable 4. the preview pane should have action buttons
for useful actions. reseach on asset browsers with images of how some are will help".

The page: [page/index.html](page/index.html) (open it from the folder; its pictures come from the editor's own).

## What others do

| Browser | What it has | Taken |
|---|---|---|
| [Blender, Asset Browser](https://docs.blender.org/manual/en/latest/editors/asset_browser.html) | Catalogs at the left, pictures in the middle, details at the right with a large preview; a setting for the size of the pictures; both sides can be hidden | The three parts; a picture for everything |
| [Unity, Project window](https://docs.unity3d.com/Manual/ProjectView.html) | Favourites, filters by type and label, a slider for the size of the icons that ends in a plain list | Starred. The slider is his call |
| [Roblox Studio, Toolbox](https://create.roblox.com/docs/projects/assets/toolbox) | Categories, search, a Recent list; a click or a drag puts the thing in the world | Placed lately. Drag into the view was here already |
| [Unreal, Content Browser](https://dev.epicgames.com/documentation/en-us/unreal-engine/content-browser-interface-in-unreal-engine) | Collections, filters, tiles, list or columns; floats or docks along the bottom (known from a search result only, the page was not read: unverified) | The bottom pane was here already |

## What was decided

| Decision | Why | Turned down |
|---|---|---|
| Every asset is shown by a picture of itself, lit the same way, on the same grey | One is found by its look sooner than by its name | Pictures with the city behind them: they do not compare |
| Library models are photographed in the window, as their cards come into sight | Never out of date; an import has its picture at once | Pictures made for everything beforehand |
| What the game draws itself (stands, masts, adverts, bins, buildings, plants, footbridges, arrangements) comes with a picture made by a tool | Those have no model of their own to photograph | An icon for them |
| What has no picture has the icon of what it is | A cube says nothing | One icon for all |
| The window is pulled by any edge or corner and stays in the middle; the lines between its parts are pulled too; a double-click gives back the first size | Sizes are kept, as people expect | A window that is dragged about |
| Buttons in the preview: put it where the view looks, show those placed, swap the picked one for this, and for imported models edit and Blender | What one does next with an asset | Buttons that vanish: they wait in grey and say why |

## Still his call

Size of the pictures and a list view · turning the model in the preview · more buttons.

## What it costs

Nothing in the game: it is in the editor only. The pictures are 228 files, 3.3 MB on disk. A model photographed in the window took about 25 ms each on this Mac.

Pictures are made again with `tools/editor/assetpics.mjs` when a stand, mast, building or plant is added or changes its look.
`tools/editor/assetscheck.mjs` checks the window.
