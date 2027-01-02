# What the engine still needs, and the order to build it

2 January 2027, written again from the start. The list before this one was measured against Accra. This one is measured against what a general
engine gives its users, with Unreal as the measure, and says what **an empty project** gets, in the editor and in an exported game.
Research and reasons: [`docs/research/engine-forest/README.md`](research/engine-forest/README.md).
The list of 26 Dec, with its links, is in [`docs/research/engine-gaps/README.md`](research/engine-gaps/README.md).

**there**: an empty project has it. **part**: some of it. **city**: built, and works only in Accra. **missing**: nowhere.
"Your own": whether users can make their own kinds of it, or put their own in place of ours. Sizes are guesses: M a week or two, L several weeks.

| Area | Empty project | Your own | What is missing |
|---|---|---|---|
| Systems that can be swapped | missing | no | Five packs, fixed by name in five files |
| Plugins and SDK | part | tools, panels, importers | Nothing of a plugin runs in a game; our own have hooks others do not |
| Things and their data | part | prefabs | Fields, tags and kinds of thing of your own; scripts cannot make or remove things |
| Scripts | there | yes | No way to keys, physics, sound, saves or the picture |
| Graphs | city | no | Files are the city's; a fixed list of nodes and actions |
| Tables | city | no | Kept in the engine's own source, not in the project |
| Panels | city | no | The same, and an exported game does not take them along. In the city they have lists, looks, rules and pieces since 2 Jan 2027 |
| Player and keys | city | no | An exported game has only a flying camera; actions are a fixed list |
| Physics | city | no | None in a project |
| Cameras | part | shakes, areas | No camera that follows somebody |
| Sky, clouds, weather | part | settings; all three of your own | Each can be swapped (2 Jan 2027). Clay's clouds are not on Low and Medium. Not in the city's editor |
| Drawing stages and effects on the picture | missing | no | No named place to add a pass |
| Materials | part | colours and finishes | No shader or material maker |
| Effects (smoke, sparks) | city | no | Each is fixed inside one shader |
| Sound | city | no | None in a project; sound files cannot be imported |
| Animation | part | people made in Adam | An imported model that moves stands still; no clips, no rules for which plays |
| Scenes that play by themselves (cutscenes) | missing | no | No timeline |
| Ground and levels | part | floor blocks | Flat; one level; no hills of your own |
| Scattering and generators | part | plants | A generator of your own that runs again when its settings change |
| People and animals that decide | part | paths, traffic | No finding the way anywhere, no behaviour maker |
| Saved games and settings | city | no | A project has the player's settings alone |
| Quality | part | no | Presets and fields are ours, and costs were measured on an Accra street |
| Playing together | missing | no | |
| Importing | part | importers | Models alone; packed ones probably fail (not tried) |
| Languages and access | part | no | No text tables, no subtitles |
| Export | there | icon, picture | Web, Mac, Windows; not phones, Linux or consoles |
| Working together | there | roles | No named versions of the world |
| Finding faults | part | no | The console, graph watching and physics shapes are the city's |

## The order

Each step ends with something a second, outside one has been through, in an empty project and in its export. Accra goes on working throughout.

1. **Doors** (L). One list of systems that ours join too: settings as fields, costs per quality, load, step, draw, end, and the files an export takes along.
   Plugins get a half that runs in the game. **Clouds go first.** *Done when:* clouds made with the SDK alone stand in the same menu as ours, save, shade
   the ground, show in reflections, and go out with a game.
   **Clouds done, 2 Jan 2027** ([how, and what it costs](research/engine-forest/clouds.md)), **sky and weather too** ([how](research/engine-forest/sky-weather.md)). Left: water, plants, cars and people through the same door, and plugins' half.
2. **A project owns its things** (L). Fields, tags and kinds of thing of your own, shown in the editor by themselves and read by scripts and graphs. Graphs,
   tables and panels kept in the project. Scripts make and remove things, prefabs too. *Done when:* a puzzle game is made with none of the city.
3. **A game to play in any project** (L). Keys of your own, physics, a player you choose (walking, driving, flying or your own), cameras that follow,
   sound, and saved games. *Done when:* a small racing game is made and exported.
4. **Made without code** (L). Materials, effects, animation and its rules, and graph nodes that plugins add. *Done when:* each has a new one made by
   somebody who writes no code.
5. **Worlds** (L). Hills, several levels, generators of your own, finding the way, behaviour, and scenes on a timeline.
6. **Out to everybody** (L each). Languages, playing together, phones, a place to share plugins.

Small things that fit in between: the city back after the graphics card resets; a check for broken links between things; named versions of the world;
missions, as an optional kit made with steps 2 and 3.

Each new system starts by asking Kobina whether to research first (`CLAUDE.md`).
