# The train at AAA quality

Research, 29 Dec 2026. Kobina: "the train model in our city needs an upgrade. the current one looks toyish and lack and
ineterior, dashboard and other functionality beyong moving, plus the railway ballest lack depth; we should add PBR AND
POM." His answers: fill the gaps in the December research with an interactive page; all four kinds of source; the Pesa
Link (002) first; full simulator driving. The page to look at and answer: `page/index.html`. It builds on
`docs/research/railways/` (D7 the train, D8 driving), which stands except where this file says otherwise.

Reports: `reports/today.md` (what is wrong, from shots and code), `reports/look.md` (cabs, interiors, paint, glass, light),
`reports/ballast.md`, `reports/cab.md` (controls and rules). `check.mjs` checks the desk's numbers.

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | 002 modelled again from the photos: arched stripe, nose with lamp clusters and bare coupler, copper-tinted glass, plug doors, full bogies | the shape is what reads as a toy | better textures on today's boxes |
| 2 | Livery colours stay: green end, gold middle, red end | the opening's aerial photo shows a red end and gold middle, the delivery photo the green end; settles December's doubt. Only the stripe's shape is wrong | all green |
| 3 | Materials in layers: small tiled detail through the anti-tiling sampler, one map of wear, stickers for labels; a clear coat over the paint | BeamNG's and Filament's way | one painted picture |
| 4 | Saloon real near, worked out in the glass's shader further off | seen through windows at a cost with a cap | an inside only when aboard |
| 5 | Every lever, dial, lamp and screen shows the simulation's state; functions named from the class 640 manual | he chose the full simulator | painted dials |
| 6 | Lights through the existing local lights; the saloon's bounce through room light, its points fixed to the car | both exist | glowing surfaces only |
| 7 | Ballast: scan at 2.3 m (stones about 41 mm), stepped depth on tops and slopes however steep, the bank's slope kept where the ground falls, loose stones instanced by the sleepers and foot, a ragged edge | depth cannot change an outline | every stone modelled; a new scan |
| 8 | Driving in Rust in the game worker, one physics, helps as switches | December's D8 | a separate easy train |
| 9 | Starts in `playground/train.html` | his rule | straight into the city |

**Changed while building (29 Dec):** depth 3.5 cm, not 5.5 (it smeared); High 8 steps to 12 m, Ultra 16 to 25 m; loose stones to 12 and 30 m. High's risk
below did not come true: +0.27 ms at worst in the playground (`docs/worklog/train-session.md`).

## Limits set, not measured

The table is on the page ("What it costs"). High's stepped depth is the risk: 8 steps on laterite cost +0.48 ms on High on
25 Oct 2026 and was cut to two reads. If six steps do not fit, High keeps two reads and gains only depth on steep slopes,
loose stones and the edge.

## His calls (29 Dec 2026: every recommendation taken)

1. **Help**: driving starts with some help on; every help is a switch.
2. **002's saloon**: unit 001's, charcoal seats with grey and orange strokes. **Changed 29 Dec 2026**: Kobina's own two seat models instead ("build the saloon with my seats").
3. **Timetable**: as in Ghana, about 31 km/h on average; the player may drive to the limit.
4. **A crash**: the car is thrown and wrecked, the train carries on and never derails. **Changed 29 Dec 2026**: "the train should be able to get derailed": it comes off too fast in a bend, off the end, through the buffers and where rails are up. Whether a lorry on a crossing can throw it off is still his call.
5. **Aboard**: empty seats first; a driver and passengers once Adam can be made ahead of time.
6. **Next**: the stations on the new line. **Changed 29 Dec 2026**: Kobina asked for a modern station, not a copy of Afienya's; built in the playground, waiting for him.

## Order to build

1. `playground/train.html`: the ballast on a length of track, timed on High and Ultra. **Done 29 Dec, for Kobina to see.**
2. 002's outside with its levels; the look check against the photos. **Built 29 Dec 2026 in `playground/train.html`**, approved by Kobina.
3. The physics and desk in Rust; then the cab; then the saloon. **Physics and desk built and approved 29 Dec 2026; the cab approved the same day; the saloon too**. The doors, lights, sounds and the remesh are built the same day, waiting for Kobina (docs/worklog/train-session.md).
4. Doors, lights, sounds (**driven and the sounds approved by Kobina 29 Dec 2026**); saving, the line's editor (the tracks, crossings and what stands by them, not the train: his word) and an agent's calls **built 29 Dec 2026**, waiting for Kobina.
5. He sees it; then the game and the editor.
