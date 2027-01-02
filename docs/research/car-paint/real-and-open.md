# Car paint: the real thing, and what open code does

Research notes, 1 January 2027. No game code was changed. The companion file is `games-and-papers.md`.

How to read the claims:

- A link with no mark: the page was opened and it supports the claim.
- **(unverified)**: seen only in a search result's text, or the page refused to open.
- **(own arithmetic)**: worked out here from sourced numbers. Not a claim from a source.
- **(mine)**: a judgement or a starting guess. Nothing stands behind it but experience and the photographs.
- **(photo)**: seen in a linked photograph. Photographs are linked, not copied.
- **(our code)**: read in `src/npc/vehicleLook.ts` or in three 0.186.1.

## Short answer

1. A clean car is a weak, very sharp mirror over a colour. Face-on the mirror gives 4%. At 60° it gives 9%, at 75° 25%,
   at 80° 39%. So doors show their colour, and bonnet and roof show the sky.
2. What makes it read as a car is **where the mirror picture breaks**: sky above the shoulder line, buildings and road
   below it. That comes from the panel's curve and from a reflection picture that is right for the place.
3. Filament, Babylon.js and Godot all take away the colour layer's own white shine under the varnish. three.js does not.
4. On a black car in sunlight the mirrored sky is brighter than the paint. On a white car it is a few percent of it. The
   same varnish, so nothing has to be boosted per colour.
5. Dust is the biggest change in a dusty city. It lies on top of the varnish, so it takes the mirror away. It does so most
   at the low angles where the mirror is strongest.
6. Real orange peel is small (about 1 µm high). Real flakes are about 16 µm, far too small to see one by one from a
   metre away.

---

## 1. The real thing

### 1.1 The layers

