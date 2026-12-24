# 03. The editor experience: how others structure it, what the evidence says, three directions

Web research, 22 Dec 2026. Nothing was measured and no code was changed. The studio's own editor was **not** inspected
for this file: remarks about it rest on the description given with the task.

**How claims are marked**

- `[Source: URL]`: the page was opened and read (through a page-to-text tool, so wording is paraphrased).
- `[Extract: URL]`: only a search engine's extract of that page was seen. Weaker: check before building on it.
- `[Judgement]`: my own reasoning, with no source.

## 0. The short answer

1. The likeliest structural cause of "something is off" is **about eight interfaces in one product**: the world editor
   plus about seven full-window modals, each with its own bars and panels. Each has to be learnt again, and each hides
   the game, which is the one thing that makes this editor special. [Judgement]
2. Microsoft described this same failure in Office: each feature was given its own new pane, nothing was reorganised,
   and every pane became one more place to look. [Source: https://learn.microsoft.com/en-us/archive/blogs/jensenh/new-rectangles-to-the-rescue-why-the-ui-part-4]
3. The remedy the engines converged on is to **open the thing where it stands**: the rest of the scene greyed and
   locked, with a breadcrumb back. Unity greys the context by default [Source: https://docs.unity3d.com/6/Documentation/Manual/EditingInPrefabMode.html];
   Unreal's level instances grey out everything else [Extract: https://dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine].
4. Keep one frame (same places for tools, options, library, properties, status) and change only what is **in** it. [Judgement]
5. Painting, UVs and materials should be modes of that frame, not an eighth window. [Judgement]

## 1. How current editors are structured

### 1.1 Summary

| Tool | Structure | Problem it solves | Known complaints |
|---|---|---|---|
| Unreal 5 | Level viewport, modes, Details, a Content Drawer that slides up, asset editors as tabs or windows | Room for the viewport while a huge asset library stays one key away | Drawer closes too eagerly; modes hidden in a dropdown; Details crowded with buttons; new bar takes viewport space |
| UEFN | Unreal with Fortnite changes | Reuses one editor for a narrower audience | No sourced complaints found |
| Unity 6 | Hierarchy, Scene, Inspector, Project; overlays in the Scene view; prefab mode | Any object edited alone or in context | A grid setting split was restored after feedback; prefab transforms cannot be edited in context |
| Godot 4.6 | Docks round a main screen; bottom panels now ordinary docks | One docking system instead of two | Not every dock works in both orientations |
| Blender 5 | Tiled editors, workspaces per task, modes per object, asset shelf | All tools visible, nothing overlapping, one app for many crafts | Asset shelf: popover closing, ordering, brush settings overwritten |
| Roblox Studio | Ribbon with custom tabs, menus, docked panes | Beginners swamped, experts limited by fixed bars | Too spaced out, contrast, cut-off text, fixed button widths, forced switch |
| Substance Painter | Tools bar, contextual bar on top, docks bar, layer stack, properties, 2D and 3D views | Paint without leaving the model | No good recent critique found |
| Marmoset Toolbag 5 | Texture projects with layers; material layers | Texturing and look-dev in one app | Panel layout could not be verified |
| Spline V2 | Sidebar tabs, stage tabs (Preview, Edit, Code), one tool dock, panels that follow selection | A small set of places; selection decides the panel | None found |
| Womp | Few features, simple bars | First-time 3D users | Slow in the browser; ceiling on detail |
| PlayCanvas | Hierarchy, viewport, inspector, assets, toolbar | A familiar engine layout in a browser | None found |
| Plasticity | Bottom command bar, command search on a key, few panels | Speed; viewport stays clear | Relies on knowing or searching commands [Judgement] |
| SketchUp | Few tools with modifier keys; components edited in place | Low learning cost | Fade hides textures while editing a component; Alt sampling faults after a 2025 update |
| Rhino 8 | Command line plus containers holding toolbars and panels | Everything can be arranged | Users cannot tell containers, panels and toolbars apart; regressions |
| Figma UI3 | Canvas, two side panels, toolbar at the bottom | Focus on the canvas, one look for all products | Floating panels slowed people: withdrawn |
| Houdini | Networks, parameters, saved desktops | Everything procedural and adjustable | Dense, inconsistent, dated, says part of the forum |

### 1.2 Unreal Engine 5 and UEFN

- UE5's stated aims were a modern look, smoother workflows and better use of screen space. The Content Browser became
  something to summon and stow, and any tab can dock to a collapsible sidebar.
  [Extract: https://www.unrealengine.com/en-US/blog/unreal-engine-5-is-now-available-in-early-access]
- The drawer closes as soon as focus leaves it; a user asked for a delay that resets on hover.
  [Source: https://forums.unrealengine.com/t/ue5-is-a-big-step-up-in-terms-of-ui-but-it-could-be-a-lot-better-still/259569]
  Another asked for an off switch for auto-hide. [Extract: https://forums.unrealengine.com/t/feature-request-disable-content-browser-auto-hide/1238959]
- Modes went from a row of buttons to a dropdown. A user called it a step back: more clicks, modes hidden. An Epic UX
  programmer answered that it gives labels and leaves room for plugins, and that hotkeys remain.
  [Source: https://forums.unrealengine.com/t/mode-selection-menu-why-a-dropdown-again/513636]
- 5.6 replaced the viewport toolbar everywhere, including asset editors that have a viewport, with grouped sections.
  [Extract: https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-toolbar] When the viewport is narrow
  the items fold into one overflow menu. [Extract: https://dev.epicgames.com/documentation/zh-cn/unreal-engine/viewport-toolbar]
- Preview users said the opaque bar costs viewport space even full screen and wanted it transparent, and wanted to
  remove a Content Browser strip that repeated what was elsewhere.
  [Source: https://forums.unrealengine.com/t/unreal-engine-5-6-preview/2508377?page=2]
- August 2026: a user wrote that per-row action buttons in the property view make the values hard to read, and moved
  them into a context menu in their own engine build. [Source: https://forums.unrealengine.com/t/ue5-editor-ui-ux-problem/2742994]
- Where asset editors open (own window, main window, last docked) is a preference, and people ask how to make "main
  window" the default. [Extract: https://forums.unrealengine.com/t/how-to-make-the-asset-editor-open-locations-default-value-as-main-window/367476]
- UEFN is Unreal with Fortnite-specific changes. [Extract: https://dev.epicgames.com/documentation/en-us/fortnite/uefn-vs-ue-in-unreal-editor-for-fortnite]

**Lesson:** a summoned library needs a pin; a list of modes used all day should be visible, not in a dropdown; keep
buttons off property rows until hover. [Judgement]

### 1.3 Unity 6

- Prefab mode was made because editing an asset meant dragging a copy into a scene, changing, applying and remembering
  to delete it. [Source: https://unity.com/en/blog/technology/introducing-new-prefab-workflows]
- Editing alone then proved poor for judging an asset where it is used, so in-context mode came in 2020.1.
  [Extract: https://blog.unity.com/es/technology/feature-highlight-improved-workflows-for-editing-prefabs-in-unity-2020-1]
- Today: breadcrumb bar; context Normal, Gray (default) or Hidden; other objects cannot be selected; optional
  autosave; Alt opens it alone; the transform cannot be edited in context.
  [Source: https://docs.unity3d.com/6/Documentation/Manual/EditingInPrefabMode.html]
- 6.4 added collapsible panels at the sides of the Scene view that hold overlays, so they stop cluttering the view.
  Snap values moved out of dropdowns onto the overlay. Separate grid size and snap size came back after user feedback.
  Materials can now be dropped straight onto terrain in the Scene view, where before one went through a settings tab.
  [Source: https://docs.unity.com/en-us/engine/6000.6/manual/whats-new/unity64.md]

### 1.4 Godot 4.6

- The Modern theme is the default, with a greyscale option for colour-sensitive work. Bottom panels became normal
  docks; most can float. "Select" was renamed Transform and a **select-only** mode added, to stop accidental moves.
  Nested arrays in the inspector were redrawn to use the width better.
  [Source: https://godotengine.org/releases/4.6/]
- Before that, a proposal noted that three columns become four in the script editor and squeeze the work.
  [Extract: https://github.com/godotengine/godot-proposals/issues/512]

### 1.5 Blender

Blender's own sites refused automated reading, so this uses a mirror of its older design wiki and extracts.

- Its principles: nothing overlaps; nothing blocks; input stays consistent; choose the thing, then the action; run the
  action, then adjust its settings and see it redo; keep data properties apart from tool settings.
  [Source: https://julianeisel.github.io/wiki.blender.org-dump/wiki/Human_Interface_Guidelines/Paradigms.html]
- Current guidelines advise avoiding modal dialogs. [Extract: https://developer.blender.org/docs/features/interface/human_interface_guidelines/dialogs/]
- The asset shelf for brushes replaced having to pick a tool and then a brush that fits it, and was meant to stay
  compact because it is always on screen. [Extract: https://code.blender.org/2024/07/brush-assets-is-out/]
- Complaints: the popover shuts on every click, picking a brush overwrites edited settings, alphabetical order ignores
  type. [Extract: https://devtalk.blender.org/t/brush-assets-feedback/35498]
- 5.2 LTS (July 2026) added online asset libraries. [Extract: https://linuxiac.com/blender-5-2-lts-released-with-node-based-physics-and-online-asset-libraries/]
- Its known weakness is recall: F3 search, pie menus and Quick Favourites all help people who already know a name or a
  key. [Judgement; those three features' current state was not verified]

### 1.6 Roblox Studio, 2024 to 2026

- Reason given: new creators were overwhelmed, experienced ones held back by fixed bars, and the old UI was several
  systems that were hard to extend. After feedback: compact became the default, the ribbon can collapse, a labels
  switch was added, plugins can go on any tab, and an old-to-new map was published. Permanent rollout was announced for
  5 Jan 2026 with no way back. Complaints: contrast of the dark theme, truncated text, blurry icons, slow tab switches,
  tedious custom tabs, forced change.
  [Source: https://devforum.roblox.com/t/an-update-on-the-new-flexible-studio-ui/4085392]
- The top beta complaint was that it felt too spaced out. Hover-to-open bars were also disliked for the delay: people
  asked for click. [Source: https://devforum.roblox.com/t/beta-new-studio-ui-updates/3889612]

### 1.7 Figma UI3: the most useful post-mortem

- Panels floated in the beta. On small screens they cramped the canvas, let the design show through behind them, and
  moved rulers away. What settled it was finding that people worked more slowly. They were fixed to the sides again,
  now resizable. A "minimise UI" state keeps the floating form for focus work.
- Also put back: a checkbox that had become a dropdown (one more click), and blend mode as a readable dropdown in place
  of an icon that needed a tooltip. Unlabelled fields failed accessibility, so labels returned.
- The toolbar stayed at the bottom.
  [Source for all three: https://www.figma.com/blog/our-approach-to-designing-ui3/]
- Users called the floating panels noisy and wasteful, and disliked tools at the bottom while tabs stay on top.
  [Source: https://forum.figma.com/suggest-a-feature-11/launched-fixed-panels-are-back-23789]

**Lesson:** float only what is small and brief. Dock whatever is read for more than a few seconds. [Judgement]

### 1.8 Texture tools

- Painter: a contextual bar fixed at the top of the viewport changes on its left with the tool and holds constant view
  shortcuts on its right; tools dock left or right; a docks bar opens panels beside their button, and they can be torn
  off. [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/interface/toolbars]
- A right click in the viewport brings up the tool's properties at the pointer.
  [Extract: https://helpx.adobe.com/substance-3d-painter/interface/properties.html]
- Toolbag 5 has material layers with or without UVs, blended by vertex colour or painted masks
  [Extract: https://80.lv/articles/learn-how-to-layer-materials-in-marmoset-toolbag-5-from-this-tutorial], and 5.02
  added decal layers and smudge. [Extract: https://digitalproduction.com/2025/08/19/marmoset-toolbag-5-02-rolls-off-the-assembly-line]

### 1.9 Others

- **Spline V2** (Aug 2026): Edit, Code and Preview are three states of one stage; the desktop app opens scenes as tabs.
  [Source: https://spline.design/blog/spline-v2] With nothing selected the panel shows the scene's settings; with a
  selection it shows that object's. [Source: https://docs.spline.design/basics/understanding-splines-ui.md]
- **Plasticity**: a command bar at the bottom; F searches commands, G, R and S transform.
  [Extract: https://doc.plasticity.xyz/plasticity-essentials/command-bar]
- **PlayCanvas**: five areas (hierarchy, viewport, assets, inspector, toolbar). [Extract: https://developer.playcanvas.com/user-manual/editor/interface/]
  It replaced its UI a panel at a time over months. [Extract: https://blog.playcanvas.com/a-new-ui-for-the-playcanvas-editor]
- **Womp**: simple by leaving features out [Extract: https://www.hackdesign.org/toolkit/womp/]; reviewers mention lag.
  [Extract: https://www.producthunt.com/products/womp-3/reviews]
- **Rhino 8**: users could not tell panels, toolbars and containers apart; staff had to explain that a container is just
  a place where the others dock. [Source: https://discourse.mcneel.com/t/ok-guys-toolbars-containers-panels-oh-my/171822]
- **SketchUp**: "fade rest of model" while editing a component is a slider [Extract: https://forums.sketchup.com/t/changes-to-display-menu-in-sketchup-free-web-in-2026/347871];
  Alt turns the paint bucket into a sampler [Extract: https://forums.sketchup.com/t/troubles-with-changing-tools/327842.md].
- **Houdini**: forum critics cite the parameter pane, naming, clicks and a dated look; others say the UI is fine and the
  subject is hard. Threads are mostly 2021 to 2023. [Extract: https://www.sidefx.com/forum/topic/83763/]

## 2. Principles, with the evidence behind them

| Principle | What the evidence says | What it means here |
|---|---|---|
| Modes | Useful when there are more functions than inputs. The danger is acting in the wrong one: show the mode in at least two ways; hold-to-use modes avoid slips but are harder to find. [Source: https://www.nngroup.com/articles/modes/] | Mode name always in one place, plus cursor and accent colour [Judgement] |
| Modals | Only where the interruption is worth it: they block and cover what the person needs to see. [Source: https://www.nngroup.com/articles/modal-nonmodal-dialog/] | Confirming a permanent delete, yes. Editing a vehicle, no [Judgement] |
| Progressive disclosure | More than two levels usually works badly; put everything frequent on the first. [Source: https://www.nngroup.com/articles/progressive-disclosure/] | Section, then "More". Never a section in a tab in a section in a modal [Judgement] |
| Complex tools | Cut clutter without cutting power; keep secondary information on the main screen; ease moves between tools; make the important thing stand out, often by removing rather than adding. [Source: https://www.nngroup.com/articles/complex-application-design/] | Quieten the frame before restyling it [Judgement] |
| Stable places | Experienced users picked commands significantly faster from a flat layout built on spatial memory than from menus or the Ribbon; novices were about equal. [Source: https://hci.cs.umanitoba.ca/publications/details/improving-command-selection-with-commandmaps] | Every editor uses the same five places [Judgement] |
| Resizing | Spatial memory survives scaling better than reflowing. [Extract: https://ir.canterbury.ac.nz/handle/10092/9326] | Shrink or overflow from the end; never rewrap a toolbar [Judgement] |
| No self-rearranging | Office's adaptive menus and shared-row toolbars moved commands about; they added complexity and most customers turned them off. [Source: https://learn.microsoft.com/en-us/archive/blogs/jensenh/combating-the-perception-of-bloat-why-the-ui-part-3] Static split menus beat adaptive ones; ones users set themselves did well. [Extract: https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf] | User-pinned favourites, not "smart" ones [Judgement] |
| Fitts | Near and large is fast; screen edges are effectively endless targets for a mouse; pie items are all equally near; icon plus label makes a bigger target. [Source: https://www.nngroup.com/articles/fitts-law/] | A toolbox floating just above the edge loses the edge's benefit [Judgement] |
| Hick | More choices take longer to decide, but design softens it. [Extract: https://www.nngroup.com/videos/hicks-law-long-menus/] | 50 kinds of object need groups, search and recents, not 50 icons [Judgement] |
| Radial menus | Pies beat linear lists up to about 8 items; deep nesting costs accuracy. [Extract: https://research.google.com/pubs/archive/46567.pdf] In one two-person case, marks were 3.5 times faster than the menu. [Extract: https://people.eecs.berkeley.edu/~fox/summaries/ui/marking_menus.html] | One pie, 8 items at most, one level [Judgement] |
| Recognition | Seeing options is easier than remembering them; gestures and command lines lean on memory. [Source: https://www.nngroup.com/articles/recognition-and-recall/] | A gesture always has a visible twin [Judgement] |
| Icons | Few are understood alone; labels should be visible, not on hover. (2014) [Source: https://www.nngroup.com/articles/icon-usability/] | Labels on by default, with a switch [Judgement] |
| Command palette | One shortcut everywhere, and all commands or it is not much use. [Extract: https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/] It has a discovery problem of its own. [Extract: https://binary.ninja/2024/02/15/command-palette.html] | Cheap and strong as a second route, never the only one [Judgement] |
| Direct manipulation | Immediate, reversible feedback helps learning and recovery; it is slow for bulk work and can fail silently. [Source: https://www.nngroup.com/articles/direct-manipulation/] | Drag for one, Properties for many [Judgement] |
| Preview on hover | A 2002 system showed live previews of commands on hover, which could be kept side by side, for expert open-ended work. [Extract: https://www.lri.fr/~mbl/FundHCI/papers/Terry-UIST02.pdf] | Hover a material: the surface under edit shows it; leave: it reverts [Judgement]. No measured gain was found |
| Contextual bars | Photoshop's floating one is criticised for covering the canvas, not staying pinned and coming back once hidden. [Extract: https://community.adobe.com/questions-712/context-sensitive-taskbar-does-not-stay-pinned-1168415] | Fixed strip, changing contents (Painter's way) [Judgement] |

### 2.1 Noun first or verb first

- Blender's written rule is noun then verb: no tool has to be armed first. [Source: https://julianeisel.github.io/wiki.blender.org-dump/wiki/Human_Interface_Guidelines/Paradigms.html]
- Painting is verb first by nature: arm the brush, then touch things. Allow both, by kind of work: selection then
  action for objects and faces; an armed tool for paint, scatter and paths. [Judgement]
- An armed tool must say so, and Esc must always return to Select. [Judgement]

### 2.2 Undo and non-destructive edits

- Per-document undo breaks on **shared** things: a shared style's change can become impossible to undo from the wrong
  document. One global stack avoids that but may change something not on screen.
  [Source: https://drawkit.github.io/advice/undo.html]
- So, with a shared material library: one history, each entry labelled with its place, and undo of something out of
  view says so (or goes there). [Judgement]
- Fill layers plus masks keep paint editable. Painter warns that removing a mask destroys the effects on it.
  [Extract: https://helpx.adobe.com/substance-3d-painter/interface/layer-stack/masking-and-effects.html]
- How Unreal and Unity scope undo between open asset editors was not found.

### 2.3 Colour: why the frame should be neutral grey

- Colours look different depending on what surrounds them, and a grey of similar lightness to the image reduces the
  error. [Extract, a patent's background section: https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8849027]
- Paint and textile matching uses a standard grey surround (Munsell N8), says a forum answer.
  [Extract: https://community.adobe.com/questions-712/why-is-the-background-color-of-the-photoshop-application-designed-gray-1070353]
- ISO 3664:2009 covered pictures on monitors; a 2025 edition replaced it and dropped the monitor part.
  [Extract: https://standards.iteh.ai/catalog/standards/iso/729e0092-e64d-4f69-9f73-2b2c7b2920c1/iso-3664-2025]
  The surround it asked for was not verified.
- So: no blue or brown tint in panels, one small accent, and a mid-dark grey rather than near-black beside a sunlit
  scene. A plain grey backdrop and neutral light should be one key away when judging a material, since the game's own
  sun and sky tint everything. [Judgement]

### 2.4 Type, contrast, targets

| Item | Minimum | Source |
|---|---|---|
| Text contrast | 4.5:1; 3:1 for large (18 pt, or 14 pt bold); disabled controls exempt | [Source: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html] |
| Icons, control edges needed to see them, selected and focus states | 3:1 against what is next to them | [Source: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html] |
| Click target | 24 by 24 CSS px, or smaller if a 24 px circle on it touches no other target | [Source: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html] |
| Text size on macOS | 13 pt default, 10 pt minimum | [Extract: https://developer.apple.com/design/human-interface-guidelines/typography.md] |

- WCAG was used here for contrast and targets; I found no minimum text size in the pages read.
- Light text on dark reads worse for people with normal sight, and the gap grows as text shrinks.
  [Source: https://www.nngroup.com/articles/dark-mode/] So a dark tool needs **larger**, not smaller, text than a light
  one. [Judgement]
- Suggested floor: 12 px for values and labels, 11 px only for units and hints, two weights, three greys of text, all
  at 4.5:1. [Judgement]

### 2.5 Density, clutter, panels, nesting

- Too airy is as real a complaint as too tight (Roblox, 1.6). A Compact and Comfortable switch answers both. [Judgement]
- Clutter can be measured, and the measure tracks how hard it is to find something in a picture.
  [Extract: https://dspace.mit.edu/handle/1721.1/37593]
- Panels fixed to the sides and resizable is where Figma ended (1.7). Suggest 260 to 420 px, double-click to reset,
  width remembered per side and not per mode. [Judgement]
- Nesting: two levels is the sourced limit (table above). No study of property panels as such was found. In numbers:
  5 to 9 sections, at most one fold inside each, a filter box on top, and anything deeper becomes its own object with a
  breadcrumb. [Judgement]

## 3. One workspace that hosts several editors

| Pattern | Seen in | Good for | Cost |
|---|---|---|---|
| Edit in place, rest greyed | Unity in context, Unreal level instances, SketchUp | Judging the thing where it lives, true light and scale | Things in front block the view; which instances change must be clear |
| Isolation | Unity isolation, "hide rest" | Small or hidden parts, UVs, paint | Loses the context |
| Asset tabs | Unreal, Spline desktop | Several open at once | Layout differs by tab; tabs pile up |
| Task workspaces | Blender, Houdini desktops | Whole different jobs | A place to get lost if each is arranged differently |
| Full-window modal | The editor described | Quick to build, no conflicts | Blocks the world, repeats the chrome, splits undo and library |

(Sources for the first four are in section 1; the good/cost columns are [Judgement].)

**Suggested contract for every editor hosted in the frame** [Judgement]

1. **Enter** by double-click, Enter, or "Edit" in Properties. The camera moves to it; the world greys and locks.
2. **Breadcrumb** at top left: `City > La Palm > Roof > Thatch`. Click to step out; Esc steps out one level.
3. **Scope line** next to it: "Changes 14 places" with "Make this one its own".
4. **Context switch**: World, Grey, Alone. One key cycles. Alone gives the neutral studio light.
5. **Same five places** as the world editor: tools, options strip, library, properties, status.
6. **One undo history, one Save**, one library, one picker.
7. **Coming back** restores camera, selection and open sections exactly.

**Not everything fits in place.** Clothing on a person, a 2D UV sheet, a node graph and a blocks map need their own
surface. They can still be a **split** or a **tab in the same frame**. [Judgement]

**Risk peculiar to this editor:** the game is the viewport, so greying or hiding the world touches the game's own
renderer and frame budget. It has to be designed under the project's performance rules before it is promised. [Judgement]

## 4. The material workflow

| Pattern | Evidence | Suggestion [Judgement] |
|---|---|---|
| Library along the bottom | Blender's shelf (1.5), Unreal's drawer (1.2) | One shelf, all surfaces: search, tags, recents, "in this model", "in view". Pin or auto-hide. Never closes during a drag |
| Drag onto a surface | Painter outlines the part that will receive it. [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/content/importing-assets/import-drag-and-drop] A held Ctrl/Cmd limits the drop to part of the model. [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/interface/settings/shortcuts] | Outline the target and name it at the pointer: "Roof, slot 2, 14 places" |
| Eyedropper | Painter's picker is P (same page); SketchUp uses Alt (1.9) | Hold Alt over anything in the game to pick up its material, scale and tint |
| Slots | Standard in the engines [Judgement] | List with swatches; hover a slot, its faces light up; hover a face, its slot lights up |
| Layer stack | A fill layer holds a material and is not painted on; masks limit it. [Extract: https://helpx.adobe.com/substance-painter/using/layer-stack.html] | Base, then fills with masks (paint, by height, by slope, by edge). Few layers, with the cost of each shown |
| See the mask | Painter: Alt-click shows a layer's mask, Shift-click switches it off (shortcuts page) | Same idea, plus a badge "Painting: mask of Moss" at the top of the view |
| 2D and 3D together | Painter: F1 both, F2 3D, F3 2D, F4 swap (shortcuts page) | Split inside the frame, selection shared both ways, brush cursor in both |
| Size and strength on the canvas | Painter: Ctrl/Cmd and right-drag, across for size, up for hardness (shortcuts page). Blender: F and Shift+F, with typed numbers. [Extract: https://docs.blender.org/manual/en/dev/sculpt_paint/brush/brush_settings.html] | A ring at the pointer shows size, softness and strength as they change; `[` and `]` step it |
| Settings at the pointer | Painter's right click (1.8) | Small HUD: size, strength, softness, last 6 materials. One level |

**Clash to avoid.** The project's rule gives Ctrl/Cmd to adding to a selection, and a Ctrl/Cmd drag to box selection.
Painter's Ctrl/Cmd **left**-drag (flow and rotation) would break it. Use F-style keys or right-drag only. Shift stays
free to erase or double the strength, as the rule already allows. [Judgement]

**Relief (POM) needs its own check**: material balls hide depth faults. Show the preview on a flat piece seen at a low
angle and at an edge, beside the ball. [Judgement]

## 5. Audit: "something feels off"

Testing one person finds about 31% of the problems on average, five about 85%.
[Source: https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/] With a single owner, run several
short tests on different tasks and add one outsider if possible. The tests below are ordinary practice, not sourced
one by one. [Judgement for the whole table]

| Symptom | Likely cause | Cheap test with one person |
|---|---|---|
| Looks busy, eye does not settle | Everything has the same weight; borders on everything | Blur a screenshot: what survives? It should be the game, the selection and the current tool |
| Looks amateur, hard to say why | Several spacings, text sizes, corner radii, greys | List every distinct value in the CSS. More than about 6 of any is a finding |
| "Where was that setting?" | One setting, several homes, or grouped by code | Name 10 settings; point before clicking. Under 8 right means the grouping is wrong |
| Each window feels like another app | Separate chrome per modal | Screenshot all, side by side; mark where Save, Close, Search and Undo sit |
| Lost after closing a window | Camera, selection, sections not restored | Ask "where were you?" after closing |
| Wrong thing happens on click | Mode not visible, armed tool left on | Interrupt mid-task: "What will a click do now?" |
| Fear of trying | Undo missing or unclear in some places | Make 5 changes in 3 editors, undo all. Count what fails |
| Tiring over an hour | Small dim text, long pointer trips | Contrast check; record 10 minutes, note trips across the screen |
| Always scrolling Properties | Rare settings beside frequent ones | Mark settings touched in a week. Untouched go under "More" |
| Panels cover the subject | Floating things over the viewport | Count pixels left for the game at the owner's usual window size |
| Colours wrong once in the game | Tinted frame, odd preview light | Same material in the preview, in grey light, at noon in the game |
| Features forgotten | Icons without names, only shortcuts | Ask for the name of each icon. Under 80% right: add labels |
| Feels slow though it is not | No reaction within the click | Look for controls that wait for work before changing look |

**An afternoon's order** [Judgement]: 1) screenshots of all windows side by side; 2) blur test; 3) list of sizes and
colours; 4) five real tasks recorded, talking aloud, noting clicks, wrong turns and pauses; 5) "what will a click do
now?" ten times; 6) fix the top three, repeat 4.

Good five tasks: put a street material on a roof; change it for one building only; find a setting not used for a month;
fix a car's colour; undo all of it.

## 6. Three directions

All three share: neutral grey, one component set, a command palette, one library, one undo history. [All Judgement]

### A. "Step inside": the world is the only place

Any object opens where it stands, with greyed surroundings and a breadcrumb. Seven modals become scopes of one frame.
Left: tree of the current scope. Right: properties. Bottom: shelf. Top strip: breadcrumb and tool options.

- **For:** uses the one advantage no other editor has, the finished game as the viewport; materials judged in real light
  at real scale; one interface to learn.
- **Against:** the hardest to build; every editor must run inside the game's view; blocked views and moving people need
  "Alone"; greying the world must be made to fit the frame budget; graphs and UVs still need a split.
- **Fits best if** most work is on things already standing in the city.

### B. "Workbenches": a few fixed task layouts

A visible row at the top: World, Model, Surface, People and vehicles, Logic. Same frame and places in each; only the
tools, the shelf's contents and the centre change. The model or surface sits on a neutral stage, with "See it in the
city" one key away.

- **For:** proven (Blender, Painter); easiest to move the present windows into one by one; room for UV splits and
  layers; clean colour judging.
- **Against:** still leaves the world to edit; where something belongs can be unclear (a roof: Model or Surface?);
  layouts drift apart unless one shell enforces them.
- **Fits best if** the new painting, UV and segmentation work will be long, focused sessions.

### C. "Clear view": almost no panels

The game fills the screen. A slim edge bar, a palette on one key, a small card beside the selection with its 5 to 8
main settings, a pie for tools, the shelf only when called. Full Properties is a pinned drawer.

- **For:** calmest look; quickest for someone who knows it; the city is always visible.
- **Against:** leans on memory, with 50 kinds of object; cards cover what they edit (Photoshop's and Figma's floating
  pieces drew just these complaints); weak for layers, masks and UVs, which need steady panels.
- **Fits best if** the owner is the only user for good and works mostly by keyboard.

### Recommendation

**A's behaviour in B's shell.** Build the single frame first, with the library and undo. Move the model editor in first,
because painting and materials need it anyway, with World, Grey and Alone from the first day. Take from C only the
palette and the "minimise" state. Then move one modal at a time, as PlayCanvas did, rather than switching everything at
once, as Roblox was criticised for. [Judgement]

## 7. What could not be verified

- **Blender's sites, its manual, CG Channel and some Adobe and Epic pages refused reading** (403), and Epic's
  documentation came back empty. Unreal docs, asset shelf, 5.x UI changes, F3, pies, Quick Favourites, N-panel and status bar rest on
  extracts, a mirror of an **older** Blender wiki, or judgement.
- No source on the UI of Unreal 5.7 or 5.8 beyond bug threads. Nothing on Houdini 21's UI changes.
- Marmoset's panel layout, Womp's and UEFN's complaints, and Plasticity's design reasons were not found.
- Whether Roblox's January 2026 cut-over happened as announced was not checked.
- Forum complaints are single voices: they show that a problem exists, not how common it is.
- No controlled study was found on depth of property panels, hover previews of materials, or modal against in-place
  asset editing. Those points are practice and judgement.
- The CommandMaps result comes from its abstract, without sizes of effect. The pie-menu figures are from extracts; the
  3.5 times figure is from two people.
- Apple's text sizes were seen in an extract, not on the live page.
