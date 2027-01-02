# On-screen panels: what a full maker needs

Research, 2 Jan 2027. Nothing is built yet.

How to read it: a plain link is a page that was opened. **(s)** means only a search result's summary of that page was seen. **Unverified** means
nothing that could be opened says so. Lines marked **ours** are this report's own judgement, or come from reading our code.

## 1. What we have today (ours, from the code)

- Format `src/game/kit/screens.ts`, drawing `src/ui/screens.ts`, what is up and keys `src/game/kit/menus.ts`, editor `src/editor/engine/Panels.tsx`.
- 13 kinds of part. A panel sits in one of 9 places. Inside it, boxes run down or across. Sizes are fixed pixels or "as big as what is in it".
- One theme for every panel. A part has four text sizes, bold, quiet and three box fills; no colour, picture or state of its own.
- `{name}` in a text, a bar from 0 to 1, and `when` (shown while a value is not zero or empty). No sums and no "more than".
- A button does one thing and tells the graphs. Nothing else on a panel can be pressed, and no part hears hover, focus or time.
- **No lists.** The mall till has six hand-made buttons, `{i1}` to `{i6}`, filled by code. A seventh good cannot be shown, and one that costs too
  much looks the same as the others: it only answers after it is pressed.
- Up and down go through parts in order. The gamepad has up, down, yes and back: no left, right, shoulders or stick. The first button is focused
  each time a menu comes back to the top, not the one left.
- `hold` means both "the game stands still" and "the menu takes the keys". A wheel, or a talk while the world goes on, needs one without the other.
- Everything is looked at ten times a second and written only when different. Cheap, but too slow for a needle or a marker that follows a person.
- Already there to reuse: tables, settings, `{key:jump}` (shows the key or gamepad button in use), the minimap, full map and driving meters (each
  drawn in a worker, none of them a part yet), the timed question (`kit/ask.ts`), the graphs, and the page's `viewport-fit=cover`.

## 2. How the engines do it

