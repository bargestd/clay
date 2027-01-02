# What shipped games did

27 Dec 2026. How released games describe what a thing is made of, how it breaks and how it sounds.

**How to read it.** Every link was opened. **[P]** is a primary source: the developer's talk, slides, source code, documentation or
interview, including press reports of a talk. **[S]** is secondary: a journalist, essayist or modder. **Unverified** means no source was found,
or the page would not open. Lines marked **For us** are my reading, not a finding. No frame cost here was measured by us.

## The short version

1. The common shape is **a small table of materials, plus a short card per object**. The material gives density, friction,
   hardness and sounds. The object gives shape, health and what it breaks into.
2. Pairs are rarely written out. Each material carries a "hardness" and a "threshold", and the two sides are compared when they
   touch.
3. Every game whose limits could be read caps the result: live bodies, pieces, scrape sounds, impact sounds.
4. Realism was dropped wherever it hurt play.

## 1. Zelda: Breath of the Wild and Tears of the Kingdom

**Breath of the Wild** sorts the world in two. *Elements* (fire, water, ice, electricity, wind) have no fixed state. *Materials* are
solid things such as trees, rocks and the player. Three rules follow: elements change materials, elements change each other,
materials do not change each other ([Thumbsticks on the GDC 2017 talk, S](https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies)).
The third rule is what keeps the table small: no material-by-material chemistry is needed.

**Tears of the Kingdom, physics**