| Layer | Thickness | Source |
|---|---|---|
| E-coat (rust guard, dipped) | about 20 µm; another page says 10 to 20 | [Akafuah et al. 2016](https://www.mdpi.com/2079-6412/6/2/24), [Engineer Fix](https://engineerfix.com/how-thick-is-the-paint-on-a-car/) |
| Primer | 25 to 40 µm outside, about 20 inside | [Akafuah et al.](https://www.mdpi.com/2079-6412/6/2/24) |
| Base coat (the colour) | 15 to 40 µm; a patent gives 10 to 20 | [Engineer Fix](https://engineerfix.com/how-thick-is-the-paint-on-a-car/); [US10920100](https://patents.google.com/patent/US10920100) (unverified) |
| Clear coat (the varnish) | 35 to 50 µm | [Engineer Fix](https://engineerfix.com/how-thick-is-the-paint-on-a-car/) |
| All of it | about 100 to 140 µm from a factory | [Akafuah et al.](https://www.mdpi.com/2079-6412/6/2/24), [Wikipedia](https://en.wikipedia.org/wiki/Automotive_paint) |

What this means for a scratch or a chip (own arithmetic): the whole stack is a tenth of a millimetre. A chip is a change of
colour and shine, not of shape. Its steps never need geometry. Order from the top: varnish, colour, grey or beige primer,
dark e-coat, steel.

**Refractive index.** Three clear coats were measured at 1.50 to 1.56 ([US7248350](https://patents.google.com/patent/US7248350)).
Filament and glTF fix it at 1.5, which is 4% face-on. 1.55 gives 4.7% (own arithmetic). OpenPBR's default is 1.6, 5.3%.

### 1.2 Flakes

From NIST's measurements of real paint ([Sung et al. 2002](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=860366)):

- Aluminium flakes average 16 µm across and 1 µm thick, 5% of the film by mass.
- They lie nearly flat. The measured spread of their tilt is about 3° half width. A spread near 6° fits the light better,
  because the flakes themselves are a little rough and light bounces more than once.
- Flake light dominates from about 5° to 40° away from the mirror direction. The mirror peak itself is varnish only.

What follows (own arithmetic):

- The metal layer's roughness in three's scale is about **0.35 to 0.5**. The lower end is the tilt alone. The upper end adds
  the widening when light leaves the varnish. Start at 0.4.
- Our near flakes are cells of 1/1800 m, 0.55 mm (our code). That is about 35 times the real flake. Real flakes are seen as
  points of light, never as plates with an outline. A cell that size can stand for "the one bright flake among hundreds here",
  if only few cells light up and each lights as a point.

**Sparkle and grain are two different looks.** In direct sun flakes sparkle, and the points change with the angle. Under a
cloudy sky the same paint shows a soft salt-and-pepper grain and no sparkle
([PCI](https://www.pcimag.com/articles/89675-new-measurement-technologies),
[review](https://rua.ua.es/dspace/bitstream/10045/58377/3/2015_Chorro_etal_ColorTechnol_rev.pdf), both unverified).
So sparkle belongs to the sun's light only, multiplied by the shadow. Nothing found says at what distance sparkle stops
being seen (unverified); a few metres is a fair start (mine).

**Pearl** uses mica plates coated with titanium dioxide, mostly 10 to 20 µm, in a range of 3 to 100
([patent 5433779](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5433779), unverified).

### 1.3 The finishes, and how each reads

The definitions of solid, metallic and pearl are from [Wikipedia](https://en.wikipedia.org/wiki/Automotive_paint). How each
reads in each light is mine, except where linked.

| Finish | In sun | Overcast | At night, street lamps |
|---|---|---|---|
| Solid | Flat colour, one tiny hard sun spot, sharp sky line on the shoulder | Colour and a soft bright sky on every upward face | Dark body with small hard lamp points. Colour hardly reads |
| Metallic | A broad glow round the sun spot; the panel goes light to dark as it turns (flop); sparkle near | Even, slightly grainy, much flatter than in sun | Each lamp makes a hard point inside a wide soft pool |
| Pearl | As metallic but softer; the tint changes with angle | Close to a solid with a faint tint shift | Close to solid |
| Matte or satin | No sky line, no picture of anything. One wide soft highlight | Almost flat cloth-like colour | Wide dim pools |
| Wrap (film) | As the finish it copies. Seams and lifted edges give it away | The same | The same |
| Old single-layer, faded | Chalky, lighter, greyer; no mirror on the roof, some left on the doors | Flat | Flat |

- Matte is a varnish with fine silica in it. It is not a missing varnish. Rubbing polishes it shiny
  ([PCI](https://www.pcimag.com/articles/112402-materials-and-methods-enabling-robust-matte-appearance),
  [PPG](https://www.ppg.com/en-US/refinish/support/technical-tips/painting-repairing-low-gloss-finishes), both unverified).
- Matte repair varnishes are mixed to anything from 12 to 65 gloss units at 60°
  ([BASF 2012](https://www.basf.com/ru/ru/media/news-releases/2012/10/p-12-485.html), unverified: the page is gone, search text only).

### 1.4 Gloss units, and what they are in our sliders

A gloss meter measures the light that bounces off at the mirror angle. Polished black glass of index 1.567 is 100
([Wikipedia](https://en.wikipedia.org/wiki/Glossmeter)). Shiny paint is measured at 20°, middling at 60°, matte at 85°.

No published table from gloss units to GGX roughness was found. Greg Ward wrote that he knew of no way to do it, because one
reading mixes strength and roughness ([Ward 2006](https://www.radiance-online.org/pipermail/radiance-general/2006-February/003364.html),
unverified: the page is gone, search text only). For a varnish the strength is known, so it can be done.
So I simulated the meter: a GGX surface of index 1.5, the meter's own openings
([ISO 2813](https://cdn.standards.iteh.ai/samples/7810/2ac0b6e5b66043eaa1e251f26637a756/ISO-2813-1994.pdf), sizes partly
unverified). All of this table is own arithmetic:

| Roughness (three) | 20° | 60° | 85° | Reads as |
|---|---|---|---|---|
| 0.02 | 82 | 89 | 99 | New varnish |
| 0.05 | 77 | 88 | 98 | New varnish, still |
| 0.08 | 58 | 85 | 92 | Tired. The sky line is still there, a little soft |
| 0.10 | 43 | 79 | 85 | Visibly dull |
| 0.12 | 31 | 71 | 75 | |
| 0.15 | 18 | 57 | 58 | Satin |
| 0.20 | 7 | 37 | 36 | Satin to matte |
| 0.25 | 3 | 24 | 21 | Matte |
| 0.30 | 2 | 16 | 13 | Matte |
| 0.35 | 1 | 10 | 8 | Dead matte |
| 0.50 | 0 | 3 | 2 | No varnish left |

- **Matte varnish is roughness 0.14 to 0.33**, not 0.5.
- **Ageing of the varnish lives between 0.03 and 0.15.** A slider that runs to 0.6 wastes most of its travel.
- three never lets the varnish under 0.0525 (our code). That is already as good as new, so the floor does no harm.

### 1.5 Orange peel

- It is read in bands: under 0.1 mm, 0.1 to 0.3, 0.3 to 1, 1 to 3, 3 to 10 and 10 to 30 mm. Short waves are judged from about
  30 cm, long waves from 2 to 3 m ([World of Test](https://www.worldoftest.com/orange-peel-meter-wave-scan/)).
- The height is about 1 µm. At 40 cm the eye picks out 0.3 to 10 mm, at 3 m 3 to 30 mm
  ([PCI](https://www.pcimag.com/articles/94460-controlling-appearance)).
- Readings on panels with 40 to 45 µm of varnish: black long wave 12 to 15, short wave 28 to 41. Thin varnish is worse, long
  wave 18 to 30 ([US8486539](https://patents.google.com/patent/US8486539B2/en)).
- Flat panels level out better than upright ones
  ([slides](https://www.slideshare.net/slideshow/appearance-of-paint-films-251056382/251056382)).
- A 1 µm ripple 5 mm long tips the surface by at most 0.036° and moves the mirrored picture by 0.07°. 2 µm gives 0.14° (own
  arithmetic). One texel of a 256 px cube is 0.35° on average. So real orange peel is **smaller than our reflection's own
  pixels**. It only shows as a slight wobble on hard edges close up: lamps, the sun spot, window frames.

Advice (mine): doors and wings only, half as much on bonnet and roof, 3 to 12 mm, gone beyond about 5 m. A slope of 0.0005 to
0.0015. More on resprayed cars, which there are many of: up to 0.004. If orange peel is plain to see from 5 m it is too strong.

### 1.6 What the eye sees on a clean car outdoors

**The line between light and dark.** A car's side mirrors the ground below and the sky above. A designer's short way of
putting it: "The lower half is reflecting the ground" ([The Autopian](https://theautopian.com/our-pro-designer-teaches-you-how-to-make-your-car-sketching-even-better)).
Where the line sits is plain geometry (own arithmetic). A panel mirrors the horizon where its surface tips up by half the
angle you look down at it. For an eye at 1.6 m:

| Panel leans back by | From 2 m | From 4 m | From 8 m |
|---|---|---|---|
| 0° (dead upright) | 1.60 m | 1.60 m | 1.60 m |
| 5° | 1.25 m | 0.89 m | 0.19 m |
| 10° | 0.87 m | 0.14 m | off the bottom |

(Height of the line on the panel. Above it: sky or buildings. Below it: road.)

- A dead flat upright door shows **only ground** to a standing person. Real doors are curved: the shoulder leans back and shows
  sky, the middle shows what stands across the street, the part below the crease leans under and shows road.
- The line **moves down as you step back** and up as you come close. That movement is a strong sign of a real reflection. A
  cube map sampled by direction does this by itself, if the normals have the curve.
- In a street the sky does not start at the horizon. A 6 m wall 12 m away covers the lowest 23°. The door then mirrors road,
  wall, and sky only where the panel leans back more than about 12°. So most of a door in a built-up street is mirroring
  buildings.

**Parts, clean car, midday** (mine, after the photographs in section 5):

| Part | What it mirrors | How it looks |
|---|---|---|
| Roof, bonnet, boot | Sky, at a low angle | The brightest part of most cars. Clouds can be read in it |
| Shoulder, upper doors | Low sky, tops of buildings | A bright band with a sharp lower edge |
| Mid door | The other side of the street | Darker, busy, blurred only by curve |
| Below the crease, sills | Road, and the car's own shadow | Sunlit road reads warm tan or grey, not black. Only the shadow is dark |
| Arches, gaps, under bumpers | The car itself | Nearly black. No sky may appear here |
| Side glass | Sky and buildings, like the paint but with a dark room behind | The clearest mirror on the car |

**How strong, by angle.** Angle from straight-on. Exact Fresnel, unpolarised (own arithmetic):

| Angle | n 1.50 | n 1.55 | Schlick, F0 0.04 | Schlick against exact |
|---|---|---|---|---|
| 0° | 4.0% | 4.7% | 4.0% | same |
| 30° | 4.2% | 4.8% | 4.0% | 4% low |
| 45° | 5.0% | 5.7% | 4.2% | 16% low |
| 55° | 7.0% | 7.7% | 5.4% | 23% low |
| 60° | 8.9% | 9.7% | 7.0% | 22% low |
| 65° | 12.1% | 12.9% | 10.2% | 16% low |
| 70° | 17.1% | 18.0% | 15.8% | 7% low |
| 75° | 25.3% | 26.2% | 25.5% | same |
| 80° | 38.8% | 39.5% | 41.0% | 6% high |
| 85° | 61.3% | 61.8% | 64.8% | 6% high |

The usual shortcut is a fifth too weak from 50° to 65°. That is where a standing person sees much of a bonnet. A cheap repair
(own arithmetic, within 9% of exact from 0° to 85°), with `c` the cosine:
`F = 0.04 + 0.96*(1-c)^5 + 0.10*c*(1-c)^2`.

**How sharp.** Half width of the blur round a mirrored point (own arithmetic): roughness 0.03 gives 0.07°, 0.05 gives 0.18°,
0.1 gives 0.74°, 0.2 gives 3°, 0.4 gives 12°. Near grazing the blur stretches towards you and narrows across.

**By colour.** The same mirror, over a different brightness. Assumed: a door in 60,000 lux, sky 8,000 cd/m², sunlit road
3,500. Clear skies run from about 3,000 to 10,000
([Wikipedia](https://en.wikipedia.org/wiki/Orders_of_magnitude_(luminance))). The road figure is mine. The mirrored sky as a
share of the paint's own light (own arithmetic):

| Paint (reflectance used) | 30° | 60° | 75° | 80° |
|---|---|---|---|---|
| White (0.75) | 2% | 5% | 19% | 35% |
| Silver (0.45) | 4% | 9% | 32% | 59% |
| Red (0.12) | 15% | 34% | 118% | 221% |
| Mid blue (0.06) | 30% | 68% | 237% | 442% |
| Black (0.012) | 151% | 342% | 12 times | 22 times |

- White: doors look like matt wall paint with an edge of shine. Reflections show on the roof at low angles, in glass and in
  shaded parts.
- Silver: the metal layer makes its own wide glow, lighter facing the sun and darker away. The sharp picture sits faintly on it.
- Red and blue: colour on the sides, sky on the top faces.
- Black: all you see is the surroundings. Every flaw in the reflection shows on a black car first. **Test on black.**
- In shade every colour shifts towards black's behaviour, because the paint's own light falls and the sky does not.

Solar reflectance measured by LBNL: black 0.05, silver about 0.57, white 0.60
([OSTI](https://www.osti.gov/biblio/1212442), unverified). That includes infrared, so it is not a colour value.

---

## 2. Dirt and ageing

### 2.1 Dust and mud

**Where it lands.** From vehicle soiling research, abstracts and search text only (all unverified):

- Spray from the **rear tyres** is the main source of dirt on the tail. The lower tail and bumper get the most
  ([SAE 2014-01-0610](https://saemobilus.sae.org/articles/insights-rear-surface-contamination-using-simulation-road-spray-aerodynamics-2014-01-0610),
  [Gaylard et al.](https://www.scribd.com/document/544952493/0954407017695141)).
- The **front tyres** throw a zone along the side, behind the front wheel
  ([Loughborough](https://dspace.lboro.ac.uk/dspace-jspui/handle/2134/36185), [Warwick](https://wrap.warwick.ac.uk/143065)).
- Dust falling from the air is another matter. It lands on top faces.

**What a Ghanaian car on a laterite road looks like** ([Taxi Ghana 9](https://commons.wikimedia.org/wiki/File:Taxi_Ghana_9.jpg),
photo). A dark blue estate. Bumper, arches, sills and the tyres themselves are the colour of the road. Higher up the blue comes
through, with a thin red veil over all of it. The bonnet still holds a dim, broken sky. Nothing on it mirrors sharply.

**A masked dust bonnet** ([drawn-on dirty car](https://commons.wikimedia.org/wiki/File:Crude_drawing_on_dirty_car_(41157655064).jpg),
photo, small view). An even beige film over bonnet and glass, no mirror at all. Finger lines show the dark paint at full
strength. So thick dust is a full cover, and touching it gives the clean car back.

**How much.** About 5 g/m² cost glass 20% of its light over 45 days
([RSC 2025](https://pubs.rsc.org/en/content/articlehtml/2025/ea/d5ea00018a), unverified). In West Africa's Harmattan
(late November to mid-March) the loss on solar panels can pass 50%
([MIT](https://www-prod.media.mit.edu/publications/dust-soiling-effects-on-decentralized-solar-in-west-africa), unverified).

**Dust looks thicker at low angles** (own arithmetic). You look through more of it: `cover = 1 - exp(-t / cos(angle))`.

| `t` | Face-on | 60° | 75° | 80° |
|---|---|---|---|---|
| 0.05 | 5% | 10% | 18% | 25% |
| 0.2 | 18% | 33% | 54% | 68% |
| 0.5 | 39% | 63% | 86% | 94% |

This one line does most of the work. A light film (0.2) leaves the doors nearly clean. It takes two thirds of the sky out of
the bonnet, exactly as a dusty car does.

**A pattern to build from** (mine, except where the lists above support it):

| Where | What | When |
|---|---|---|
| Roof, bonnet, boot, top of the dash line | Even fine dust, `t` 0.05 to 0.5 | Grows with days parked; fast in Harmattan |
| Behind each wheel, in an arc | Road-coloured splash, rough edge, densest low | Grows with distance on bare earth |
| Sills and lower 25 cm of the doors | The same, fading upwards | The same |
| Tail, bumper, number plate, rear glass | The most of all. Hatchbacks and vans worst | The same |
| Windscreen | Dust outside the wiper arcs, clean inside, a thick line at the arc's end | After one wipe |
| Under mirrors, handles, badges, trim | Pale or brown runs, 5 to 30 cm long | After rain on dust |
| Creases, panel gaps, round badges | A darker line that washing leaves | Old cars |
| Hand marks round handles and boot lid | Cleaned or smeared patches | Any |

- Colour (mine, by eye from the photo, linear): laterite 0.30, 0.10, 0.04. Harmattan dust 0.45, 0.37, 0.25, close to the
  measured sand of [physicallybased](https://api.physicallybased.info/materials), 0.44, 0.386, 0.231.
- No source was found for runs after rain, or for the measured colour of Accra's dust (unverified).

### 2.2 Water spots and swirls

- Spots are the minerals left when a drop dries. In heat they etch the varnish
  ([Detailed Image](https://www.detailedimage.com/Ask-a-Pro/understanding-water-spots-how-to-avoid-them/), unverified). Draw them as
  pale rings of 3 to 10 mm on top faces and glass (size mine).
- Swirls are fine straight scratches from washing. They only look circular because the ones that catch the sun lie in rings
  round its reflection, and the rings follow your eye. Worst on dark paint
  ([Detailed Image](https://www.detailedimage.com/Ask-a-Pro/paint-defects-and-paint-correction-part-1-swirls-and-scratches/),
  [carwash.com](https://www.carwash.com/truth-origins-scratches-swirls/), both unverified).
  Cheap form (mine): a faint wider halo round the sun's reflection only, never in the sky's. On dark cars, within 3 m.

### 2.3 Fading and peeling

- **Where**: bonnet, roof and boot lid first. They face the sun all day; doors last far longer
  ([Motor1](https://motor1.com/features/812079/why-car-paint-fades-in-the-sun/)).
- **Order**: loss of shine, then haze and chalk, then the colour shifts, then the varnish peels
  ([Motor1](https://motor1.com/features/812079/why-car-paint-fades-in-the-sun/)).
- **Peeling** begins as a whitish cloud, then flakes. Below it the colour is flat and matt. In the worst case most of the
  bonnet and roof are bare, half the boot, and the tops of the rear wings are starting
  ([Autogeek's gallery](https://www.autogeekonline.net/forum/how-to-articles-by-mike-phillips/19985-clearcoat-failure-photo-gallery-archive.html),
  read as text; the pictures were not seen).
- It often starts at the front edges of bonnet and roof and comes off in sheets with clean edges
  ([ToolSource](https://www.toolsource.com/blog/hyundai-white-paint-peeling-technician-guide-to-diagnosis-warranty-paths-and-durable-repair/), unverified).
- **Colours**: older reds are the weak ones and go pink. Black does not fade more, but shows haze and scratches more. White
  hides it ([Motor1](https://motor1.com/features/812079/why-car-paint-fades-in-the-sun/)). Other pages put black, dark blue and dark
  green after red ([Honest John](https://www.honestjohn.co.uk/askhj/answer/89992/what-causes-the-colour-to-fade-on-cars-especially-red-), unverified).
- **Sun with water is what kills the shine.** In an eight-year outdoor test, panels sprayed with water averaged about 26 gloss
  units at 20° after five years, and dry ones about 66. The panel's angle (5° or 45°) hardly mattered
  ([JCT CoatingsTech 2008](https://www.paint.org/wp-content/uploads/2022/01/Effects-of-Moisture-Location-and-Angle-on-Automotive-Paint-System-Appearance-During-Natural-Weathering.pdf);
  the numbers are read by machine from a scanned chart, so take them as rough). In our slider that is roughness 0.13 and 0.07
  (own arithmetic).

**What losing the varnish does to the colour.** Light bounces back down inside the varnish and passes the pigment again. That
makes the colour deeper. [OpenPBR](https://academysoftwarefoundation.github.io/OpenPBR/) gives the formula. For index 1.5 (own
arithmetic) a pigment of 0.05 shows at 0.42 of its bare brightness, 0.2 at 0.46, 0.4 at 0.53, 0.6 at 0.63, 0.8 at 0.77. So where
the varnish has gone, a dark channel roughly doubles and a bright one rises by a third. The patch turns **lighter and greyer**.
That is the chalky look, with no extra colour picked by hand.

### 2.4 Chips and rust

- Chips (mine, with [Kwik Fit](https://www.kwik-fit.com/blog/how-to-prevent-rust-on-your-car), unverified, for chips as the start of
  rust): front edge of the bonnet, front bumper, in front of the rear wheels, door edges. 1 to 5 mm. Primer colour in the middle,
  then brown.
- Rust begins where water sits: wheel arch lips, sills, the bottom of doors with blocked drains, edges of bonnet and boot, round
  trim and glass ([RAC](https://www.rac.co.uk/drive/advice/how-to/car-rust-guide-how-to-remove-and-prevent-it),
  [Footman James](https://www.footmanjames.co.uk/blog/arch-enemy-rust-10-hotspots-and-how-to-combat-it), both unverified).
- In photographs (small views): [an arch lip bubbling through silver paint](https://commons.wikimedia.org/wiki/File:025_Durchgerostet_Karosserie_-_car_bodywork_rusted_through_in_BMW_318i_E46.jpg),
  [a boot lid rusted over its whole top face while the side is sound](https://commons.wikimedia.org/wiki/File:1990_Holden_Calais_(VN)_sedan_(16599310422).jpg),
  [a band of rust under a rear window with runs below](https://commons.wikimedia.org/wiki/File:011_Corrosion_panneau_arr_D.JPG).
- Two kinds, then: **edge rust** that grows from a lip upwards with blisters at its front, and **face rust** on top panels whose
  varnish went years ago. Both leave brown runs below.
- No source was found on rust on Accra's coast (unverified). Salt air and wet heat make it likely that it is fast.

### 2.5 The burnt car

From [5226168](https://commons.wikimedia.org/wiki/File:Burnt-out_car_-_geograph.org.uk_-_5226168.jpg) (photo, full view), a small
hatchback soon after a fire:

- The body is **pale grey, blue-grey and near white**, in large soft clouds, matt. It is not black.
- Orange rust starts low on the rear wing and along the sills.
- Black is found inside: engine bay, underside of the bonnet, cabin, bumper beam, lower edges.
- All glass is gone. All tyres are gone and it sits on its bare rims. Lamps, grille and bumper skins are gone.
- White ash and black lumps lie under the nose, with a dark stain round the car.

Others, small views: [pale shell on a black patch of ground](https://commons.wikimedia.org/wiki/File:Burnt_out_car_-_geograph.org.uk_-_5248021.jpg),
[a hatchback gone mostly orange](https://commons.wikimedia.org/wiki/File:Burnt-out_car_-_geograph.org.uk_-_78573.jpg),
[one fully brown](https://commons.wikimedia.org/wiki/File:Burnt_Out_Car_-_geograph.org.uk_-_4746655.jpg),
[a blue car burnt only at the front](https://commons.wikimedia.org/wiki/File:Burnt_out_car_-_geograph.org.uk_-_2218707.jpg),
[a red one with a burnt engine bay and a good front wing](https://commons.wikimedia.org/wiki/File:Burnt_out_car_-_geograph.org.uk_-_1654378.jpg).

Fire investigators say the same and add:

- Where it was hottest the paint is gone to bare metal, which has often rusted. Lower doors burn less
  ([UW vehicle fires](https://depts.washington.edu/vehfire/fire-pattern/index.html)).
- Fire from the engine enters through the top of the windscreen and leaves rays on the bonnet from the base of the screen
  ([UW](https://depts.washington.edu/vehfire/fire-pattern/propagation.html), unverified).
- Wind matters: one side burnt, the windward side nearly clean ([UW](https://depts.washington.edu/vehfire/fire-pattern/wind.html), unverified).
- Aluminium melts at 660 °C, which car fires often reach ([UW](https://depts.washington.edu/vehfire/fire-pattern/index.html)). So alloy rims can sag or run (mine).
- The oxide's colour has no proven link to the heat ([SAE 2012-01-0990](https://saemobilus.sae.org/articles/a-review-oxidation-steel-surfaces-context-fire-investigations-2012-01-0990), unverified).

Stages to build (mine): **burning**: paint blisters, goes brown then black, from the seat of the fire outwards. **Just out**: black
at openings, pale grey on the panels that were hottest, partly wet. **Days**: orange from the lower edges and seams. **Weeks**: orange
to brown all over, grey only in patches. Half-burnt cars are as common as whole ones, and say where the fire began.

Soot on ground and walls (mine; no text source found): a black stain a little larger than the car, densest under the engine and
each tyre, with a soft edge. On a wall, a tongue that rises and narrows from each window, black at the foot and brown-grey at
the edge. Steel cord from the tyres, sagged springs and soot over openings are common knowledge but not sourced (unverified).

### 2.6 Accra's cars

From [taxis in Ghana](https://commons.wikimedia.org/w/index.php?search=taxi+Ghana&title=Special:MediaSearch&type=image) and
[trotros](https://commons.wikimedia.org/w/index.php?search=intitle:trotro+in+Accra&title=Special:MediaSearch&type=image)
(photos, small views):

- Taxis are any colour with **four yellow-orange corners**. The orange was sprayed later. It should have its own gloss, orange peel
  and edge line, different from the factory paint beside it (mine).
- Many cars are clean and shiny. Dust is a veil, not a crust, in the city. A street where every car is filthy is wrong.
- [Taxi in Ghana](https://commons.wikimedia.org/wiki/File:Taxi_in_Ghana.jpg): a black saloon on earth, the bonnet showing a broad soft
  sky, not a sharp one.
- [Mitsubishi taxi](https://commons.wikimedia.org/wiki/File:Mitsubishi_Taxi_Ghana.JPG): dark green gone dull, orange still bright.
- [Old dark green trotro](https://commons.wikimedia.org/wiki/File:Trotro_in_Accra_2009_B002.jpg): hand-painted look, no mirror anywhere, dents.
- [Blue and white Mercedes van](https://commons.wikimedia.org/wiki/File:Trotro_in_Accra_02.jpg),
  [repainted Hiace-type vans](https://commons.wikimedia.org/wiki/File:Trotro_in_Accra_05.jpg): strong colours in large fields, stripes.
- Most of Ghana's cars arrive used ([The Conversation](https://theconversation.com/ghana-wants-fewer-polluting-old-cars-on-the-road-but-its-going-about-it-the-wrong-way-198805)).
  No figure for their mean age was found.

A mix to start from (mine): 25% near new and clean, 45% sound with a film of dust and tired varnish, 20% faded tops or a resprayed
panel, 10% peeling, rusting or hand-painted. Trotros and taxis lean to the last two.

---

## 3. Open source and demos

### 3.1 Engines

| Project | What it does | Key numbers or formula, in my words | Licence |
|---|---|---|---|
| [three.js physical shader](https://github.com/mrdoob/three.js/blob/dev/src/renderers/shaders/ShaderLib/meshphysical.glsl.js) | Varnish lobe added over the base; base dimmed by what the varnish took | base × (1 − coat × F) + coat light; Schlick 0.04; roughness floor 0.0525. **The base keeps its own 4% shine under the varnish.** No darkening | MIT |
| [Filament](https://google.github.io/filament/Filament.md.html), [standard model](https://github.com/google/filament/blob/main/shaders/src/surface_shading_model_standard.fs), [lit setup](https://github.com/google/filament/blob/main/shaders/src/surface_shading_lit.fs) | The same, and it refits the base | base F0 becomes ((1 − 5√F0) / (5 − √F0))². 0.04 goes to 0, 0.5 to 0.35, aluminium 0.91 to 0.87. Varnish uses the flat normal, the base the bumpy one | Apache 2.0 |
| [Babylon.js clear coat](https://github.com/BabylonJS/Babylon.js/blob/master/packages/dev/core/src/Materials/PBR/pbrClearCoatConfiguration.ts) | The same, plus tinted varnish | index 1.5; refit of base F0 on by default; a tint colour with a thickness absorbs with path length. That is candy paint | Apache 2.0 |
| [Godot](https://github.com/godotengine/godot/blob/master/servers/rendering/renderer_rd/shaders/forward_clustered/scene_forward_clustered.glsl) | The same refit | slider mapped to roughness 0.001 to 0.1; varnish uses the flat normal; its probes are box-corrected for the varnish too | MIT |
| [PlayCanvas](https://github.com/playcanvas/engine/blob/main/src/scene/shader-lib/glsl/chunks/lit/frag/combine.js) | Varnish with its own normal and gloss | base × (1 − F × coat); [box-corrected cube map](https://github.com/playcanvas/engine/blob/main/src/scene/shader-lib/glsl/chunks/lit/frag/cubeMapProject.js) | MIT |
| [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer/blob/v0.0.23/src/shader/bsdf/bsdf_functions.glsl.js) (tag v0.0.23; main has moved to WebGPU) | Path traced varnish | GGX coat, F0 0.04, base × (1 − coat × F); no refit seen. Good for a true picture of occlusion and inter-reflection, not for refit | MIT |
| [OpenPBR](https://academysoftwarefoundation.github.io/OpenPBR/) | The fullest written model | coat index 1.6; coat darkening on by default; a rough coat blurs the base: r = (r_base⁴ + 2 r_coat⁴)^¼ | Apache 2.0 |

### 3.2 glTF extensions

| Extension | What it says | Note |
|---|---|---|
| [Clearcoat](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_clearcoat/README.md) | index 1.5 fixed; layer weight by N·V; refraction and the inner boundary are left out | Probably why three has no refit (mine) |
| [Iridescence](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_iridescence/README.md) | thin film on the base; defaults index 1.3, thickness 100 to 400 nm, factor 0 | The film's contact with the varnish is ignored on purpose |
| [Anisotropy](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_anisotropy/README.md) | roughness along the brush lines goes from its own value to 1 by strength squared; across them it stays | For brushed alloy and brake discs |

### 3.3 Cars and paints to copy numbers from

| Project | Numbers | Licence |
|---|---|---|
| [three.js car example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_car.html) | metal 1, roughness 0.5, coat 1, coat roughness 0.03. Evening HDR, ACES at 0.85, a baked shadow picture under the car | MIT |
| [three.js clear coat example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_physical_clearcoat.html) | metal 0.9, roughness 0.5, coat roughness 0.1, [flake picture](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/textures/FlakesTexture.js) at strength 0.15 | MIT |
| [glTF CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) | Carmine: 0.666, 0, 0, metal 1, roughness 0.25, flakes 0.3 tiled 30 times, coat 1. Graphite: 0.15, metal 1, 0.3. Pearl: 0.5 grey, metal 1, 0.35, flakes 0.05, coat 0.1, iridescence 0.8, index 1.2, 820 to 920 nm. Disc 0.73. Rim 0.049. Tyre side 0.4, tread 0.6 at 0.009 | CC BY 4.0 |
| [PlayCanvas car showcase](https://github.com/playcanvas/engine/blob/main/examples/src/examples/demos/car-showcase/example.mjs) | See section 4. Flake strength 0.08 | MIT; its car CC BY 4.0 |
| [PlayCanvas clear coat example](https://github.com/playcanvas/engine/blob/main/examples/src/examples/materials/material-clear-coat/example.mjs) | metal 1, gloss 0.9, bumps 0.7, coat 0.25 | MIT |
| [Godot Shaders, Automotive Paint](https://godotshaders.com/shader/automotive-paint/) | two colours blended by angle (power 2), metal 0.8, base 0.4, flakes 0.1, coat roughness 0.02. Flakes from Voronoi noise | CC0 |
| [physicallybased.info](https://api.physicallybased.info/materials) | measured and collected values for metals, tyre, glass, sand | [CC0](https://github.com/AntonPalmqvist/physically-based-api) |
| [Real-time glints, Chermain 2020](https://github.com/ASTex-ICube/real_time_glint) | glints as a count of facets in the pixel; energy kept at any distance | MIT |
| [Glints, Deliot and Belcour 2023](https://ggx-research.github.io/publication/2023/06/09/publication-glints.html) | counts flakes in the pixel's footprint; 1.5 to 5 times faster than earlier ones | none stated, so read only |

### 3.4 Closed, but with useful documents

- [Unreal's automotive pack](https://dev.epicgames.com/documentation/unreal-engine/automotive-materials-pack-in-unreal-engine?lang=en-US):
  groups its settings as base, varnish, flakes, imperfections (fingerprints, dust) and orange peel, with a second colour by angle.
  No default values on the page. Epic's licence.
- [Autodesk VRED metallic paint](https://help.autodesk.com/cloudhelp/2026/ENU/VRED-Basics/files/VRED-Editors-and-Modules/Materials/Truelight-Materials-Reference/VRED_Truelight_Materials_Metallic_Carpaint.html):
  flake size, density, tilt and roughness; two flop colours; varnish tint by thickness; orange peel as size and strength. A good
  list for an editor.
- [Redshift car paint](https://help.maxon.net/r3d/maya/en-us/Content/html/Car+Paint.html): pigment, flakes, varnish (unverified).
- [BeamNG paints](https://documentation.beamng.com/modding/vehicle/vehicle_paints/paint_materials_intro/): five numbers a paint:
  colour, metal, roughness, coat, coat roughness. Three paint slots a car. A good shape for a repaint shop.
- Blender has no car paint node. People use Voronoi cells for flakes and noise for orange peel
  ([thread](https://blenderartists.org/t/blender-material-car-metallic-paint/1161688), unverified).
- Shadertoy: no car paint could be found by search, and none was opened (unverified).

---

## 4. How web car pages get their look

The clearest code to read is [PlayCanvas's car showcase](https://github.com/playcanvas/engine/blob/main/examples/src/examples/demos/car-showcase/example.mjs).
What it does:

1. **Something worth mirroring.** A dark room with four long thin strip lights, 0.07 m wide, intensity 30. Thin, bright and hard
   edged. They draw the car's shape as lines.
2. **Nothing twice.** The strips are lights. They are left out of the environment picture, so each is mirrored once.
3. **The reflection is in the right place.** The environment is box-corrected to the room. Without that, all reflections look
   infinitely far away and slide over the car.
4. **Occlusion darkens reflections too**, not only soft light. Arches, gaps and cabin go dark.
5. **Flakes are turned far down**, to 0.08. A note in the code says more reads as noise from a distance.
6. **Neutral tone mapping**, so a strong red stays red. Bloom only 0.04.
7. **The floor mirrors the car**, and a baked shadow sits under it.
8. Cabin blacks are lifted to a dark grey. Pure black looks like a hole.

[drei's Lightformer](https://github.com/pmndrs/drei/blob/master/src/core/Lightformer.tsx) (MIT) is the same idea: bright shapes
drawn into the environment picture.

**What carries over to a city street**

| Trick | Outdoors | Keep? |
|---|---|---|
| Strip lights | The line where sky meets roofs; the gap of sky between buildings; sunlit walls against shaded ones; lamps at night | Keep the contrast, drop the lights. The live street cube must hold real brightness: sunlit wall, shade, sky and road well apart |
| Lights out of the environment | The sun | Keep. Sun as light only. A sun baked into the probe gives two highlights |
| Box-corrected environment | Ground plane at the wheels, walls at street width | **Keep. The most useful one.** Even a ground plane alone fixes sills and lower doors |
| Occlusion on reflections | Arches, gaps, under bumpers, the next car | **Keep.** Small and cheap |
| Shadow under the car | The same. It is also what the sills mirror | Keep, and put it in the reflection: below the crease darken what is mirrored near the car |
| Flakes low | The same | Keep |
| Neutral tone mapping | Would change the whole game's look | His call. Cheaper: check that reds and blues hold their hue in sun |
| High environment strength (2.6 there) | The sky is already bright | **Drop.** Our 1.35 on paint and 2.5 on glass (our code) stand in for missing contrast. Take them out once the picture mirrored is right |
| Floor mirror | Wet roads only | Already its own matter |

---

## 5. Photographs

Linked, not copied. "Full" means it was opened at page size. "Small" means only its thumbnail was seen.

| Shows | Link | Seen |
|---|---|---|
| The best single one: blue door, sky dark blue above the crease, sunlit ground tan below, with shadows | [Blue Deluxe](https://commons.wikimedia.org/wiki/File:Blue_Deluxe_(2512997853).jpg) | Full |
| Clouds sharp in dark blue paint | [Afternoon Sky Over Waverly](https://commons.wikimedia.org/wiki/File:Afternoon_Sky_Over_Waverly_(2900214312).jpg) | Small |
| A roof at a very low angle: nearly a perfect mirror | [Bank of pink clouds](https://commons.wikimedia.org/wiki/File:Bank_of_pink_clouds_reflected_in_the_roof_of_a_blue_car.jpg) | Small |
| Branches in a red boot lid: sharp, over strong colour | [Red Sky](https://commons.wikimedia.org/wiki/File:2016_366_3_Red_Sky_(23531025444).jpg) | Small |
| Silver: a ribbed wall faint in the door | [Honda Civic, front left](https://commons.wikimedia.org/wiki/File:2008-08-14_Honda_Civic_Ex_front_left.jpg) | Small |
| Dark grey bonnet under cloud: no colour, all sky | [BMW G42](https://commons.wikimedia.org/wiki/File:2023-02_BMW_G42_w_logo-50-years-M.jpg) | Small |
| Modern metallic blue, soft glow and sharp sky | [BMW 330i rear](https://commons.wikimedia.org/wiki/File:2019_BMW_330i_M_Sport_Rear_crop.jpg) | Small |
| 157 more | [Reflections on automobiles](https://commons.wikimedia.org/wiki/Category:Reflections_on_automobiles) | Part |
| Laterite on a taxi | [Taxi Ghana 9](https://commons.wikimedia.org/wiki/File:Taxi_Ghana_9.jpg) | Full |
| Red earth thrown along a white pickup | [VW Amarok](https://commons.wikimedia.org/wiki/File:2012_VW_Amarok_Highline_-_Car_Review_(7821014136).jpg) | Small |
| A whole bonnet under dust | [Drawn-on dirty car](https://commons.wikimedia.org/wiki/File:Crude_drawing_on_dirty_car_(41157655064).jpg) | Small |
| Road dirt on a tail | [Lada 4x4, rear](https://commons.wikimedia.org/wiki/File:2015_Lada_4X4_Urban_212140_rear.jpg) | Small |
| More dirt, more rust | [Dirty](https://commons.wikimedia.org/wiki/Category:Dirty_automobiles), [rusty](https://commons.wikimedia.org/wiki/Category:Rusty_automobiles) | Part |
| A white Corolla rusting at every edge | [1977-79 Corolla](https://commons.wikimedia.org/wiki/File:1977-79_Toyota_Corolla_in_an_appaling_%22roadworthy%22_condition_(10274398094).jpg) | Small |
| Burnt cars | see section 2.5 | One full |
| Taxis and trotros | [Taxis in Ghana](https://commons.wikimedia.org/wiki/Category:Taxis_in_Ghana), and section 2.6 | Small |
| Varnish failing | [Autogeek gallery](https://www.autogeekonline.net/forum/how-to-articles-by-mike-phillips/19985-clearcoat-failure-photo-gallery-archive.html) | Text only |

Not found as free photographs: orange peel, swirls, matte wraps, and peeling varnish close up.

---

## 6. Starting values

Colours are linear, not sRGB. Roughness is three's. "Coat" is the varnish. All need tuning in a playground beside a photograph.

| Finish | Base colour | Metal | Roughness | Coat | Coat roughness | Flakes | From |
|---|---|---|---|---|---|---|---|
| Solid, new | 0.02 to 0.80 (black 0.01 to 0.02, white 0.75) | 0 | 0.5, with the base's own shine at 0 | 1 | 0.02 to 0.05 | 0 | Filament for the 0 shine; coat from three's car (0.03) and the gloss table; colours mine |
| Metallic, new | 0.15 to 0.70, tinted (graphite 0.15, silver 0.55) | 1 | 0.40 (0.35 to 0.5) | 1 | 0.03 | 0.08 to 0.15; sun only | Roughness from NIST, own arithmetic; three 0.5, CarConcept 0.25 to 0.3; flakes PlayCanvas 0.08, three 0.15 |
| Pearl | 0.50 to 0.80 | 0.3 to 1 | 0.35 | 1 | 0.03 | 0.05 | CarConcept (metal 1, 0.35, 0.05, iridescence 0.8, index 1.2, 820 to 920 nm); coat and the low metal mine |
| Matte or satin | As solid or metallic | 0 or 1 | 0.5 | 1 | satin 0.15 to 0.20, matte 0.25 to 0.33 | 0 to 0.05 | Gloss 12 to 65 (BASF, unverified) through own arithmetic |
| Tired varnish, 5 to 10 years | As new | As new | As new | 1 | 0.07 to 0.13 | As new | JCT 2008 through own arithmetic |
| Old, faded, varnish gone | New colour divided by its darkening: dark channels × 2.2 to 2.4, bright × 1.3; red towards 0.45, 0.16, 0.14 | 0 to 0.3 | 0.6 to 0.8 | 0 to 0.3, in patches | 0.15 to 0.35 | 0 | Darkening from OpenPBR, own arithmetic; the rest mine |
| Primer | Grey 0.20 to 0.40, or red oxide 0.20, 0.05, 0.03 | 0 | 0.8 | 0 | | 0 | Mine |
| Rusted steel | Fresh 0.35, 0.12, 0.03; old 0.12, 0.05, 0.03 | 0 | 0.9 | 0 | | 0 | Mine, by eye from the photos |
| Burnt steel, bare | 0.25 to 0.50, slightly blue | 0 to 0.3 | 0.75 | 0 | | 0 | Mine, from photo 5226168 |
| Soot | 0.02 | 0 | 0.9 | 0 | | 0 | physicallybased, charcoal |
| Chrome | 0.654, 0.685, 0.701 | 1 | 0.03 to 0.05 | 0 | | 0 | Colour physicallybased; roughness mine, as CarConcept's rim (0.049) |
| Brushed or painted alloy | 0.916, 0.923, 0.924, or silver paint near 0.55 | 1 | 0.30 | 0, or 1 when lacquered | 0.05 | 0 | physicallybased; PlayCanvas 0.3; anisotropy 0.5 mine |
| Tyre rubber | 0.023; dusty 0.10 to 0.15, brownish | 0 | 0.7; side wall 0.5 | 0 | | 0 | physicallybased; CarConcept 0.4 and 0.6; dusty mine |
| Glass | Tint 0.02 to 0.05, 35% cover | 0 | 0 to 0.02 | 0 | | 0 | Index 1.52 physicallybased (4.3%); cover PlayCanvas |
| Dust on top | 0.45, 0.37, 0.25; laterite 0.30, 0.10, 0.04 | 0 | 0.95 | Takes the coat away by its cover | | 0 | Near physicallybased's sand; the rest mine |

---

## 7. What it says for our shader

In the order of likely effect. Costs are judgements (mine), not measured.

1. **Ground-plane and street-wall correction of the live cube**, with the car's own shadow in what the sills mirror. A few
   multiplies a pixel, no new texture read.
2. **Base shine refit under the varnish** (Filament's line, in section 3.1). Free: solid paint simply has no base shine, so a lookup
   can even be dropped.
3. **Occlusion on reflections**: one value a vertex or a small baked map a model.
4. **Take the 1.35 and 2.5 boosts out**, after 1 to 3. Add the small Fresnel repair of section 1.6.
5. **Dust as a cover by angle**, over paint and glass alike. One `exp` and one mask.
6. **Metallic as full metal**, roughness about 0.4, sparkle from sunlight only, fewer and smaller points.
7. **Age as one number** that moves varnish roughness 0.03 to 0.13, then removes varnish in patches on top faces, with the colour
   lifting by the darkening formula.
8. **Orange peel** last, small, near only.

Point 2 has a side effect to watch: without the false haze, dark cars get darker. That is right, but it shows at once if the
mirrored picture is empty. Do 1 first, or both together.

---

## 8. Not verified, or not found

- Dust: no measured colour of Accra's dust, no gloss loss of paint under dust, no source for rain runs.
- Rust on the Ghanaian coast; the mean age of Ghana's cars.
- Soot on ground and walls, tyre cord, sagged springs: photographs or common knowledge only.
- The distance at which sparkle stops being seen.
- The gloss of a new car in numbers. 85 to 95 at 20° is often said; no good source was opened.
- Most of the soiling papers, LBNL's reflectances, BASF's matte range and the swirl and water spot pages: search text only.
- Did not open: [Günther 2005](https://www.sci.utah.edu/~wald/Publications/2005/CarPaint/carpaint.pdf) and
  [Rump 2008](https://diglib.eg.org/handle/10.2312/CGF.v27i2pp527-536) in full (abstracts only), Unreal's older car paint page and blog,
  Shadertoy.
- The weathering numbers in section 2.3 come from text recognition of a scanned chart.
- The gloss to roughness table is a simulation with an ideal GGX surface. Real varnish has a sharper core and a longer tail.
- All 108 links were tried by script on 1 January 2027. 97 answered. Seven refused the script (403), Loughborough gave no clear
  answer, Warwick timed out. BASF's matte page and Ward's letter gave "not found".
- Starting values marked "mine" have only been judged by eye from photographs on a screen.