### Unreal (UMG, CommonUI, viewmodels)
- **Anchors.** A part's place is a minimum and maximum point on its parent plus offsets. Presets pin it to a corner, or stretch it
  ([anchors](https://dev.epicgames.com/documentation/en-us/unreal-engine/umg-anchors-in-unreal-engine-ui)).
- **Free canvas for the outside only.** Epic accepts it for the root of a HUD or menu, and asks for rows, columns, grids and overlays inside
  ([guidelines](https://dev.epicgames.com/documentation/en-us/unreal-engine/optimization-guidelines-for-umg-in-unreal-engine)).
- **Never poll.** Bound attributes are asked every frame; Epic says never to use them raw, and to send an event when the value changes (same page).
- **Viewmodels** hold the data a screen needs and push a change to the parts bound to it: once, one way, back, or both ways, with converters
  between. Epic still marks it Beta
  ([viewmodel](https://dev.epicgames.com/documentation/en-us/unreal-engine/umg-viewmodel-for-unreal-engine)).
- **Lists.** A list makes entries only for what can be seen: 200 items with 5 showing makes about 5 (s,
  [ListView](https://docs.unrealengine.com/5.1/en-US/PythonAPI/class/ListView.html)). Tiles have one entry part, one size, spacing, selection,
  wrap-round and "select as you move"
  ([TileView](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TileView)).
- **Animation.** Named tracks of keys on a timeline, played and stopped by logic
  ([animating](https://dev.epicgames.com/documentation/en-us/unreal-engine/animating-umg-widgets-in-unreal-engine)). Cheapest first: in the
  material, simple tweens, the timeline, anything that changes layout. Short frequent ones, such as damage numbers, should be simple tweens
  ([guidelines](https://dev.epicgames.com/documentation/en-us/unreal-engine/optimization-guidelines-for-umg-in-unreal-engine)).
- **Input goes to the top layer.** The top tree gets it and hands it to the part that is ready. Shoulders can stay with the tab bar while the
  cross moves in the list. When a layer closes, the right part below has the input again
  ([CommonUI](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-advanced-multiplatform-user-interfaces-with-common-ui-for-unreal-engine)).
- **Reuse.** A template leaves named holes that each version fills with parts of its own
  ([named slots](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-named-slot-widgets-for-ui-templates-in-unreal-engine)).
- **Screens.** A curve turns screen size into a scale, usually by the shortest side
  ([DPI](https://dev.epicgames.com/documentation/en-us/unreal-engine/dpi-scaling-in-unreal-engine)). A safe zone part keeps its children off cut edges
  ([safe zones](https://dev.epicgames.com/documentation/en-us/unreal-engine/umg-safe-zones-in-unreal-engine)).

### Unity (UI Toolkit)
- It borrows the web's model. States are hover, pressed, focus, disabled, enabled and checked, and they combine; no new ones can be made
  ([states](https://docs.unity.com/en-us/engine/6000.0/manual/uitoolkits/uielements/uie-uss/selectors/pseudo-classes)).
- Changes of style ease over a time. Unity recommends moving, turning and scaling, because other properties can lay the page out every frame
  ([transitions](https://docs.unity.com/en-us/engine/6000.0/manual/uitoolkits/uielements/uie-uss/properties/uie-transitions)).
- A list fills the visible part only and reuses its rows. A row can be a template with bindings, with no code. Equal heights are faster
  ([ListView](https://docs.unity.com/en-us/engine/6000.0/manual/uitoolkits/uielements/uie-element-ref/uie-uxml-element-list-view)).
- Templates can be changed per copy by naming a part inside. **Two gaps to avoid**: styles cannot be changed that way, and data binding does not
  work through it ([templates](https://docs.unity.com/en-us/engine/6000.0/manual/uitoolkits/uielements/uie-structure-ui/uie-uxml/uie-reuse-uxml-files)).
- A binding can update when told, when its source changed, or every time (s,
  [triggers](https://docs.unity3d.com/ScriptReference/UIElements.BindingUpdateTrigger.html)).

### Godot (Control)
- Boxes, grid, wrap, tabs, scroll, margins, fixed shape and folding are each a container. A child says fill, expand and its share; it gives up a place
  of its own while in one ([containers](https://docs.godotengine.org/en/stable/tutorials/ui/gui_containers.html)). Anchors are for outside them
  ([anchors](https://docs.godotengine.org/en/stable/tutorials/ui/size_and_anchors.html)).
- **The order looks are found in**: the part's own value, themes up the tree, the project's theme, the default. A theme can hold named versions of a
  kind, such as a Header kind of label ([themes](https://docs.godotengine.org/en/stable/tutorials/ui/gui_skinning.html)).
- Focus finds the nearest neighbour by itself, and can be set by hand where it guesses wrong. Something must be focused at the start
  ([navigation](https://docs.godotengine.org/en/stable/tutorials/ui/gui_navigation.html)).
- Parts send signals for focus and the mouse coming and going, and carry a tooltip and a name for screen readers
  ([Control](https://docs.godotengine.org/en/stable/classes/class_control.html)).
- Rich text has colours, pictures, links, hints and moving effects. What a player typed must be made safe first
  ([rich text](https://docs.godotengine.org/en/stable/tutorials/ui/bbcode_in_richtextlabel.html)).

### Figma: logic for people who do not code
- **Layout words**: down, across, wrap or grid; each part hugs, fills or is fixed, with a least and a most; one part may ignore the flow
  ([auto layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout)).
- **Triggers**: click, drag, while hovering, while pressed, key or gamepad, enter, leave, down, up, after a delay
  ([triggers](https://help.figma.com/hc/en-us/articles/360040035834-Prototype-triggers)).
- **Actions** are a list run from top to bottom, and the order matters. One of them is If / Else, holding more actions
  ([conditionals](https://help.figma.com/hc/en-us/articles/15253220891799-Multiple-actions-and-conditionals)). Another sets a variable, with sums
  ([variables](https://help.figma.com/hc/en-us/articles/14506587589399)).
- **Components** show a few settings: yes or no, text, which part is swapped in, version, and an open slot. Settings of parts inside can be brought
  up to the top ([properties](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties)).
- People report hover states getting stuck when the same hover also sets a variable (s,
  [forum](https://forum.figma.com/t/hovering-and-conditional-variables-conflicting/83115)). So looks for hover should be states, not actions (ours).

## 3. What large games say

- **The web's way of drawing is used in big games.** Civilization VII's interface is HTML, CSS and JavaScript in Gameface, one interface for PC,
  consoles and handhelds ([maker's case study](https://coherent-labs.com/blog/casestudies/firaxis-case-study/)). Minecraft's team says web screens
  can hold 60 fps on slow devices if used well, that touching page elements costs orders of magnitude more than plain values, and that React's
  comparing of trees is its dearest part ([their notes](https://react-facet.mojang.com/docs/game-ui-development/overview)).
- **Gameface's advice on data**: bind one plain value where it changes often and work it out beforehand; do not join texts on every change; move
  bars by transform, since width lays the page out again
  ([data binding](https://guide.coherent-labs.com/logic-and-interactions/data-binding--ui-state/data-binding-basics/)).
- **Destiny** uses a free cursor on consoles. It slows over an item and the item swells a little; tuning that took long trial and error
  ([report of the talk](https://kotaku.com/what-destiny-s-menus-could-have-looked-like-1765527082), [talk](https://gdcvault.com/play/1023107/Tenacious-Design-and-The-Interface) (s)).
- **God of War Ragnarök** ([interview](https://80.lv/articles/a-deep-dive-into-god-of-war-ragnar-k-s-user-interface)): about 80% of the interface was
  rebuilt; it had 58 MB; every element had to take larger text, often by layouts that push each other; each text size grows by its own curve, so
  headings do not get huge; and all HUD messages go through one queue. Most HUD parts can be always on, called up by a swipe, or off, and icons
  scale apart from text ([options](https://www.playstation.com/en-ca/games/god-of-war-ragnarok/accessibility/)).
- **Cyberpunk 2077** had to carry thousands of separate interface pieces across its city, beyond menus and HUD
  ([talk summary](https://gdcvault.com/play/1034160/User-Interface-in-Cyberpunk-2077)). A critique of it: top tabs change place, nested pages lose the
  way back, and decoration drowns what matters ([critique](https://interfaceingame.com/articles/cyberpunk-2077-ux-ui-critique)).
- **Horizon Forbidden West** starts with as little HUD as possible (s, [Game Informer](https://gameinformer.com/feature/2022/01/06/eight-promising-improvements-coming-to-horizon-forbidden-west)).
- **Forza Horizon 5** has larger menu text and high contrast (s, [Xbox](https://news.xbox.com/en-us/2021/11/04/gaming-for-everyone-the-accessibility-features-of-forza-horizon-5/)).
  **Halo Infinite** has three text sizes and a straight-line way through menus (s, [support](https://support.halowaypoint.com/hc/en-us/articles/4408122295444-Accessibility-features-in-Halo-Infinite)).

### Xbox's rules, in numbers
| | At 1080p | Source |
|---|---|---|
| Smallest text, television | 26 px | [101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) |
| Smallest text, PC | 18 px | 101 |
| Phone | 18 px at 100 dots an inch, more in step | 101 |
| Player can enlarge text | to 200%, nothing lost, scrolling one way only | 101 |
| Text and things that matter against what is behind | 4.5 : 1 | [102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) |
| Large things, and greyed-out text | 3 : 1 | 102 |
| High contrast mode | 7 : 1 | 102 |

They are measured from the lowest tail to the highest stem, so a font size is not quite the number. **Our theme's text is 16 px by default, and
small text is 0.82 of that (about 13 px): both are under the PC minimum** (ours).

Also: everything reachable by cross or keys alone; a straight list loops, a grid does not; order follows the picture when sizes change; big sets
have a second way in, such as filters or search ([112](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/112)).
Focus is always plain to see, and a dialog takes it and keeps it ([113](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/113)).

## 4. Twelve real screens, as a test

Where a page did not say something, "needs" is our reading of that kind of screen. **None of the twelve can be built today.**

1. **Open world HUD, GTA V.** Map, health, armour, ability, weapon and ammo, money, street, car's name; wanted stars only while wanted
   ([wiki](https://gta.wiki/w/HUD)). *Today*: bars, texts and one picture per star, in separate panels. *Missing*: the map as a part, stars from one
   number, bars with colours of their own, things that show for some seconds and go.
2. **Weapon wheel, GTA V.** Eight slots round a ring, ammo in each, name and attachments in the middle, stats top right with blue and red for better
   and worse. Open while held; letting go takes the one lit; the game slows ([wiki](https://gta.wiki/w/Weapon_Wheel)).
   *Missing*: the ring, picking by angle, held and let go, input while the game goes on, a list, compare colours.
3. **Inventory, Diablo IV.** Hero and stats, slots for what is worn, tabs for kinds, a grid with limited room, currencies
   ([guide](https://www.gamepressure.com/diablo-iv/interface/z0109a5)); pointing and a key sets the item beside the one worn, gains in green
   ([guide](https://www.gamepressure.com/diablo-iv/how-to-compare-items/z4109c7)). *Missing*: grid, tabs, chosen item, details beside it, hint,
   compare, empty slots. Dragging items is unverified.
4. **Shop, Resident Evil 4 remake.** Sell, buy or upgrade weapons, recipes, repairs, a second currency, a bigger case
   ([guide](https://www.gamepressure.com/resident-evil-4-1/merchant/zd10a65)). How it says "not enough" is unverified; greying, a reason and a
   confirm are our own test. *Missing*: list, tabs, chosen item, greyed-out state, sums, several actions, amount to buy.
5. **Talk with a timer, The Walking Dead.** Choices, and for some a countdown at the bottom; run out, and silence is the answer
   ([Wikipedia](https://en.wikipedia.org/wiki/The_Walking_Dead_(video_game))); four buttons and a shortening line (s,
   [Giant Bomb](https://giantbomb.com/wiki/Concepts/Timed_Decisions)). *Missing*: choices from data, a timer that acts, letters appearing,
   input while the scene goes on. `kit/ask.ts` is close.
6. **Quest log, Cyberpunk 2077.** Tabs for jobs, gigs and done, distance to each, track and untrack (s,
   [Game8](https://game8.co/games/Cyberpunk-2077/archives/427117)). *Missing*: tabs, grouped list, chosen quest and its steps, filter and sort,
   remembered place.
7. **Map with filters, The Witcher 3.** Filters choose which icons show (s,
   [Vulkk](https://vulkk.com/2022/12/12/the-witcher-3-next-gen-update-everything-you-should-know/)). *Missing*: the map as a part, pins from data,
   ticks that filter them, a hint on a pin, cursor and zoom by stick. Our own full map (M) is fixed code.
8. **Race HUD, Gran Turismo 7.** Place of how many, lap of how many, course map, lap times, speed and gear, rev counter, fuel, tyres from white to red
   (s, [manual](https://gran-turismo.com/us/gt7/manual/race/02)). *Missing*: dial, time format, colour from a value, a list of laps, smooth needles,
   map. Our driving meter is fixed code.
9. **Football, EA Sports FC 26.** Score and clock with a drop-down, either can be off; 2D or 3D radar with team colours; a marker over the player that
   fades as they tire ([EA](https://www.ea.com/able/resources/ea-sports-fc/fc-26)). *Missing*: clock format, colours from data, one team part used
   twice, slide down, radar, marker in the world.
10. **Character creator, Cyberpunk 2077.** Long lists of choices, 39 hair styles, the body turned by triggers
    ([Kotaku](https://kotaku.com/cyberpunk-2077-s-character-creator-the-kotaku-review-1845882374)). Its faults are a warning: no zoom, and a stick
    that moved the list instead of the body. *Missing*: choices from data, swatches, steps, "points left", a live view of a model.
11. **Numbers and bars over people, Warframe.** Colours by kind of hit; big hits stay longer and push small ones out; scale, opacity, short numbers and
    off are options ([wiki](https://wiki.warframe.com/w/Damage_Numbers)). A part at a projected point is not hidden by walls unless something
    checks ([tutorial](https://uhiyama-lab.com/en/notes/ue/widget-component-damage-numbers/)). *Missing*: all of it.
12. **Results, Smash Bros. Ultimate.** Winner first, then ranks and portraits, then a page of stats for each player
    ([wiki](https://www.ssbwiki.com/Results)). Numbers that count up are unverified here, but asked for. *Missing*: sorted list, parts that come in
    one after another, counting numbers, pages, a live model.

### What is missing, by how many of the twelve need it
| Missing today | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Screens |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Look of its own and states (chosen, focus, greyed out, colour from a value) | x | x | x | x | x | x | x | x | x | x | x | x | **12** |
| Values worked out: sums, more than, time and money formats | x | x | x | x | x | x | x | x | x | x | x | x | **12** |
| Lists: one row made, repeated for the data | x | x | x | x | x | x | x | x | | x | x | x | **11** |
| A part made once, used many times with settings | | x | x | x | x | x | x | | x | x | x | x | **10** |
| Several places on one screen, overlap, fill and share of room | x | x | x | x | | x | x | x | | x | | x | **9** |
| Several actions with If / Else | | x | x | x | x | x | x | | | x | | x | **8** |
| Values of the panel's own (chosen item, open tab) | | x | x | x | x | x | x | | | x | | | **7** |
| Motion: come in, go, tween, count | | x | | | x | | | x | x | | x | x | **6** |
| Focus any way, shoulders, remembered | | x | x | x | | x | x | | | x | | | **6** |
| Tabs and pages | | | x | x | | x | | | | x | | x | **5** |
| A scrolling part | | | x | x | | x | | | | x | | | **4** |
| After a time, every so often | x | | | | x | | | | | | x | x | **4** |
| Live map | x | | | | | | x | x | x | | | | **4** |
| Takes input while the game goes on | | x | | | x | | | | | | | | **2** |
| Ring, wheel, dial | | x | | | | | | x | | | | | **2** |
| Grid | | | x | | | | | | | x | | | **2** |
| Hint by a part | | | x | | | | x | | | | | | **2** |
| Follows a thing in the world | | | | | | | | | x | | x | | **2** |
| Live view of a model | | | | | | | | | | x | | x | **2** |
| Text box; dragging items | | | | | | | | | | | | | 0 shown |

The bottom rows are few because we picked one screen of each kind; each is still the whole of its kind. **Seven things make up most of the gap**, and
the first seven rows are one piece of work: data, looks and logic lean on each other.

## 5. What this says we should build

All of this section is our proposal. Page elements and CSS stay: layout, text, focus and screen readers are already there, and Gameface exists to give
games the same. Old files must open and look the same: `at`, `when`, `bind` and `action` stay as short ways of writing the new.

**1. Layout.** Two rules, Unreal's and Godot's. On the screen itself, each top box is *pinned*: one of the 9 places with an offset, or stretched along a
side, or the whole. Inside, boxes flow: down, across, wrap, grid, on top of each other, ring. Each part, each way: *as big as what is in it*, *fill*
(with a share), or *fixed*, with a least and a most. One part may leave the flow and pin to its box (a badge on an icon). Dragged in the editor, with
the pins drawn.

**2. Parts.** New: list, tabs, scroll, ring (bar, dial or slices), text box, tick, icon, text with styles in it, map, live model, slot. Any box can be pressed.
Map and meter are the workers we have, in a part. Existing 13 stay.

**3. Look.** The theme gets named styles ("Heading", "Gold button") and named colours. A part picks a style, then may change single things: text, fill (colour,
fade, picture with stretchable edges), edge, corners, shadow, see-through, size, turn. Same order as Godot: the part, its style, the theme. Then
*states*: pointed at, focused, pressed, chosen, greyed out, each only what differs. A value can drive a look ("red when health is under 0.25"). High
contrast is a second set of the theme's colours.

**4. Motion.** Three depths. *Ready-made*: come in, go, change (fade, slide, grow, shake, pulse), with time, curve and a step between rows. *Ease*: any change of
state, bar or number runs over a time, and numbers count. *Timeline*: keys on tracks, played by an action, last to be built. Only moving, scaling, turning
and see-through by default; the editor marks anything else as costly.

**5. Data and lists.** One way to name a value everywhere: `game.`, `table.`, `setting.`, `panel.` (its own), `item.` (this row), `in.` (given by who opened
it). A list takes a table, or a list a graph or script gives, then *only where*, *sort by*, *at most*, and *when empty show*. Its row is made once on the
canvas. A chosen row is a value of its own (`panel.chosen`). Long lists make only what shows, above about 50 rows, equal heights first.
Formulas are short: + - × ÷, more, less, same, and, or, not, if, round, min, max, count, and formats for money, time, short numbers and key names. Picked
from menus, or typed. Read once into a small tree: never run as JavaScript.

**6. Logic.** On any part, a list of *When / Only if / Do*:
- *When*: pressed, held, let go, pointed at, left, focused, chosen, changed, a key or gamepad button, opened, closed, after a time, every so often, a value
  became something, a message came.
- *Do*, top to bottom: set a value, add to one, open, close, swap page, play motion or sound, focus, choose a row, wait, If / Else, tell the game (with values),
  ask the game and wait for yes or no.
- The panel never takes money itself: it *asks*, the game answers, and the panel shows which. Saves, cheats and online play then stay in one place.
- Long logic moves to a graph, by a button that makes the graph from the list. New graph nodes: panel message with values, answer, set list, get value,
  play motion. Same calls from a script: `kit.show('shop', { shop: 'baker' })`, `kit.on`, `kit.set`, `kit.answer`.

**7. Reused parts.** A piece is its own file with named settings (text, number, yes or no, colour, picture, choice, list), messages it sends, and slots.
Changing the piece changes every copy; a copy keeps only what differs, and shows a mark and "put back". Unlike Unity, looks and data can both be set per copy.
This is the same idea as prefabs in the world, so **both should share one way of keeping and showing differences**.

**8. Keys and gamepad.** Focus goes to the nearest part that way, by where parts are at that moment: edges, not middles
([Chrome's method](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/spatial-navigation)), with "up goes to" set by hand if needed.
Shoulders change tabs, triggers change pages, a stick scrolls, turns or picks by angle. The place is remembered per panel. Lists loop, grids do not.
Split `hold` into three: *game goes on / slows / stands still*, *takes input or not*, *mouse free or not*. The top layer that takes input gets it.
A row of button prompts makes itself from what can be done now. A free cursor like Destiny's is for later.

**9. In the world.** A piece can follow a thing, a place or a person, with height, how far, grow or fade with distance, hide behind walls, and stay at the screen's
edge with an arrow. One shared layer, points worked out in one Rust call a frame, elements reused, the nearest and most important kept. Screens on
walls and dashboards are a different job (a picture in the world) and wait.

**10. Screen sizes.** Everything is drawn for 1080 high and scaled by the shorter side, with a floor so text stays readable. Insets come from the browser
([safe area](https://developer.mozilla.org/en-US/docs/Web/CSS/env)) plus a player's HUD margin. A panel may have a *narrow* version: only what differs
on a phone. The editor shows phone, laptop, 16:9, ultra-wide, large text and long words side by side.

**11. For everyone.** Text floor 18 px on a PC and 26 px on a television; text to 200% and icons apart from it, every panel checked at 200%. Contrast is
worked out and warned about in the editor. HUD pieces: always, when needed, off. Less motion. Names for screen readers; nothing said by colour alone.
All of it is the engine's, so every game has it with nothing wired.

**12. What must stay cheap.**
- A change in a value wakes only the parts that use it. Nothing is asked about by looking. Changes in one frame are written together, once.
- Three speeds: on change (nearly all), smooth by the browser (bars, counters), every frame (needles and followed things only, moved by transform).
  The ten-a-second look goes once change-driven values stand.
- Nothing showing costs nothing. Timers stop with their panel. No blur of the game behind a HUD by default.
- Elements are made when first shown and reused; no layout is read in play except for focus, on a press.
- Limits by preset for followed pieces and floating numbers: start at 12 / 20 / 32 / 48 and **measure**; these are guesses, not findings.
- The editor shows each panel's parts, parts alive each frame, and time taken.

### Order
1. Values, formulas, states, styles, pins and fill, list, *When / Do*, own values. **Proof: the mall till rebuilt with no code but the sale itself**, any number
   of goods, greyed out when too dear.
2. Pieces with settings and slots, tabs, scroll, grid, focus any way, the three kinds of hold. Proof: inventory, quest log, timed talk.
3. Ready-made motion and counting, ring, map, meter. Proof: race HUD, wheel, results.
4. Followed pieces and floating numbers; live model; text box; dragging; timeline.

Start in a playground with the twelve screens as its gallery: each is a test that stays.

## 6. Not verified

- Game UI Database, Game8, Vulkk, the Forza and Halo support pages and Prima's map guides refused to open. No picture of any of the twelve screens was
  looked at: layouts come from words alone.
- Gran Turismo's manual page opened empty; its line is from a search summary.
- No maker's own account was found of how GTA's, Forza's, Halo's or Horizon's interfaces are built. The Destiny and Cyberpunk talks were not watched.
- Whether Mario Kart, Splatoon or Rocket League count points up, and how. Whether Diablo IV's items are dragged.
- Unity's default for when a binding updates: two of its pages seem to differ (s). Unreal's "expose on spawn" settings for widgets: no page found.
- Nothing here was measured on our engine.