- **Data.** A designer gives an object a material (wood, iron, stone). That sets density. Volume comes from the shape, and mass
  and inertia follow ([Famitsu on the GDC 2024 talk, in Japanese, P](https://www.famitsu.com/news/202403/21337727.html)).
- **Correction by hand.** The computed weights were often too heavy, and boards were made thicker than real ones so they read
  and handle well. Designers and artists then adjusted the values
  ([Game Developer interview, P](https://gamedeveloper.com/programming/how-nintendo-did-the-impossible-with-tears-of-the-kingdom-s-physics-system)).
- **Regret.** Gates and gears first moved by animation, which gave them in effect infinite mass. They crushed and flung things.
  Making them physics-driven fixed it ([Famitsu, P](https://www.famitsu.com/news/202403/21337727.html)).
- **Water.** One rule for every object: resistance from the direction of travel and the area facing it
  ([Famitsu, P](https://www.famitsu.com/news/202403/21337727.html)).

**Tears of the Kingdom, sound**

- Sound is chosen from how a rigid body moves, with its size, shape and material. Rolling and dragging differ. Creaks come from
  the joints between parts ([Famitsu, sound half, P](https://www.famitsu.com/news/202403/22337814.html)).
- There is no "wagon" sound. Wheels, frame and chain play together
  ([Game Developer, P](https://www.gamedeveloper.com/audio/tears-of-the-kingdom-s-sound-designers-unintentionally-made-a-physics-engine-for-sound-)).
- Each sound gets one loudness, which decides how far it carries under shared distance rules
  ([A Sound Effect, S](https://www.asoundeffect.com/zelda-game-sound-design/)).
- How many sounds may play at once: unverified.

**For us:** material and shape give mass, with an override field. Sound attaches to parts and joints, so things built in the
editor sound right with nothing authored.

## 2. Half-Life 2 and Half-Life: Alyx

Valve publishes the Half-Life 2 game code (the 2013 SDK, so later than the 2004 release), which makes this the most exact example found.

**Per material.** The physics values are friction, elasticity, density, thickness (for sheet materials) and dampening. The audio
values are reflectivity, hardness, roughness and three thresholds. The sound slots are two footsteps, soft and hard impact,
smooth and rough scrape, bullet, roll, break and strain
([Valve header, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/public/vphysics_interface.h)).
The Garry's Mod reference marks roll and strain as unused
([reference, S](https://wiki.facepunch.com/gmod/Structures/SurfacePropertyData)).

**Per object.** A prop names a "base" in a shared file and changes only what differs: health, damage multipliers for bullets,
clubs and explosions, blast size, break model
([Valve prop code, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/props_shared.cpp)).

**Per pair.** Nothing is stored. A soft sound plays if the other surface is softer than my threshold, or the hit is slower than
my speed threshold. Otherwise it is the hard one
([Valve sound code, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/vphysics_sound.h)).

**Damage.** Impacts are read from step tables per kind of victim: player, player in a vehicle, NPC, glass. The energy is divided by
the victim's own mass, so thresholds are written as squared speeds. The player ignores anything under 2 kg, and takes at most 5
points from anything under 5 kg. For glass, things over 50 kg count four times
([Valve damage tables, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics_impact_damage.cpp)).

**Caps**

| What | Limit | Source |
|---|---|---|
| Impact sounds | queued, played about every 0.05 s | [physics.cpp, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics.cpp) |
| Impacts in one batch | one per material; once five are queued, everything merges | [vphysics_sound.h, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/vphysics_sound.h) |
| Too quiet to play | under 70 inches a second, or a repeat within 0.05 s | [physics.cpp, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics.cpp) |
| Impact volume | speed squared, full at 320 inches a second | [physics.cpp, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics.cpp) |
| Scrapes at once | 4 in the whole world | [physics_collisionevent.h, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics_collisionevent.h) |
| Collisions per object per step | 10 | [physics.cpp, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/server/physics.cpp) |
| Broken pieces | optional per-map limit, oldest removed first | [props_shared.cpp, P](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/props_shared.cpp) |

A comment in the sound code says one slot per object was too noisy, which is why it became one per material.

**Alyx** kept the idea and spent on recordings: many prop-specific sounds, layered by speed, giving thousands of variations
([Valve's sound team, P](https://www.asoundeffect.com/half-life-alyx-vr-sound/)). Its scrape, roll and voice limits: unverified.

**For us:** this is the closest model to copy. It is a few numbers per material and one comparison per hit.

## 3. GTA and Red Dead Redemption 2

This is the thinnest section. Rockstar has published little.

- **Dents.** Modders document three numbers: dent radius, dent depth (both per model) and how strongly speed drives the damage
  ([handling guide, S](https://eddlm.github.io/Handling-Tools/guide)). How the mesh is moved: unverified.
- **Sound.** The GTA V audio slides list collision as its own category of sound memory. They describe sounds built from smaller
  sounds, voices that are tracked but not played, and synthesis used partly to save memory
  ([GDC 2014 slides, third-party copy, P](https://gta.com.ua/img/news/sound-of-gta5-gdc2014.pdf)). The slides do not say how an
  impact picks its sound.
- **People and animals.** Rockstar says Euphoria handles physical reactions of both in RDR2, alongside a rebuilt animation system.
  A rider can be thrown, dragged by a stirrup or pinned
  ([Rockstar's technology director, quoted by Wccftech, S](https://wccftech.com/rockstar-euphoria-evolved-rdr2/)).
- Per-material friction and bullet data, breakable-prop data, and caps on simulated people: unverified.

**For us:** people and animals need a body card (mass, joints, how they react), not a breakage card.

## 4. Destruction at scale

**Frostbite (Battlefield).** Three layers: remove a piece of geometry, add detail meshes round the hole, then paint a damage mask
over the join. The old masks needed hand-made UVs for every part. The new ones come from spheres an artist places, stored as a small
distance field, typically 8 x 8 x 8 texels
([DICE, SIGGRAPH 2010, P](https://www.advances.realtimerendering.com/s2010/Kihl-Destruction%20in%20Frostbite(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf)).
In Bad Company 2 a building falls after a set number of pieces are gone, with a baked animation
([Game Maker's Toolkit, S](https://gmtk.substack.com/p/how-games-do-destruction)). DICE now says those maps could end up almost
unplayable, and that destruction must be readable, predictable and leave something usable
([DICE interview, P](https://press-start.com.au/features/2025/08/06/we-spoke-to-dice-about-battlefield-6-destruction-and-community-driven-evolution/)).

**Red Faction Guerrilla.** Parts carry a weight and a strength, and are grouped in layers. A layer fails when the weight above
exceeds its strength. The calculation is slow, so collapses can lag
([Game Maker's Toolkit, S](https://gmtk.substack.com/p/how-games-do-destruction)). In the sequel, hidden shards sit inside buildings and
switch on only when needed. Shard size depends on the material, and shard density had to be capped
([Volition interview, P](https://gamedeveloper.com/design/the-destructible-world-building-i-red-faction-armageddon-i-)).
Guerrilla's sounds are named by **material + shape + size + event**. Designers set the energy steps between small, medium and large,
and the number playing at once is limited
([Designing Sound, with the team, P](https://designingsound.org/2010/04/01/audio-implementation-greats-6-physics-audio-part-1/)).

**Rainbow Six Siege.** Procedural breaking is driven by the material
([Ubisoft's physics programmer, P](https://news.ubisoft.com/en-us/article/4GHX2yepSaKkflLjLAlpwO/the-art-of-destruction-in-rainbow-six-siege-an-interview-with-julien-lheureux)).
Damage and destruction are separate, each with its own range and shape, and objects carry a flag for whether they block a blast
([Ubisoft dev blog, P](https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/1QkezaGoRkDWqcQ6duGvtk/dev-blog-explosions-shrapnel-in-y5s1)).
For sound, breakable walls hold closed path nodes that open when broken, and each material muffles by its own amount
([Ubisoft audio article, P](https://gamedeveloper.com/design/game-design-deep-dive-dynamic-audio-in-destructible-levels-in-i-rainbow-six-siege-i-)).
Wall layers and network cost: unverified.

**Control.** All from [CGWorld's report of Remedy's GDC 2020 talk, in Japanese, P](https://cgworld.jp/feature/202008-gdccontrol.html):

- Objects are made of fragments from the start, joined by connections, with metadata on the smallest unit. Concrete, wood and glass
  each break their own way, and mixed objects break differently per part.
- At most **200 active rigid bodies on screen**. Things that leave the screen are removed. In big explosions collisions
  are delayed. Debris bounces less than in life.
- Three sizes of debris: large is rigid bodies; small is particles, body hierarchies and decals; dust and sparks are sprites.
- What cannot break gets a decal. A few hero props (a fire extinguisher, monitors) are made by hand.
- Regrets: wrong scale, material and tags in the data were common, names should come from tools, and automated performance tests
  never got built.

**The Finals.** All destruction runs on the server; clients run no physics
([Embark, transcript on the game's wiki, P](https://thefinals.wiki/wiki/Meet_The_Makers%CB%90_Movement)). The studio's GDC talk covers
fracture, replication and structural analysis ([GDC Vault summary, P](https://gdcvault.com/play/1034280/Eng)), but its content is behind
a login, so numbers are unverified.

**Teardown**

- Three hardness classes. One "make a hole" call takes three radii: soft (glass, foliage, dirt, wood, plaster, plastic), medium (concrete,
  brick, weak metal), hard (hard metal, hard masonry). A harder class can never get a bigger hole than a softer one. Bodies that stop
  moving leave the simulation ([official modding reference, P](https://teardowngame.com/modding/api.html)).
- No stress. A house can stand on one voxel, chosen so players can predict it
  ([interview with its creator, P](https://softwareengineeringdaily.com/wp-content/uploads/2024/12/SED1772-Teardown.txt)).
- Sounds belong to **7 materials**, not to objects: 3 sizes each for hit and break with several variations, and 3 sizes for slides
  ([its sound designer, P](https://www.tonalitet.com/project/teardown/)).

**Two smaller games with useful numbers**

- X-Morph Defense: uniform 5 m chunks joined by joints. Pulling past a limit parts them, squeezing past a limit destroys them.
  Target 60 fps on consoles ([developer blog, P](https://gamedeveloper.com/design/creating-fully-destructible-cities-while-maintaining-60fps)).
- Deliver At All Costs: buildings go from whole, to about 100 parts, to mesh particles, with dust hiding each change. Material tags in
  the model file set up effects and sound for glass. About 95% of objects break
  ([Unity's interview with the studio, P](https://unity.com/blog/breaking-down-the-completely-destructible-world-of-deliver-at-all-costs)).

**Just Cause 4** had a talk on optimising physics and destruction
([CEDEC 2019 page, P](https://cedec.cesa.or.jp/2019/session/detail/s5cecf4cec3b5a.html)); the page gives no numbers.
**Crackdown 3:** unverified, the pages opened held no detail.

**For us:** pieces made ahead, joined by connections, is the pattern to follow. Full stress solving is not worth it.

## 5. Vehicles and soft bodies

**BeamNG.** A car is points joined by springs. Each beam has stiffness, damping, a force at which it bends for good, a force at
which it snaps, a limit on bending, and groups that break together. Sound sits on the same beam: an event plus factors for volume,
attack, decay and pitch, driven by stress ([official documentation, P](https://documentation.beamng.com/modding/vehicle/sections/beams/)).
Its scrape system, still in progress, drives volume from speed and energy, pitch from speed, tone from load, and extra layers
from the surface. 252 recordings were made and a fraction used
([BeamNG audio post, P](https://www.beamng.com/posts/1029293)). The often-quoted 2,000 steps a second comes from players; the developer
says only that the rate is fixed in the core
([forum, P for the developer's reply](https://www.beamng.com/threads/is-there-a-way-to-turn-up-physics.51381/)).

**Wreckfest.** A soft body for the shell, with doors and bonnet as panels that tear off. Physics used nearly all the processing
available. Fully destructible tracks were no fun to race on
([Bugbear interview, P](https://gamingbolt.com/next-car-game-interview-destruction-engine-next-gen-development-and-modding)).

**Burnout Paradise:** method unverified.

**For us:** bend limit and break limit are the two numbers worth taking. Set close together, a thing is brittle (glass, cast iron);
set far apart, it is tough (sheet steel, plastic).

## 6. Noita: solid, liquid, gas and powder

- Liquids fall, then spread, and sort by density. Gases do the reverse. Solids stay until an explosion turns suitable ones to sand.
  Oil burns, water does not, and fire on water makes steam.
- The world is in 64 x 64 chunks, each tracking the small area that changed, so still areas cost almost nothing
  (both from the [80.lv interview, P](https://80.lv/articles/noita-a-game-based-on-falling-sand-simulation/)).
- Durability decides whether a hit can break a material at all; hardness is how much energy it then absorbs
  ([community wiki, S](https://noita.wiki.gg/wiki/Material)).
- Regret: more realism did not make better play. Physical limbs made enemies clumsy, and collapsing buildings mostly left rubble
  ([Nolla interview, P](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-nolla-games-i-noita-i-)).

**For us:** keep the state word and the "can it break at all" gate. Do not simulate cells across a city.

## 7. Sound: how many, and which

- **The Force Unleashed** had 350 physics materials and folded them into **20 sound materials**, with events for collision, fracture and
  bend, and small, medium and large sizes. Each sound had a limit per frame, and the group had another
  ([composers' guild article, P](https://www.audiogang.org/?p=2560)).
- **Battlefield 6** scales and collapses many destruction sounds that fire close together, and sorts constantly for what plays and
  stays in memory ([DICE audio team, P](https://www.asoundeffect.com/battlefield-6-game-audio/)).
- **Crackdown 2** made variations of one recorded impact on the fly, using less memory than several clips
  ([Microsoft Research, P](https://www.microsoft.com/en-us/research/?p=186041)).
- **The Last of Us Part II** (layered glass, faked debris), **Dead Space** and **Uncharted**: unverified. The one article found, on The
  Last of Us, would not open.

## 8. Who decides what

| Decided per | What sits there | Seen in |
|---|---|---|
| Material | density, friction, bounce, hardness, roughness, how it breaks, sound set | Half-Life 2, Zelda, Teardown, Control |
| Object | shape, parts and joints, health, base type, what it breaks into, hand adjustment | Half-Life 2, Zelda, Control, BeamNG |
| Pair | mostly computed from the two; authored only for scrapes | Half-Life 2, BeamNG |
| Victim | damage steps by energy or speed | Half-Life 2 |
| World | caps, distances, merging | Control, Half-Life 2, Force Unleashed |

**Health, energy or impulse?** Half-Life 2 turns energy into damage, then takes it off health. Red Faction uses energy steps for sound size.
[Smash Hit](https://gamedeveloper.com/programming/cracking-destruction) [P], by Teardown's creator, breaks glass when the contact
impulse passes a limit, and allows at most three solves a step. X-Morph uses joint tension.

**When does an instanced prop become a live body?** No shipped game's account was found: unverified. The nearest is Red Faction's
hidden shards.

## 9. Patterns

The last two columns are judgement, not measurement.

| Pattern | Who used it | Suits a browser city at 120 fps? | Why |
|---|---|---|---|
| Small material table | Half-Life 2, Teardown, Zelda | Yes | A lookup per hit; fits in a few kilobytes |
| Object card that inherits from a base | Half-Life 2 | Yes | Placements need only an id |
| Mass from material and shape, with an override | Zelda | Yes | Worked out once, in the pipeline |
| Elements act on materials | Breath of the Wild | Yes, small | Few rules; run only where something is wet or burning |
| Pre-broken pieces, swapped in on a hit | Control, Red Faction Armageddon | Yes, capped | Costs nothing until hit; pieces can be pooled |
| Joints with break limits | Control, X-Morph | Near the player only | Joints cost solver time |
| Stress solving for whole buildings | Red Faction Guerrilla, The Finals | No | Slow, and most of the city never needs it |
| Falls after N parts are lost | Bad Company 2 | Yes, for small structures | A counter and one animation |
| Damage mask over intact geometry | Frostbite, Control (decals) | Yes | Shows damage with no bodies; watch texture samplers |
| Cutting meshes at run time | Siege, Smash Hit | Glass and thin panels only | New geometry must be built and sent to the GPU |
| Voxel world | Teardown | No | The whole renderer is built round it |
| Cells for liquid and powder | Noita | No, except tiny spots | Grows with area in 3D |
| Node-and-beam cars | BeamNG, Wreckfest | No | Takes nearly the whole processor |
| Dents by radius and depth | GTA V (modders' account) | Yes | A few pushes on the mesh, only on a hit |
| Physical people | RDR2 | Yes, a few at once | Costly per body, so the nearest few |
| Destruction on a server | The Finals | No | We have no server, and it adds delay |
| Impact sounds merged by material | Half-Life 2 | Yes | Fewer voices, and clearer |

## 10. Lessons for us

1. **Keep physics materials and sound materials apart.** Many of the first can point to about 20 of the second, as The Force
   Unleashed did.
2. **Four levels, each overriding the one before:** material, kind of object, model, one placed thing. Most placements store nothing.
3. **Work mass out, then let people correct it.** Show the computed kilograms beside the override in the editor.
4. **Never store a full pair table.** Compare hardness and roughness. Allow a short list of exceptions.
5. **Give every material a bend limit and a break limit.** That pair covers brittle, tough and soft with one idea.
6. **Add a gate before health.** Below a certain hit nothing happens, so a footstep never wears down a wall.
7. **Use different damage steps for people, vehicles, glass and props.** The same crate should not treat them alike.
8. **Set the caps first, by preset.** Control's 200 bodies was a console game indoors; a browser city should start well below that
   and be measured. Pool pieces, drop the oldest, remove what leaves the view.
9. **Merge sounds before playing them.** Group by material every 50 ms, keep the loudest one's position, and allow very few scrapes.
10. **Put sound on parts and joints.** Built things then sound right by themselves.
11. **Break in three sizes:** bodies, then particles, then dust and a decal. Let the dust hide the swap.
12. **Check the data by machine.** Wrong scale, material and tags were Control's common faults. The editor should flag a missing
    material, a mass out of range, or a breakable with no pieces.

## 11. Not settled

- Siege's wall layers, The Finals' numbers and Just Cause 4's methods are in talks that could not be read.
- Rockstar's own account of dents, breakable props and impact sounds was not found.
- No source gave a frame cost for a material lookup, a break or an impact sound. We must measure ours.
