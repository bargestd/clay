# Railways research 05: how games let the player drive a train, and how they draw its track near and far

10 Dec 2026. Web research, plus a reading of the game's own code and of the sibling files `01-track.md` and
`04-the-train.md`. No game code or data was changed. Nothing was run: no game, server, browser or benchmark.

The question, from Kobina on 10 Dec 2026: the track is "great for mid maybe. but not high and ultra. AAA is the goal",
and the train must be "fitted with interior and dashboard ... we need a way for the player to drive it and so we need
to add physics and all the bells and whistles necessary". This file is items 5 and 6 of section 2 in
`00-what-is-needed.md`: Part 1, how train games model and control a train, and what this game should build; Part 2,
how games draw rails, sleepers and ballast near and far, and what this game should draw on each preset. The train's
own numbers (mass, power, brakes, cab) are in `04-the-train.md` section 7; the track's (rail, sleepers, ballast) in
`01-track.md`. This file uses them and does not repeat their research.

## How to read the marks

- **[Source]**: the studio, the engine's or simulator's own documentation or code, the maker, a standard or an
  encyclopaedia article with its references said it.
- **[Press]**: a journalist or a review reported it.
- **[Forum]**: players, modders or developers on forums, fan wikis and guides. Real, but not official.
- **[Seen]**: I looked at it myself. **Not used in this file**: no picture or video was opened or downloaded.
- **[Rumour]**: said somewhere without backing.
- **[Mine]**: my own inference or arithmetic. Every number for this game below is [Mine] until measured or tuned.
- **[Ours]**: this repository's code or research files.

"Per the search summary" means the page would not load and I had only a search engine's summary of it.

What could not be found is listed plainly in section 5. The biggest gaps: nothing technical about how GTA V, RDR2,
SimRail or Train Sim World draw their track; no published triangle or draw-call counts per km from any modern game; no
published physics of Train Sim World, SimRail, Zusi or Trainz beyond what is below.

---

## 0. The short version

1. **Every game that lets you drive a train splits "how it moves along the rail" from "what it hits".** Train Sim
   World runs its own train dynamics ("SimuGraph") for power and braking, and leaves gravity and collision to Bullet
   [Source]. GTA V's trains follow node tracks at a cruise speed with a braking distance, and the game treats them as
   objects nothing can push [Forum, Press]. *For us:* the train's motion is a one-dimensional model in Rust in the game
   worker at 120 Hz (its place along the rail graph and its speed); Rapier only holds each car as a **kinematic body**
   moved to its pose every step, exactly as `traffic.rs` already does for the street's cars [Ours].
2. **The model a game needs is one equation and about 30 numbers a train.** Net force = pull - brakes - rolling and air
   resistance (Davis: A + Bv + Cv²) - grade - curve, divided by the mass with 6 to 10% added for the turning wheels and
   gears. For a loaded Pesa Link (about 100 t, 2 x 390 kW): about 75 to 90 kN at the start, 600 to 660 kW at the
   wheel above about 25 km/h, 5 to 7 kN of resistance at 100 km/h, and 10 kN more for every 1% of climb [Mine, from the
   sources in section 1.2]. Brakes: a few steps of electro-pneumatic brake to about 1 m/s², a hydrodynamic
   retarder in the gearbox, and an emergency brake with the magnetic track brake to 1.2 to 1.4 m/s², each taking a
   second or two to build [Ours: `04-the-train.md`; Mine].
3. **"Simulator underneath, with an assisted mode" is what Train Sim World ships.** It has three assist levels,
   Beginner, Standard and Expert, which change automatic coupling, automatic points, notifications and the AI
   conductor; Train Sim World 7 adds "beginner controls" that also use **simplified physics** [Source, per the search
   summary]. *For us:* keep **one physics** for everyone and let the assist change who moves the levers (an automatic
   driver that follows the limits and stops at the marker), not how the train answers. Then the train feels the same
   whoever drives it.
4. **What players enjoy**: the satisfaction of a smooth stop at the marker and of running to time [Press, Forum];
   consequences you feel in the train rather than a popup when you get it wrong (Derail Valley's own words) [Source];
   cabs that work control by control [Press]. **What they dislike**: the steep learning curve [Forum], lifeless
   stations [Press], minutes spent starting a train [Press]. The open-world games keep driving simple: RDR2 has
   accelerate, brake or reverse, whistle and bell [Forum]; Cyberpunk's metro is a ride [Press]; Mafia's remake dropped
   riding altogether [Press].
5. **A real train cannot stop for a car on the line.** From 100 km/h at 1.2 m/s² it needs about 320 m plus the
   second or two the brakes take to build, about 370 m in all [Mine]. GTA V's train simply ploughs through [Press];
   GTA VI's (November 2026) brakes when its driver sees an obstacle in time and can be derailed by a heavy hit, and some
   players call that a "nerf" [Press]. *For us:* crossings close ahead of trains (00 section 5.4); a train driven by
   the game brakes when it sees something on the line and usually still hits it; the player's train does the same
   physics.
6. **Near the camera every simulator draws the track the same way**: rails swept along the line with a cross-section,
   sleepers as one repeated model, ballast as a strip. Published distances: Open Rails' default track draws the rail
   sides to 700 m, the rail tops to 1,200 m, and the ballast (with sleepers painted on its texture) to the horizon
   [Source: its code]. A Trainz sample track has four sleeper levels (0 to 10, 10 to 45, 45 to 200 m, then sleepers
   only painted on the ballast) and rails to 400 m [Source]. *For us:* rails extruded per chunk in the worker with a
   real head, web and foot; sleepers **instanced**, one model a kind and level; fastenings only on the near model.
7. **Far away, paint the sleepers and rails in the ballast's shader, filtered, not in a texture.** Sleepers shimmering
   in moiré is a long-running complaint in Train Simulator Classic, Train Sim World and Trainz [Forum]. The arithmetic
   says why: at a driver's eye 3 m above the rail and the game's 60° view, sleepers 0.6 m apart are less than 2 pixels
   apart beyond **about 30 to 45 m** (1080p to 4K), and a 7 cm rail head is under a pixel wide beyond **about 90 to
   170 m** [Mine]. Past those distances real geometry can only flicker. A shader that integrates the sleeper stripes
   and rail lines over each pixel (the "filterable procedurals" method) turns them into the right average tone instead
   of moiré, costs no triangles, and repeats nothing, which also keeps the no-tiling rule [Source for the method, Mine
   for its use here].
8. **So the switch from modelled to painted sleepers should go by pixels, not metres.** From the cab the detailed
   sleepers end at about 40 to 60 m; from the air, looking down, they hold much further. The shader knows the spacing
   on screen (its derivatives) and fades by that, with the game's one fade (`fade.ts`) [Mine].
9. **The polished running band is a material, not geometry**: on straight track and the low rail of a curve the
   wheels polish a band 20 to 70 mm wide on the head; on the high rail of a curve the contact moves to a gauge corner
   15 to 25 mm wide [Source, per the search summary]. Open Rails' default track gives the rail tops their own shine and
   the sides none [Source]. *For us:* a band by line (`01-track.md`: strong on the new line, weak on the Tema branch,
   almost none on the Nsawam line), moved to the gauge corner on curves, its roughness widened with distance so it
   glints to the horizon without sparkling.
10. **Costs, estimated [Mine, to be measured]**: detailed sleepers within 60 m about 40k triangles on view, simple
    ones to 150 to 250 m about 8k, rails about 16k triangles a km near, the far track nothing but a few dozen shader
    operations a ballast pixel; about 6 to 12 draws for all the track in view. Today's track is about 16k triangles a
    km merged into the chunk [Ours: `00-what-is-needed.md` section 1]. Points are prefabs placed whole, as Derail
    Valley and Trainz do [Source].

---

# Part 1. Driving a train

## 1. How the games do it

### 1.1 Who simulates what

| Game | How the train moves | What it hits | Driver's side | Marks |
|---|---|---|---|---|
| Train Sim World 2 to 7 (Unreal) | SimuGraph, "built up in multiple physics domains" (mechanical power, pneumatics, electrical; water and steam added later); adhesion from TSW 2 | Bullet does gravity and collision; SimuGraph does "how one thing pushes or pulls another" | 3D cab, every control works; Beginner / Standard / Expert assists; TSW 7 beginner controls with simplified physics | [Source](https://live.trainsimworld.com/news/steam-technical-considerations), [Source](https://live.trainsimworld.com/news/tsw2-get-a-grip), [Source, per the search summary](https://support.dovetailgames.com/hc/en-us/articles/35574942592658-How-to-set-up-Train-Sim-World) |
| Derail Valley (Unity, PC and VR) | full loco simulations: a diesel-hydraulic (DH4) with three torque converters as its "gears", a diesel-mechanical (DM3) with a gearbox, steam, electric | derailments, collisions, damage paid for in fees | hands on every control, no popups; sandbox mode | [Source](https://derailvalley.wiki.gg/wiki/DH4), [Source](https://store.steampowered.com/app/588030/Derail_Valley/), [Press](https://mixed-news.com/en/derail-valley-update-makes-vr-trains-even-more-authentic/) |
| Microsoft Train Simulator / Open Rails | documented in full: Davis resistance, curves, tunnels, wind, adhesion (simple and Polach), air, vacuum and EP brakes, slack, diesel and steam | collisions with other trains; couplers can break | 2D and 3D cabs, HUD, Track Monitor | [Source](https://open-rails.readthedocs.io/en/latest/physics.html), [Source](https://open-rails.readthedocs.io/en/latest/driving.html) |
| SimRail (Unity) | not documented online | | Polish safety systems (SHP, CA) | [Forum](https://wiki.simrail.cz/Translations:Train_interlockings/8/en) |
| Zusi 3 | not documented online | | its professional version is sold for train-driver training | [Source](https://www.zusi.de/) |
| GTA V | node tracks (`trains*.dat`: x, y, z and a node type: normal, stop, tunnel), per-track cruise speed and braking distance, carriages at a distance behind the engine | "unstoppable": pushes through anything, treated as a static object | not drivable in the base game | [Forum](https://docs.altv.mp/gta/articles/references/trains.html), [Forum](https://docs.altv.mp/js/articles/vehicle/train-api.html), [Press](https://www.gtaboom.com/no-gta-5s-train-cant-stopped) |
| GTA VI (Nov 2026) | not known | the driver brakes for people and vehicles on the line if he sees them in time; a heavy hit can derail it (not reliably reproduced) | not known | [Press](https://dexerto.com/gta/gta-6-players-are-devasted-by-train-nerf-after-spending-years-trying-to-stop-it-in-gta-5-3430898), [Press](https://www.gadgetreview.com/?p=432864) |
| Red Dead Redemption 2 | on a timetable; drivable after taking the cab | | accelerate, brake and reverse, whistle, bell; crime if seen | [Forum](https://www.rdr2.org/guides/how-to-steal-trains/) |
| Cyberpunk 2077 (2.1) | NCART metro as a ride | | pick a line; look out of the window, stand by the door, exit at the next stop | [Press](https://www.shacknews.com/article/138007/how-to-use-the-ncart-metro-system-cyberpunk-2077) |
| Mafia: Definitive Edition | trams and elevated trains as scenery only (the 2002 original let you ride) | | none | [Press, per the search summary](https://www.gamerevolution.com/guides/660652-mafia-definitive-edition-ride-trains-streetcars) |

The pattern: the simulators run a **train model** (forces along the track); the open-world games run a **kinematic
mover** (place and speed along nodes) and give it little or no response to what it hits. Train Sim World is the
clearest case of both together: its own train dynamics beside a general physics engine for everything else.

### 1.2 The forces

All the simulators reduce to Newton's law along the track. With *v* the speed (m/s), *m* the mass (kg) and *k* the
allowance for turning parts:

    k · m · a = F_pull - F_brake - R(v) - F_grade - F_curve

**Rolling and air resistance (Davis).** `R(v) = A + B·v + C·v²`: A is the part that does not change with speed
(bearings, rolling), B the part that grows with speed (flange rubbing, the engine's own losses), C the air
[Source](https://en.wikipedia.org/wiki/Rail_vehicle_resistance). Open Rails takes A, B and C from the vehicle file, or
works them out from the mass and axles by the 1926 Davis formula (plain bearings) or the 1992 Canadian National one
(roller bearings), and says the formulas hold only above about 5 mph (8 km/h); below that it uses a separate standstill
friction that merges into Davis at a set speed [Source](https://open-rails.readthedocs.io/en/latest/physics.html). For
British-gauge passenger stock, Rochard and Schmid (2000) found Armstrong and Swift's formulas a fair estimate
[Source, per the search summary](https://scholarhub.vn/publication/:slug/2a0b5f89-c067-489d-aca3-59dc2214e0a6); in SI
units (N, m/s, tonnes) [Source](https://en.wikipedia.org/wiki/Rail_vehicle_resistance):

    A = 6.4·M_trailers + 8.0·M_powered
    B = 0.18·(M_trailers + M_powered) + 1·N_trailers + 0.005·N_powered·P_kW
    C = 0.6125·Cd_ends·A_front + 0.00197·perimeter·length + 0.0021·perimeter·gap·(N_cars - 1)
        + 0.2061·Cd_bogie·N_bogies + 0.2566·N_pantographs

For a loaded Link (both cars powered, 100 t, 780 kW, front about 9.5 m², perimeter about 11 m, 43.7 m long, one
articulated gap of about 0.5 m, three bogies, an assumed end drag coefficient of 0.6) this gives A ≈ 0.80 kN, B ≈ 0.026
kN per m/s, C ≈ 0.0045 kN per (m/s)², so about **2 kN at 50 km/h, 4.9 kN at 100 km/h and 6.5 kN at 120 km/h** [Mine].
`04-the-train.md` assumes a little more (A 1.5, B 0.04, C 0.006: 7.2 kN at 100 km/h) [Ours]. The two bracket the
truth; either is fine for a game, and the tuning target is the known 0.74 m/s² start and the timetable's running times.

**Grade.** `F_grade = m·g·sin(θ) ≈ m·g·(grade)`: 9.81 kN for 100 t on a 1% climb, twice the air and rolling
resistance at 100 km/h [Mine]. Open Rails works it per car from each car's own height, which matters only for long
trains [Source](https://open-rails.readthedocs.io/en/latest/physics.html). For a 44 m train one grade at the middle is
enough [Mine].

**Curves.** National rules of thumb give the extra resistance in N per kN of weight (per mille) from the radius R in
metres: Röckl 650/(R - 55) above 300 m and 500/(R - 30) below; the USSR 700/R; England 600/R
[Source](https://en.wikipedia.org/wiki/Curve_resistance_(railroad)). At 300 m: about 2.65 N/kN, 2.7 kN for a 100 t train
[Mine]. Open Rails adds that curve resistance is lowest at the curve's balancing speed and largest when starting
[Source](https://open-rails.readthedocs.io/en/latest/physics.html). The game's smallest curve for the Link is 150 m
[Ours: `04-the-train.md`]: about 5.3 N/kN there [Mine].

**Cant (superelevation).** Open Rails: the speed a curve is balanced for is `v = √(E·g·r/G)` with E the cant plus the
cant deficiency allowed, r the radius, G the gauge; mixed lines rarely exceed 150 mm of cant and 75 mm of deficiency
for passenger stock [Source](https://open-rails.readthedocs.io/en/latest/physics.html). *For us:* the cant tilts the cars
(drawn), and the lateral acceleration past balance can feed a comfort score and an overspeed warning; derailing is a
later choice (2.4).

**Adhesion and wheel slip.** Open Rails limits the pull by a speed-dependent adhesion of the Curtius-Kniffler form,
`F_max = W·m_driven·g·(A/(B + v_kmh) + C)`, with W a weather factor [Source](https://open-rails.readthedocs.io/en/latest/physics.html);
the textbook constants are A = 7.5, B = 44, C = 0.161, giving 0.33 at a standstill and 0.21 at 100 km/h [Mine: from
memory of the usual form; I did not find them stated online today]. Its **simple model**: when the pull reaches the
limit, the HUD shows slip and the force falls to 10% until the driver eases off; its **advanced model** integrates the
wheelset's own speed with the Polach creep law (falling back to Pacha's below 30 fps), by Runge-Kutta [Source](https://open-rails.readthedocs.io/en/latest/physics.html).
Wheel-on-rail friction runs from 0.35 to 0.5 in general, down to 0.05 in the worst conditions [Source](https://en.wikipedia.org/wiki/Adhesion_railway).
Train Sim World 2 made adhesion a feature: power on too fast on a climb and the wheels slip; brake too hard on ice and
they slide, and braking points change with the weather and load [Source](https://live.trainsimworld.com/news/tsw2-get-a-grip).
*For us:* the Link drives 4 of its 6 axles [Ours: `04-the-train.md`], about 67 t of its 100 t. At 0.30 that is about
200 kN, far above its 75 to 90 kN start, so in the dry it never slips; at 0.15 (wet) about 100 kN, just above; on a
greasy rail (first rain after a dry spell, oil at a crossing, 0.06 to 0.10) about 40 to 65 kN, and it slips [Mine].
Accra's rains make that a real, occasional event, not a constant chore.

**The pull, for a hydromechanical unit.** Open Rails does not model hydraulic transmissions (its docs say to use a
traction table instead) and models mechanical gearboxes with gears, a clutch kind and a torque curve; an example
6-gear table steps the pull down gear by gear [Source](https://open-rails.readthedocs.io/en/latest/physics.html).
Derail Valley's DH4 shows what a hydraulic drive feels like in a game: three torque converters chosen automatically by
speed and throttle, an engine that cannot stall, oil that heats when the converter slips or brakes, and a sudden surge of
torque (and wheel slip) if it shifts down at full throttle [Source](https://derailvalley.wiki.gg/wiki/DH4). The Link has
a ZF unit with a torque converter, six powershift gears and a retarder [Ours: `04-the-train.md`]; ZF's EcoWorld 2 has
the ratios 3.36, 2.04, 1.47, 1.00, 0.67, 0.56 [Source](https://www.zf.com/products/en/rail/products_64369.html). A game
needs only:

    F_pull(v, n) = min( n·F_start ,  n·η·P / max(v, v_min) ,  F_adhesion(v) )   minus a short dip at each gear change

with n the controller's share (0 to 1), F_start about 75 to 90 kN, η·P about 600 to 660 kW, v_min a few m/s. If the
sixth gear reaches 120 to 140 km/h at the rated 1,800 rpm, the gears top out at about 20, 33, 46, 67, 100 and 120 km/h
[Mine, from the ratios]: each change is a moment of lost pull, a drop in engine note and a nudge in the cab.

**Turning parts.** The wheels, gears and shafts add apparent mass: about 1.06 to 1.10 for a whole train, 1.08 to 1.14
for motor cars [Source, per the search summary](https://documents.epfl.ch/groups/t/tr/traction/www/documents/ResuTE31e.pdf);
an open-source train-run tool uses 1.09 for a diesel unit [Forum, per the search summary](https://repository.ivev.bau.tu-bs.de/max/TrainRun.jl/blame/commit/191d19d3ef2eef5eda5056de0a6cb086cc07fed2/test/data/trains/freight.yaml).
Use 1.08 [Mine].

### 1.3 Brakes

**Air brakes, as Open Rails models them** (US and UIC kinds): the brake pipe charged by the driver's valve, a
reduction applies the brakes and a recharge releases them; defaults include a brake-pipe charging rate of 21 psi/s, a
service time factor of about 1 s, an emergency one of 0.1 s, the locomotive's own brake applying and releasing at 12.5
psi/s, a minimum reduction of 7 to 10 psi in Westinghouse practice, wheel-slide dump valves that act for at most 7 s
[Source](https://open-rails.readthedocs.io/en/latest/physics.html). Brake-shoe friction falls with speed (its cast-iron
example 0.49 at a standstill to 0.29 at 100 km/h) [Source](https://open-rails.readthedocs.io/en/latest/physics.html); disc
pads, as on the Link, stay nearly level [Mine].

**Electro-pneumatic (EP) brakes on multiple units.** The driver's valve is self-lapping; wires tell every car's
distributor at once, so application and release start instantly and together; British units have a three-step brake,
and the emergency position de-energises all the wires (a separate wire through the train applies the emergency brake if
it breaks); the main reservoir pipe works at 10 bar and each brake reservoir at 7 bar; on new units the dynamic brake
is blended with the friction brake [Source](https://en.wikipedia.org/wiki/Electro-pneumatic_brake_system_on_British_railway_trains).
The European standard for multiple-unit brakes tests the delay time, the force build-up time and the release time of
each [Source, per the search summary](https://www.din.de/de/mitwirken/normenausschuesse/fsf/veroeffentlichungen/wdc-beuth:din21:315305206/toc-3131128/download).

**Blending.** Open Rails blends the dynamic brake into the train brake by a table, down to a minimum speed of 5 mph by
default [Source](https://open-rails.readthedocs.io/en/latest/physics.html). ZF's DMU drivelines come with integrated
retarders [Source](https://www.zf.com/products/en/rail/applications/dmu/zf_in_dmu.html). The Link's brake marking is
KE-R-A-Mg-H: air discs that weigh the load, a magnetic track brake, a hydrodynamic brake [Ours: `04-the-train.md`].

**For the game** [Mine]: one brake cylinder pressure per car, moving toward its target as a first-order lag (a short
delay, then about 2 to 4 s to build, 5 to 10 s to release, per `04-the-train.md`); the target from the brake step; the
retarder takes the service braking above about 30 km/h and fades out below 20 km/h with the discs taking over; the
emergency brake adds the track brake. The brake pipe is kept as one number for the emergency path, the gauges and the
sound. Brake force is capped by adhesion like the pull: on a greasy rail a full brake slides and the stop is longer.

### 1.4 Couplers and the cars following

Open Rails calculates coupler slack as Microsoft Train Simulator did, and couplers can break if the option is on
[Source](https://open-rails.readthedocs.io/en/latest/physics.html). GTA V places each carriage at a distance behind its
engine [Forum](https://docs.altv.mp/js/articles/vehicle/train-api.html). The Link is articulated on a shared middle
bogie (B'2'B') [Source](https://en.wikipedia.org/wiki/Pesa_Link), so it has no slack inside it; units coupled together
use automatic couplers with little play. *For us:* a rigid train; each bogie a fixed distance behind the leading one
along the same path, as `src/rail/trains.ts` does now (bogie centres 16.82 m apart) [Ours].

### 1.5 Controls

- **Levers.** Combined power and brake handles exist ("negative throttle positions used to apply the brake", with a
  possible delay switching between them) [Source](https://open-rails.readthedocs.io/en/latest/driving.html). The Link
  has a T-handled combined controller and a separate automatic brake valve [Ours: `04-the-train.md`].
- **Keyboard.** Train Sim World: A and D for the throttle, W and S for the reverser, Q to acknowledge the alerter
  [Forum](https://www.magicgameworld.com/controls-for-train-sim-world-5/). Open Rails: `,` and `.` for the dynamic brake,
  Q and Shift+Q for the doors, Ctrl+X to reset wheel slip, 1 for the cab, Alt+1 to switch 2D and 3D cabs [Source](https://open-rails.readthedocs.io/en/latest/driving.html).
  RDR2: one key to accelerate, one to brake and then reverse, the whistle, the bell [Forum](https://www.rdr2.org/guides/how-to-steal-trains/).
- **Gamepad.** Train Sim World puts power and brake on the triggers and bumpers, doors on the D-pad, interact on A
  [Forum](https://www.magicgameworld.com/controls-for-train-sim-world-5/).
- **Vigilance.** Open Rails' train control examples use 5 s for monitoring, alarm and penalty
  [Source](https://open-rails.readthedocs.io/en/latest/physics.html). Poland's CA checks every 60 s above 10% of the
  line's top speed: a lamp, a buzzer about 3 s later, the emergency brake 2 s after that (another page says 7 s)
  [Forum](https://wiki.simrail.cz/Translations:Train_interlockings/8/en). Germany's Sifa: 30 s, lamp, buzzer at 2.5 s,
  emergency brake 2 s later [Ours: `04-the-train.md` section 3.2].
- **Doors, horn, lights, sanding, the reverser** are separate keys everywhere.

**For the game** [Mine], keeping the car's keys where they mean the same thing (`src/game/input.ts`: E horn, H lights,
F use, C camera, RT and LT throttle and brake) [Ours]: W and S (RT and LT) move the T-handle a notch at a time (hold to
sweep), so W from brake goes to neutral then power; A and D work the automatic brake valve in Simulator mode; E the
two-tone horn (tap high, hold low); Backspace the emergency brake; a vigilance key (Q in Train Sim World) and doors left
and right on two more; F to sit down at and leave the desk; C through the cab, outside and trackside cameras. In the
cab the mouse can also take hold of a lever and drag it, as Train Sim World does.

### 1.6 The cab and the HUD

- **The cab** is a working 3D model in Train Sim World ("meticulously detailed and fun to operate" [Press](https://www.pushsquare.com/reviews/ps4/train_sim_world))
  and in Derail Valley, where you work it with your own hands [Source](https://store.steampowered.com/app/588030/Derail_Valley/);
  Open Rails has 2D and 3D cabs [Source](https://open-rails.readthedocs.io/en/latest/driving.html).
- **The HUD.** Open Rails' basic HUD shows speed, gradient, throttle and the brakes; its Track Monitor colours the line
  ahead by speed against the limit (dark green slow, light green right, orange a little over, dark red well over) and
  shows the aspect of the next signal [Source](https://open-rails.readthedocs.io/en/latest/driving.html). Train Sim World
  players toggle, one by one: the next stop and objective, the next speed change, the next signal, the stop marker
  [Forum, per the search summary](https://steamcommunity.com/app/2967990/discussions/0/592885652759043357). Guides advise
  using the HUD to learn signals, limits and braking points, then turning it down
  [Forum](https://flyawaysimulation.com/ask/answers/train-sim-world-realistic-worth-playing/).

### 1.7 Signals, limits, timetable and stops

- Train Sim World has almost no fail states: passing a red signal or derailing [Forum, per the search summary](https://forums.dovetailgames.com/posts/826530/).
- A good stop is reached at walking pace with brake still in hand at the marker [Forum, per the search summary](https://flyawaysimulation.com/ask/answers/train-sim-world-realistic-worth-playing/).
- Open Rails' cruise control holds a chosen speed by its own throttle and brake within set acceleration limits
  (defaults 2 m/s² up and down, 5 s ramps) but does not read the line's limits itself; a train control script can ask
  it for a speed [Source](https://open-rails.readthedocs.io/en/latest/cruisecontrol.html). That is the shape of an
  assisted driver.
- Ghana's lines: the old line's signals were "defective and not used" in 2013 and its crossings are kept by men; the new
  line was contracted with colour lights and ETCS Level 1 [Ours: `01-track.md` point 7].

### 1.8 What makes it feel real, and what makes it fun

- **Consequences in the train itself.** Derail Valley: mistakes show as derailments, collisions, blown motors, brake
  failures, wheel slip on a rainy slope, not as a popup; coupling, brake securing and shunting are part of the job
  [Source](https://store.steampowered.com/app/588030/Derail_Valley/). Players praise its immersion and its derailments
  and complain of the learning curve [Forum, per the search summary](https://vaporlens.app/app/588030/derail_valley/stats/analysis).
  Its developers say its brakes are simplified for the game [Forum, per the search summary](https://steamcommunity.com/app/588030/discussions/0/2247805152854280652).
- **Mastery of braking.** Train Sim World's adhesion physics was sold on braking points that change with weight,
  weather and grade [Source](https://live.trainsimworld.com/news/tsw2-get-a-grip). Reviewers find "an undeniable
  satisfaction" once moving, but starting can take "several minutes", and stations feel lifeless
  [Press](https://www.pushsquare.com/reviews/ps4/train_sim_world).
- **The world around the line.** Reviews of TSW 3 note detail falling off quickly away from the rails, and track and
  hills popping in [Press, per the search summary](https://www.gamecell.co.uk/reviews/train-sim-world-3). This game has
  the opposite strength: a whole living city along the line.
- **Open-world games keep it light and spectacular.** GTA V's unstoppable train became a legend; GTA VI's realistic one
  split players [Press](https://www.gadgetreview.com/?p=432864). RDR2's driving is a handful of buttons and a crime
  [Forum](https://www.rdr2.org/guides/how-to-steal-trains/).

---

## 2. What this game should build for driving [Mine throughout, with [Ours] where it uses existing code]

### 2.1 The model and its state

One struct per train in `wasm/accra-phys` (the game worker), the same model for the player's train and for the
timetable's trains near the player:

| Group | State | Notes |
|---|---|---|
| Where | path (edge ids through the rail graph), `s` along it (f64, m), direction | the rail graph from 00 section 3.3; f64 so a 30 km line keeps millimetres |
| Motion | `v` (m/s), `a` (m/s², for the cab's g and sound) | |
| Driver's controls | T-handle position (power 0 to 1 or brake step 1 to 7), automatic brake valve, reverser, emergency | from the input block, or from the automatic driver |
| Engine and gearbox | engine rpm, gear 1 to 6, converter or locked, power share building up (a 2 to 4 s ramp) | for the pull, the tachometer and the sound |
| Brakes | cylinder pressure per car (2), brake pipe, main reservoir, retarder share | first-order lags; the gauges read these |
| Grip | weather factor, slipping or sliding flag, wheel speed | anti-slip and wheel-slide protection act on it |
| Vehicle | mass (empty plus load), `k` 1.08, A, B, C, F_start, η·P, gear speeds | per train kind, from a table |
| Rules | current limit, next limit and its `s`, next signal and aspect and its `s`, next stop marker `s`, vigilance timer | pointers into sorted lists along each edge |
| Body | doors (open share, each side), lights, horn, wipers, sanding | |

About 40 numbers; nothing allocated after the train is made.

### 2.2 The step, at the worker's fixed 120 Hz (`DT = 1/120`) [Ours: `wasm/accra-phys/src/world.rs`]

1. Read the controls (the player's input block, or the automatic driver's output).
2. Engine and gearbox: move rpm and the power share toward their targets; choose the gear by speed (with a pause of
   about 1 s and a dip in pull at each change).
3. Brakes: move each cylinder pressure toward its target; work out the retarder share by speed.
4. Forces: pull, brake, Davis resistance, grade at the middle of the train (from the smoothed track profile, 00
   section 3.2), curve resistance at the middle (from the radius); cap pull and brake by adhesion and set the slip and
   slide flags.
5. Integrate (semi-implicit Euler): `v += a·DT`, then `s += v·DT`. Friction and brakes never turn the train round:
   if the brakes and resistance could stop it this step, `v` becomes 0 and it stays held while they exceed what pushes
   it (stiction).
6. Walk `s` along the path; at the end of an edge take the way the points are set. The two bogies behind follow at
   16.82 m and 33.64 m back along the same path (a short list of the edges just left).
7. Car poses: each car between its two bogies, its height from the rail top, its roll from the cant at its middle.
   Set each car's kinematic body to its pose (2.4).
8. Rules: move the pointers past limits, signals, markers and crossings just passed; run the vigilance timer; the
   train protection (assisted or the new line's ETCS) brakes on overspeed or a red signal.
9. Events for the page: a joint crossed (the old line's click), a gear change, the horn, a door chime, a slip.

Cost: a few hundred floating-point operations a train a step, two kinematic bodies a train. For four trains, well under
a hundredth of a millisecond a step. The frame does nothing extra: the page interpolates between the last two
snapshots as it does for the cars.

### 2.3 What the worker sends the page

A train block in the game's snapshot (`src/game/shared.ts`: one shared buffer, three snapshot slots, no messages per
frame [Ours]), per train about 48 floats:

- each car: position (3, relative to the game's origin as the rest of the snapshot) and rotation (4); each bogie's
  turn relative to its car (1); the wheels' turned angle (1, from `s`);
- the cab: speed, engine rpm, gear, T-handle and brake valve positions, cylinder pressures, brake pipe, main
  reservoir, retarder share, slip and slide lamps, vigilance lamp and buzzer, door states, lights, wipers;
- the HUD: limit, next limit and its distance, next signal's aspect and distance, next station and its distance, the
  distance to the stop marker, minutes early or late;
- the sound: rpm, load, speed, brake share, and the step's events.

The page draws the cars, moves the cab's needles and levers, and feeds the audio worklet. Nothing else crosses.

### 2.4 How the train sits in the Rapier world

- **Each car is a kinematic, position-based body** with a compound collider (a box for the body, a wedge for the nose,
  a thin box for the underframe), moved each step with `set_next_kinematic_position`. Rapier then works out a
  velocity from the move, so a car it touches is pushed realistically; kinematic bodies ignore contact forces
  [Source](https://rapier.rs/docs/user_guides/rust/rigid_bodies/). `traffic.rs` already does this for the street's
  cars, from a pool made once [Ours].
- **Collision groups**: the train meets the player's vehicle, the cars the game has taken over, ragdolls, debris,
  loose props and the player on foot (the character controller treats it as a wall); not the static world.
- **The street's own cars are kinematic boxes too, and two kinematic bodies do not meet** (Rapier turns off collision
  between non-dynamic bodies by default [Source](https://rapier.rs/docs/user_guides/rust/colliders/); `traffic.rs`
  notes the same [Ours]). So: the street worker keeps its cars off closed crossings (00 section 5.4); if one is
  still on the line when the train reaches it, a cheap check each step of the train's front box against the near list
  (at most 32 boxes) takes that car over as a dynamic vehicle by the existing path (`CMD_TAKE_CAR`), and Rapier
  resolves the hit.
- **The blow, both ways.** For a hit on something dynamic, share the momentum along the contact normal as cars of
  their masses would (the formula `traffic.rs` already uses for car on car: `j = 1.15·vn / (1/m1 + 1/m2)`) [Ours], and
  take `j / m_train` off the train's speed. A 1.3 t car hit at 60 km/h slows a 100 t train by under 1 km/h; a loaded
  lorry by a few. The driver feels a thump, hears it, and the brakes do the rest.
- **No derailment at first.** Derailing means turning the cars into dynamic bodies and a scene of wreckage; it is a
  later, rare event if Kobina wants it (overspeed in a curve past a lateral acceleration limit, or a very heavy
  obstacle). Overspeed gives a warning and a penalty instead.

### 2.5 The timetable's trains

Far from the player they stay as today: their place from the clock, nothing simulated [Ours: `src/rail/trains.ts`].
Within about a kilometre of the player, or when the player can interact with one, the same model takes over with an
automatic driver that keeps the timetable, so it can see an obstacle and brake (and usually not stop in time, as in point 5 of section 0).
The handover matches place and speed, so nothing jumps.

### 2.6 Assisted mode

Three levels, the names Train Sim World players know [Source, per the search summary](https://support.dovetailgames.com/hc/en-us/articles/35574942592658-How-to-set-up-Train-Sim-World),
one physics:

| | Simulator | Standard | Assisted |
|---|---|---|---|
| Controls | T-handle, brake valve, reverser, every switch | T-handle only (the valve follows it) | W and S set a target speed, or hold a stop |
| Who brakes for limits, signals and stations | the player | the player, with a brake cue on the HUD | the automatic driver, along a braking curve to the limit, the red signal or the stop marker |
| Vigilance | the player | acknowledged automatically | off |
| Wheel slip | the player eases off and sands | anti-slip and slide protection on | on |
| Points at junctions | chosen at the desk | set along the chosen route | set along the chosen route |
| HUD | speed and next station only | limit, next limit, next signal, stop distance | all, with the braking curve |

The braking curve is plain arithmetic: to stop (or slow to a limit) in the distance d left, the deceleration needed is
`b = (v² - v_target²) / (2·(d - v·t_build))`, with t_build about 1.5 s for the brakes to build; the driver picks the
brake step that gives b, aiming at a comfortable 0.6 to 0.8 m/s² and never above the full service brake [Mine]. The same
curve draws the HUD's cue in Standard mode and supervises the player in Simulator mode on the new line (ETCS).

---

# Part 2. Drawing track at AAA quality, near and far

## 3. How the games draw track

### 3.1 Microsoft Train Simulator and Open Rails: "dynamic track"

Open Rails' default track profile, in its code [Source](https://github.com/openrails/openrails/blob/master/Source/RunActivity/Viewer3D/DynamicTrack.cs):

| Level | Drawn to | What | Shading |
|---|---|---|---|
| 1 | 700 m | the rail sides: four strips (inner and outer faces of both rails), 0.125 m tall | no shine |
| 2 | 1,200 m | the rail tops: two strips 0.15 m wide (scaled to the gauge) | its own shine |
| 3 | no limit | the ballast: one strip 5 m wide, its texture carrying the sleepers | no shine, sharper mip |

- Curves are cut into pieces of at most 1° of turn, and no chord longer than 10 m; at most 250 pieces a curve.
- That is about 14 triangles a piece, so on the order of 1,400 triangles a km of straight track at 10 m pieces [Mine,
  from those numbers]. Sleepers are never modelled: they are in the ballast texture everywhere.
- Custom profiles (since 2016) define their own levels, polylines and cut-off radii
  [Source, per the search summary](https://static.openrails.org/files/OpenRails-Testing-How%20to%20Provide%20Track%20Profiles%20for%20Open%20Rails%20Dynamic%20Track.pdf).

### 3.2 Trainz: a tree of levels per track kind

Trainz cuts the track spline into pieces of a set length (`mesh-length`) and picks a mesh for each piece by walking a
binary tree of view distances (`track-lod-tree`); its own examples use 250 m, and 400, 45 and 10 m for four levels
[Source](https://wiki.trainzsimulator.com/wiki/%22track-lod-tree%22_container). Its procedural track (since T:ANE) is built
of child splines on a ballast parent: sleepers, left and right chairs, left and right rails, each with its own tree
[Source](https://wiki.trainzsimulator.com/wiki/HowTo/Build_Procedural_Track_for_T:ANE):

- sleepers: level 0 to 10 m, level 1 to 45 m, level 2 to 200 m, then none; past that the ballast's level 1 and 2
  carry sleepers in their texture;
- rails: 10 and 65 m inside an outer 400 m; chairs 10, 45 and 200 m; ballast 10, 45 and 400 m;
- rails are cut every 5 cm or so on the top level, so they can be bent and trimmed at junctions;
- a sleeper is "a rectangle of 10 polys";
- junction parts (blades, check and wing rails, single sleepers, stretchers) have no levels and are culled at a set
  distance.

### 3.3 Train Sim World (Unreal)

Dovetail has not published how its track is drawn (section 5). From its editor's users: track is a **loft** defined
by a "Loft Descriptor" asset, with an LOD section, an option for rail details at level 0, and an option to stop the
ballast casting shadows [Forum, per the search summary](https://forums.dovetailgames.com/posts/726353). Players report
track pop-in on consoles and raise `r.ViewDistanceScale` on PC; one says longer shadow and track detail distances cost
frame rate heavily; another that sleepers are not placed by LOD or draw distance [Forum, per the search summary](https://forums.dovetailgames.com/posts/210405/).
Dovetail's own settings guide says its Ultra preset reduces shimmering on sub-pixel detail
[Source, per the search summary](https://support.dovetailgames.com/hc/en-us/articles/29719662434962-Train-Sim-World-Graphical-Settings-Guide).

In Unreal generally: a spline mesh component bends one static mesh between a start and an end position and tangent,
on the GPU, in its own vertex factory [Source](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FSplineMeshVertexFactory);
each component is its own draw call, which is why developers lay sleepers as instanced static meshes along the spline
instead, accepting that instances do not bend [Forum](https://forums.unrealengine.com/t/spline-mesh-component-draw-calls-and-instancing/575241);
instanced static meshes combine the draws of identical meshes [Source](https://dev.epicgames.com/documentation/unreal-engine/instanced-static-mesh-component-in-unreal-engine).

### 3.4 Derail Valley, Railroads Online

- Derail Valley's track is laid from points with handles (Bézier-style), generated by the game; points (switches) are
  fixed assets with their own fixed angle, and their curves cannot be changed [Forum](https://dv-mapify.readthedocs.io/en/latest/creatingmaps/railway/).
- Railroads Online raised its rail LOD distances in a 2021 patch [Forum, per the search summary](https://steamdb.info/patchnotes/7827963).

### 3.5 GTA V, RDR2, SimRail

Nothing technical was found about how they draw rails, sleepers or ballast (section 5).

### 3.6 The polished band on the rail head

On straight track and the low rail of curves, the running surface the wheels polish is from about 20 mm to 60 or 70 mm
wide depending on the wheel and rail profiles; on the high rail of curves the contact sits on a gauge corner 15 to 25 mm
wide [Source, per the search summary](https://extranet.artc.com.au/docs/eng/track-civil/guidelines/rail/RC2400.pdf);
grinding keeps a centred band of 20 to 30 mm and avoids a double band [Source, per the search summary](https://taylorandfrancis.com/knowledge/Engineering_and_technology/Mechanical_engineering/Rail_profile).
In Accra the band is bright on the new line, weaker on the Tema branch and nearly absent on the Nsawam line; the rail
sides are rust brown on both [Ours: `01-track.md` point 5].

### 3.7 Why distant track shimmers, and the cure

- **Players see it**: shimmering sleepers on points and crossovers since Train Simulator Classic, still in Train Sim
  World; moiré "circular moving patterns" in Trainz, put down to regularly spaced sleepers; worse with high contrast
  between sleeper and ballast and at 4K with clean sleepers [Forum, per the search summary](https://forums.dovetailgames.com/posts/553870/),
  [Forum, per the search summary](https://forums.auran.com/threads/annoying-circular-moving-pattern-on-rails.160220).
- **The arithmetic** [Mine]. The game's view is 60 to 62° high (`src/main.ts`, `camera.rs`) [Ours]. A pixel is then
  1.05 rad / screen height: 0.97 mrad at 1080p, 0.73 at 1440p, 0.48 at 2160p. Looking along the track from a height h,
  two sleepers p apart at distance d are `h·p/d²` apart on screen. They stay at least 2 pixels apart (enough not to
  alias) while `d ≤ √(h·p / (2·pixel))`:

  | Eye | p | 1080p | 1440p | 2160p |
  |---|---|---|---|---|
  | Driver, 3.0 m | 0.6 m (new line) | 30 m | 35 m | 43 m |
  | Driver, 3.0 m | 0.71 m (old line) | 33 m | 38 m | 47 m |
  | Walker, 1.7 m | 0.6 m | 23 m | 26 m | 32 m |

  Side to side, a 72 mm rail head is under a pixel wide beyond 90 m (1080p), 115 m (1440p) and 175 m (2160p) at a 16:9
  screen. The game's render scale lowers these further. Beyond them, modelled sleepers and rails can only flicker:
  FXAA cannot fix a pattern finer than the pixels, and the game has no TAA.
- **The cure for thin lines in geometry**: widen them to a pixel and fade them by how much of the pixel they really
  cover ("Wire Antialiasing", Persson, GPU Pro 5) [Source, per the search summary](https://www.gameenginegems.com/gemsdb/article.php?id=1223).
  The game already widens its power-line wires to at least a pixel in the vertex shader [Ours: `src/render/powerLines.ts`].
- **The cure for regular patterns in a shader**: integrate the pattern over the pixel's footprint, worked out from the
  screen derivatives, in closed form with `floor` and `fract`, instead of sampling it at one point (Quílez's
  "filterable procedurals"; his filtered grid is the model) [Source](https://iquilezles.org/articles/filterableprocedurals/).
  As the footprint grows past one sleeper spacing, the result settles to the average (sleeper width over spacing) and
  the moiré cannot form [Mine].

### 3.8 What it costs, from the sources

| Engine | Near | Far | Sleepers |
|---|---|---|---|
| Open Rails default | rail sides to 700 m, tops to 1,200 m, ~14 triangles per ≤10 m piece | ballast strip with painted sleepers to the horizon | never modelled |
| Trainz procedural (sample) | rails in short sections, 3 levels to 400 m | sleepers in the ballast texture past 200 m | 10 polygons each, 4 levels |
| Train Sim World | lofts with an LOD section; details only at level 0 | not documented | not documented |
| Ours today | merged into the chunk mesh to `lod0Radius` (260, 350, 450, 600 m) | ballast alone to `roadRadius` (1.2 to 3.2 km) | 10 triangles each, about 16k a km |

No source gives triangles or draw calls per km for a modern AAA game.

---

## 4. What this game should build for the track [Mine throughout, to be measured]

### 4.1 The parts

**Rails: extruded per 500 m chunk in the Rust worker.**
- A real section with head, web and foot: about 12 edges for each rail near (the head's rounded corners, the web, the
  foot's slope), 3 faces (top and two sides) for the middle level. Pieces every 2 to 3 m on curves (sag under 4 mm at
  300 m radius) and up to 25 m on straights; the cant tilts the pair.
- About 48 triangles a piece near, so about 16k triangles a km on curves and far fewer on straights; about 20 bytes a
  vertex, under 200 KB a km near. Only the chunks within the near ring carry the near level.
- An option, not the first choice: one rail piece instanced many times and bent in the vertex shader between two
  points and tangents (Unreal's spline mesh, done the instanced way); worth it only if memory, not triangles, is short.

**The rail's look.** Rust brown sides (dielectric, rough 0.7 to 0.9, the rust from a scan through the anti-tiling
sampler, its grain fixed to the world); a polished band on the head (metallic, roughness about 0.15 to 0.25), its width
and centre across the head from a coordinate across the profile: centred and 20 to 40 mm on straights and the low rail,
on the gauge corner 15 to 25 mm on the high rail of a curve; its strength a value per line; broken into worn and rusty
stretches by a noise fixed to the world, so nothing repeats. With distance the band's roughness widens with the
pixel's footprint (normal variance into roughness), so the sun's glint runs to the horizon as a steady line, not
sparkles.

**Sleepers: instanced, one model per kind and level.**
- Kinds (`01-track.md`): concrete monoblock with e-clips on the new line (about 0.6 m apart, about 2.6 m long), steel
  trough or hardwood on the old line (about 0.71 m apart, 1.98 m long).
- Level 0, within 40 to 60 m and only while sleepers are 3 or more pixels apart: the full model with rail seats,
  pads, clips and bolts, about 300 to 500 triangles. Level 1, to 150 to 250 m: a chamfered block, about 24 triangles,
  the clips in its normal map. Past that, no sleeper geometry: the ballast shader paints them (below).
- A placement is a few bytes: the worker writes, per chunk, each sleeper's place along the line, from which the vertex
  shader rebuilds position, heading and cant out of the chunk's line samples, or plain 4 x 3 matrices if simpler (48
  bytes; about 80 KB a km).
- The fade between levels and into the painted sleepers uses the one generic fade (`src/render/fade.ts`), its line
  moved by the world-fixed mask, and the switch is by **on-screen spacing** (from the projected distance between
  sleepers), with the preset's metres as a cap.
- In view at the driver's eye on a straight: about 100 level-0 sleepers (about 40k triangles) and 300 level-1 (about
  8k) per track [Mine].

**Fastenings and joints.** On the level-0 sleeper model only. The old line's fishplates and bolts are a second
instanced model at the joints (every rail length, from `01-track.md`), within 60 to 100 m; the joint's click comes
from the physics' event, not from the drawing.

**Ballast.** Today's strip, with its colour lifted to Accra's mid grey (a colour, every preset) and the parallax that
already exists (`Quality.dirtRelief`: offset mapping on High to 25 m, 12-step POM on Ultra to 40 m) [Ours:
`src/core/quality.ts`]. The gravel scan goes through the anti-tiling sampler, which suits stochastic scans
[Ours: `docs/research/stone-surfaces/03-depth-techniques.md` point 4]. The old line's buried look (earth to the sleeper
tops, litter) is a blend on the same strip (`01-track.md` point 4).

**The far track: painted in the ballast shader.** From the end of level-1 sleepers to `roadRadius`:
- across the strip, two rail lines, each a filtered band 72 mm wide (its coverage of the pixel worked out from the
  derivative across the track), steel-brown, with the band's sheen on top;
- along the strip, the sleepers as a filtered stripe pattern (width over spacing, integrated over the pixel's
  footprint along the track), in the sleeper's colour;
- the coordinates come from two numbers per vertex the worker already knows: metres along the line and metres across
  it. No texture, so no tile to repeat; no triangles; a few dozen shader operations a ballast pixel; and it fades in
  under the geometry, so there is no line where the track changes.
- From the air at 600 m to 3 km the track then still reads as a railway, where today it vanishes beyond 260 to 600 m
  (00 section 1).

**Points (switches).** Prefabs per kind and angle (blades, frog, check rails, stretchers, the point motor or lever),
instanced, with the blades' throw from the rail graph's state; within 250 to 400 m; the far shader draws through them
approximately. Derail Valley and Trainz both use fixed junction assets [Forum, Source].

**Shadows.** Rails cast into the nearest one or two cascades (their shadow on the ballast is part of the look);
level-0 sleepers into the nearest cascade only on Ultra; the ballast and the painted track receive and do not cast.
The existing shadow-caster culling applies.

### 4.2 By preset

`00-what-is-needed.md` keeps today's track on Low and Medium, with the fixes. The painted far track is cheap enough to
offer on every preset; it is listed so, for Kobina to decide.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Ballast colour fix, gauge fix | yes | yes | yes | yes |
| Ballast strip to | 1,200 m | 1,800 m | 2,400 m | 3,200 m |
| Today's merged sleepers and box rails | to 260 m | to 350 m | replaced | replaced |
| Rails, real section (level 0) | none | none | to 250 m | to 400 m |
| Rails, three faces (level 1) | none | none | to 450 m | to 600 m |
| Sleepers, detailed with fastenings | none | none | to 40 m, 3 px or more apart | to 60 m, 3 px or more apart |
| Sleepers, simple block | none | none | to 150 m | to 250 m |
| Painted far rails and sleepers in the ballast | to 1,200 m (proposed) | to 1,800 m (proposed) | to 2,400 m | to 3,200 m |
| Running band | flat colour | flat colour | yes, centred | yes, gauge corner on curves |
| Ballast relief (`dirtRelief`) | none | none | offset mapping to 25 m | POM to 40 m |
| Old line's fishplates | none | none | to 60 m | to 100 m |
| Points | in the merged mesh | in the merged mesh | prefabs to 250 m | prefabs to 400 m |
| Draws for track in view | 0 extra | 0 extra | about 6 to 8 | about 8 to 12 |

Each row becomes a `Quality` field with all four values and costs nothing when off. Work per frame is bounded by these
radii, never by the length of the network. The worst pose to measure is a long straight filling the view at the
driver's eye, a junction with points, and the aerial oblique from 150 m (00 section 10).

### 4.3 How this meets the house rules

- **One of each**: one sleeper model per kind and level, one fastening model, one points model per kind; placements a
  few bytes.
- **Computed once**: rail meshes and placements per chunk in the worker; nothing per frame on the CPU.
- **Nothing for what cannot be seen**: level-0 sleepers only where they are big enough on screen to resolve; the
  painted track where geometry would only alias.
- **No texture seen repeating**: the rail rust and the gravel through the anti-tiling sampler; sleepers and rails far
  away are maths, not a tiled picture; the band's wear from a world-fixed noise.
- **Look check**: straight down from 25, 60 and 150 m and an oblique from 30 m for the ballast and the painted track,
  plus the cab's view along a straight at dusk (the band's glint) and a junction from every side.

---

## 5. Not found

- **How GTA V, RDR2, SimRail and Train Sim World draw track**: no talk, article, Digital Foundry piece or developer
  post on their rails, sleepers, ballast, running band or far track. Train Sim World's "loft" is known only from forum
  users.
- **Triangles and draw calls per km** for any modern game; only Open Rails' default profile and Trainz's 10-polygon
  sleeper give numbers.
- **Physics of Train Sim World, SimRail, Zusi and Trainz** beyond the descriptions above: SimuGraph's equations, update
  rate and per-car brakes; SimRail's and Zusi's models; Trainz's physics was not looked at.
- **Derail Valley's internals**: how its bogies hold to the rail and when a car derails.
- **GTA V's natives** for train speed and derailing, from an official or a complete source; only the alt:V and
  San Andreas references were read. Whether GTA VI lets the player drive a train.
- **The Curtius-Kniffler constants** (7.5, 44, 0.161) in an online source today; Open Rails names the formula but its
  page as read did not give default values.
- **Davis coefficients measured for a two-car DMU**, and the Pesa Link's tractive effort curve, service and emergency
  decelerations, brake response times, master controller's notches and its vigilance timing in Ghana; the values used
  are estimates (here and in `04-the-train.md` section 7).
- **Which ZF gearbox Ghana's Link has** (EcoWorld 2 or EcoLife) and its retarder's braking power.
- **Dovetail's support pages and forum threads** would not load (403, or redirected after the forum's move in October
  2026); their content is from search summaries.
- **The Humus "Phone-wire AA" page** sat behind a bot check; the method is known from the GPU Pro 5 listing and a
  forum description only.

What would settle the most: the Pesa Link's driver's manual or a Polish operator's performance sheet (tractive effort
curve, brake rates, controller notches); a frame capture of Train Sim World's track at the driver's eye (it would
show its levels and whether sleepers are instanced), which needs the game and the GPU and so a quiet machine; and,
for our own numbers, the before and after of section 4 at the worst poses.
