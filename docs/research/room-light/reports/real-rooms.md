# Real rooms: what to check a path-traced room against
Taken 27 Dec 2026. Each claim links the page that says it. **sum** = calculated here. **unverified** = not read at the source (a search extract, or common knowledge). E = light arriving (lux); L = brightness seen (cd/m2) = E x reflectance / pi.
## 1. The answer first
- **A lamp hung below the ceiling lights it directly; a lamp set into it cannot.** With a recessed fitting, all the ceiling's light has bounced. In a 4 x 5 x 2.8 m room (70/50/20) the ceiling gets, on average, about 1.0 to 1.3 times the floor's light from a hung bulb, 1.1 from a bare tube, 0.6 from a surface dome and 0.27 from a recessed fitting (sum, section 2).
- **Dark finishes kill the bounce.** From white walls to bare block, ply and earth, the bounced light drops from 17 to 3 lux for the same 800 lm bulb (sum).
- **Colour is strongest where no direct light lands.** Under a hung bulb with blue walls the white ceiling averages only mildly blue; in its corners it is strongly blue (sum, section 2).
- **Ghanaian evenings are dim**: middle value at the eye about 10 lux between 19:00 and 22:00 (sum from open data, section 5).
## 2. Worked sum: 4 x 5 x 2.8 m, empty, closed, matt
Method: a radiosity solve (1,432 patches, form factors normalised) written for this report. Checked against CIE 171 case 5.8 it gave 11.6 / 44.8 / 104.4 / 243.6 / 417.6 lux where the reference is 11.6 / 44.6 / 104 / 243 / 417 (section 6). The direct light on the ceiling also matches the solid-angle formula (16.8 lux).

**By hand first (Sumpner's sphere formula).** Bounced light everywhere = (first-reflected lumens) / (S x (1 - R)). S = 2 x (20 + 11.2 + 14) = 90.4 m2. R is the area-weighted reflectance.

| Finish (ceiling / walls / floor) | R | Hung bulb, 800 lm: formula | full solve |
|---|---|---|---|
| White 80/80/20 | 0.67 | 19 lx | 17 lx |
| Standard 70/50/20 | 0.48 | 9 lx | 9 lx |
| Mid paint 70/35/20 | 0.43 | 7 lx | 7 lx |
| Block, ply, earth 30/25/10 | 0.23 | 3 lx | 3 lx |

The formula has the same form as the flux balance in [EnergyPlus's split-flux page](https://bigladdersoftware.com/epx/docs/9-0/engineering-reference/daylight-factor-calculation.html): Er = first-reflected flux / (A(1 - rho)). That page treats the room as an integrating sphere and warns that rooms deeper than three times their height break it.

**Full solve, one 800 lm lamp** (average lux, darkest to brightest patch in brackets; L in cd/m2):

| Lamp | Finish | Floor | Ceiling | Walls | E ceiling/floor | L ceiling / wall / floor |
|---|---|---|---|---|---|---|
| Bulb shining all round, 0.4 m below ceiling | White | 27 (18-36) | 32 (15-305) | 23 | 1.15 | 8.0 / 5.9 / 1.8 |
| | Standard | 17 (10-26) | 23 (6-298) | 15 | 1.34 | 5.2 / 2.4 / 1.1 |
| | Mid paint | 15 (8-23) | 21 (4-296) | 13 | 1.41 | 4.7 / 1.5 / 1.0 |
| | Block, ply, earth | 10 (5-16) | 19 (2-293) | 9 | 1.91 | 1.8 / 0.8 / 0.3 |
| LED bulb, base up, weak light upward (assumed shape) | White | 28 | 26 (17-64) | 25 | 0.94 | 6.7 / 6.3 / 1.8 |
| | Standard | 18 | 18 (7-56) | 16 | 1.00 | 3.9 / 2.6 / 1.1 |
| Surface dome, nearly all light down and out | White | 28 | 20 (15-28) | 27 | 0.72 | 5.2 / 6.8 / 1.8 |
| | Standard | 18 | 11 (7-19) | 18 | 0.62 | 2.4 / 2.9 / 1.1 |
| Recessed, cosine shape | White | 33 | 14 (10-15) | 22 | 0.41 | 3.5 / 5.5 / 2.1 |
| | Standard | 24 | 7 (4-7) | 15 | 0.27 | 1.4 / 2.4 / 1.5 |
| | Block, ply, earth | 20 | 2 (1-3) | 11 | 0.12 | 0.2 / 0.9 / 0.6 |

**Full solve, one 36 W tube on a bare batten**, 2,850 lm leaving the fitting. A 36 W T8 is rated [90 lm/W](https://www.signify.com/en-pk/prof/conventional-lamps-and-tubes/fluorescent-lamps-and-starters/tl-d/philips-tl-d-lifemax-super-80/927982284053_EU/product), so about 3,240 lm (sum); a bare batten lets out about 88% (unverified, search extract).

| Finish | Floor | Ceiling | Walls | E ceiling/floor | L ceiling / wall / floor |
|---|---|---|---|---|---|
| White | 101 (66-135) | 100 (45-977) | 83 (52-149) | 0.99 | 25.5 / 21.0 / 6.4 |
| Standard | 66 (36-98) | 71 (19-951) | 54 (27-118) | 1.08 | 15.8 / 8.7 / 4.2 |
| Mid paint | 57 (29-89) | 63 (12-944) | 48 (20-111) | 1.11 | 14.1 / 5.3 / 3.6 |
| Block, ply, earth | 41 (20-66) | 55 (5-936) | 36 (11-96) | 1.35 | 5.3 / 2.8 / 1.3 |

- **The glow round the bulb** (sum, direct light only, 0.4 m below the ceiling): 398 lux right above, 243 at 0.25 m, 97 at 0.5 m, 20 at 1 m, 3 at 2 m. At a 0.1 m drop the patch is far hotter and smaller: 326 at 0.25 m, 6 at 1 m. The drop sets the size of the glow.
- **Colour carried to a white ceiling** (sum, all-round bulb, white 0.80 ceiling, floor 0.20; brightest channel = 1):

| Walls (linear RGB, assumed) | Bounced light only | Whole ceiling, average | Ceiling's darkest corner |
|---|---|---|---|
| Blue .18 .38 .60 | .28 .56 1 | .75 .85 1 | .31 .55 1 |
| Green .25 .50 .28 | .47 1 .53 | .85 1 .86 | .50 1 .54 |
| Pink .75 .42 .45 | 1 .43 .47 | 1 .75 .77 | 1 .41 .45 |
| Cream .80 .72 .50 | 1 .82 .47 | 1 .92 .75 | 1 .80 .44 |

- Furniture, open doors, louvres, dust and lamp ageing all lower these figures; none is in the sum.
## 3. Standards
- EN 12464-1:2021 now lists wall and ceiling light in its tables. Fagerhult gives the usual ranges as [30 to 100 lx on ceilings and 50 to 150 lx on walls](https://www.fagerhult.com/knowledge/light-planning/en-12464-1/lighting-of-indoor-workplaces/standard-en-12464-1-in-brief/), with 500 lx for a normal office task. The standard itself is sold and was not read.
- So the standard's office ceiling to task ratio is at most about 0.2 (sum, 100/500). [Helvar](https://helvar.com/wp-content/uploads/2021/05/Helvar_New_Norm_Whitepaper.pdf) says 100 lx on the ceiling is hard to reach with only direct light at the 500 lx minimum. This agrees with the 0.27 for a recessed fitting above.
- Reflectance now goes [up to 90% for ceilings and 60% for floors](https://www.cibsejournal.com/technical/work-light-balance-key-changes-to-workplace-lighting-guidance/). The usual design set is [0.7 / 0.5 / 0.2](https://decrolux.com.au/learning-centre/2018/approximate-reflectance-values-of-typical-building-finishes).
- **Lumen method**: E = lumens x number x maintenance x utilisation / area; room index K = LW / ((L+W) x Hm) ([Cooper guide, UCL copy](https://intranet.ee.ucl.ac.uk/facilities/teaching-lab/lighting.pdf)). That guide's sample fitting (72% output, almost none upward) has a utilisation factor at 70/50/20 of 0.42 at K 0.75, 0.50 at K 1.0 and 0.64 at K 2.0.
- Our room, lamp 2.4 m over the floor: K = 0.93. The solve gives a factor of 0.43 for the hung bulb, 0.46 for the tube and 0.61 for a recessed fitting without losses (sum). x 0.72 output that is 0.44, against about 0.47 read from the guide's table: close.
- Measured ceiling to floor ratios in real rooms, surface against recessed: none found. The ratios here are sums.
## 4. Reflectance of the materials
"Measured" rows from LUMA are sums here from its measured spectra ([London library, 74 samples](https://zenodo.org/records/4263842)), weighted by the eye's curve. R G B are plain averages over 600-680, 510-580 and 430-490 nm. They are London samples, not Ghanaian.

| Surface | Value | Source |
|---|---|---|
| White paint | 0.75-0.85 | [table](https://www.engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html); 0.80 on plasterboard, 0.60 on rough concrete [table](https://decrolux.com.au/learning-centre/2018/approximate-reflectance-values-of-typical-building-finishes) |
| Cream, magnolia | 0.77 | [Crown BS 08 B 15](https://professional.crownpaints.com/colour/swatch/bs-08-b-15/); stronger cream [BS 10 C 31](https://professional.crownpaints.com/colour/swatch/bs-10-c-31/) 0.77 |
| Blue paint | pale 0.80, mid 0.60, stronger 0.41 | Crown [18 C 31](https://professional.crownpaints.com/colour/swatch/bs-18-c-31/), [20 C 33](https://professional.crownpaints.com/colour/swatch/bs-20-c-33/), [18 C 35](https://professional.crownpaints.com/colour/swatch/bs-18-c-35/) |
| Green paint | pale 0.76, mid 0.43, strong 0.33 | Crown [14 C 31](https://professional.crownpaints.com/colour/swatch/bs-14-c-31/), [14 C 35](https://professional.crownpaints.com/colour/swatch/bs-14-c-35/), [14 E 51](https://professional.crownpaints.com/colour/swatch/bs-14-e-51/) |
| Pink paint | 0.57 | Crown [04 C 33](https://professional.crownpaints.com/colour/swatch/bs-04-c-33/) |
| Dark blue, green or red paint | 0.15-0.20 | [table](https://www.engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html) |
| Cement render, raw | 0.24-0.33; e.g. grey R.26 G.24 B.20, ochre-grey R.30 G.25 B.17 | LUMA C001, C003, C005, measured |
| Concrete (block, floor) | 0.19-0.38; rough grey 0.21 | LUMA C002, C004, C006, C008, measured; rough 0.20-0.30 [table](https://www.engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html) |
| Red clay brick | 0.15-0.27; R.27 G.12 B.09 to R.42 G.23 B.16 | LUMA B004, B008, B013, measured |
| Terrazzo-look tile | light stone 0.38, dark stone 0.16 | [Johnson Tiles](https://www.johnson-tiles.com/media/filer_public/60/7b/607b0f71-8967-41ac-be4b-c1069f0d2279/terrazzo_-_range_overview_bookletdownload.pdf), maker's own tests; real poured terrazzo not found |
| White wall tile | 0.80 | [table](https://decrolux.com.au/learning-centre/2018/approximate-reflectance-values-of-typical-building-finishes); red floor tile 0.10, same page |
| Plywood, rough | 0.25-0.40 | [table](https://www.engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html) |
| Wood | light 0.30-0.60, dark 0.10-0.15 | [DIAL](https://evo.support-en.dial.de/support/solutions/articles/9000078322-reflection-); use for varnished T&G |
| White PVC or painted T&G ceiling | about 0.75 | unverified; taken as white paint. LUMA's light grey PVC sheet measures 0.47 |
| New galvanised sheet | 0.71 | [Parker](https://basc.pnnl.gov/sites/default/files/resource/ParkerD21-6.pdf), measured but over the whole sun spectrum, not the eye's; it is also partly mirror-like |
| Rusty sheet | about 0.10-0.16 | unverified (quoted from memory of Oke's table; no page found) |
| Thatch | about 0.15-0.20 | unverified, same |
| Red earth | dry soil 0.22-0.34, dark wet 0.07-0.14 | [table](https://www.engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html), soil in general, solar; laterite's own figure not found |
## 5. Light levels
- **Kumasi, measured**: 15 young adults wore light loggers for a week ([paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC12521892/), [open data](https://github.com/MeLiDosProject/AkuffoEtAl_Dataset_2025)). From the file's LIGHT column, taken to be lux, at the glasses, readings of 1 lux or more (sum): 19:00 middle 9.8 (half lie between 4 and 22), 20:00 8.7, 21:00 9.9, 22:00 8.1. Midday 80 (20 to 250). It is light at the eye, in and out of doors, not on a table.
- That fits the sums above: 8 to 28 lux on walls and floor from one 800 lm bulb.
- **Kenya, night stalls**: [near zero to 150 lux; users called about 2 lux the least they accept](https://eta-publications.lbl.gov/publications/illumination-survey-techniques-situ). A very small sample, as its authors say.
- **Kerosene still in use** (older data): [19.9% of urban and 75.6% of rural Ghanaians lit with it](https://ideas.repec.org/a/eee/renene/v46y2012icp282-288.html) (published 2012). Such flames give about 1 to 5 lux (unverified, search extract).
- **Tamale classrooms by day**, breeze-block windows, 19 rooms: [lowest average 89.9 lux with doors shut at 7:00; 40% of cases at 300-500 lux](https://www.slideshare.net/theijes/illuminance-performance-of-design-block-windows-in-public-basic-schools-in-tamale-metropolis-ghana).
- **Another classroom study** measured averages of [54, 148 and 140 lux](https://public-pages-files-2025.frontiersin.org/journals/built-environment/articles/10.3389/fbuil.2025.1741763/xml), good by the windows and poor in the middle.
- Daylight factor in Ghanaian homes: no measured figure found.
## 6. Test scenes with exact numbers
**CIE 171, case 5.8** (bounces only). Cube 4 x 4 x 4 m, all surfaces matt and the same grey, all-round point lamp of 10,000 lm at the centre. Average bounced lux, from [NVIDIA's Iray report](https://developer.nvidia.com/sites/default/files/akamai/designworks/docs/Validation%20of%20NVIDIA's%20Iray%20against%20CIE%20171_20160217.pdf), p. 25:

| Reflectance | 0.05 | 0.10 | 0.20 | 0.30 | 0.40 | 0.50 | 0.60 | 0.70 | 0.80 | 0.90 | 0.95 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Lux | 5.48 | 11.6 | 26.0 | 44.6 | 69.4 | 104 | 156 | 243 | 417 | 937 | 1979 |

- Formula: E = (10000 / 96) x rho / (1 - rho). Direct average is 104.2 (sum); Iray measured 105.2.
- **Bounces needed**: [a Radiance thesis](https://content.gitbook.com/content/fKJnzF2TwHA3APPbiCpF/blobs/bxotm0zgXgVtLVOBOx7w/CIE171_Testing.pdf) used 7 at 0.50, 13 at 0.70 and 21 at 0.80 to stay within about 1%.
- Compare the average only: [Ashdown](https://revittricks.blogspot.com/2016/10/all-things-lighting-relevance-in.html) notes the reference comes from a sphere, so a cube's corners fall well below it and its face centres above.

**Cornell box** ([Cornell data](https://bowers.cornell.edu/computer-graphics/data), [older copy](https://www.graphicon.ru/oldgr/courses/cg_el99/c_box/data.htm)). Units mm; all surfaces matt.
- Floor 552.8 x 559.2 (549.6 at the back); height 548.8; ceiling 556.0 wide. Light x 213-343, z 227-332, at y 548.8 (130 x 105).
- Light: reflectance 0.78; emission 0 / 8.0 / 15.6 / 18.4 at 400 / 500 / 600 / 700 nm. Camera at 278, 273, -800 looking along +z; focal length 0.035, film 0.025 x 0.025.
- Left wall red, right wall green, the rest white. The full 4 nm tables and both blocks are on the page.

| nm | 450* | 500 | 548 | 600 | 648 | 700 |
|---|---|---|---|---|---|---|
| White | .739 | .747 | .748 | .740 | .729 | .737 |
| Green | .096 | .285 | .406 | .160 | .117 | .159 |
| Red | .061 | .058 | .061 | .287 | .612 | .642 |

*the page's 448 nm row. The light sits level with the ceiling, so the ceiling gets bounced light only: the right test for a recessed fitting.
## 7. Photographs, each opened and looked at
All on Wikimedia Commons. Cameras set their own exposure, and several shots use flash, so these show patterns, not levels.

| Picture | Licence | What can be seen |
|---|---|---|
| [Shop front at night, Accra suburb](https://commons.wikimedia.org/wiki/File:Shop_front_in_an_Accra_suburb_at_night.jpg) | CC BY-SA 4.0 | The best night one. Lamp and ceiling hidden. Green back wall and shelves evenly lit; light spills on the step and a person's edge, then falls to black within about 2 m. A small bright patch on the underside of the metal roof |
| [Hall with recessed lights, 2021](https://commons.wikimedia.org/wiki/File:Young_Entrepreneurs_Summit_1.jpg) | CC BY-SA 4.0 | Ceiling clearly greyer than the white walls, with no glow round the fittings; the dropped part is darker still. The one spot with a lit cove is bright |
| [Kitchen in raw render](https://commons.wikimedia.org/wiki/File:Kitchen_00231.jpg) | CC BY-SA 4.0 | Day, one window. The wall beside it is mid grey, the window's own wall near black, corners black. How little raw render bounces |
| [Living room, Accra](https://commons.wikimedia.org/wiki/File:A_standard_living_room_in_Accra.jpg) | CC BY-SA 4.0 | Day. Cream walls, strip ceiling, one bare bulb on a short cord (off), glossy grey tile. Even light, soft corners |
| [Two-bed room](https://commons.wikimedia.org/wiki/File:2_beds_one_room.jpg) | CC BY-SA 4.0 | Day. White-cream strip ceiling, warmer than white from the walls; window mirrored in the floor tile |
| [Church, Akosombo](https://commons.wikimedia.org/wiki/File:St._Barbara_Church_-_Akosombo_(Interior).JPG) | CC BY 3.0 | Day. Turquoise walls, cream boarded ceiling that stays cream near the ridge |
| [Church, Saltpond](https://commons.wikimedia.org/wiki/File:Interior_view_of_the_of_St.John_the_Baptist_Catholic_church,_Saltpond.jpg) | CC BY-SA 4.0 | Day. Dark varnished ceiling much darker than the cream walls; the white painted apse glows |
| [Lounge with red blind](https://commons.wikimedia.org/wiki/File:VIP_lounge_2.jpg) | CC BY-SA 4.0 | Day. Red light on the white tables and tile near the blind |
| [Open-sided restaurant, East Legon](https://commons.wikimedia.org/wiki/File:Food_Garage,_Ayawaso_West_(P1100518).jpg) | CC BY-SA 4.0 | Day. Underside of the metal roof mid grey, lit from the floor and the open sides; string bulbs |
## 8. Numbers to use
1. **First test**: CIE 5.8 at 0.50 and 0.80. Pass within 2% of 104 and 417 lux.
2. **Room test**: 4 x 5 x 2.8 m, 70/50/20, all-round 800 lm bulb 0.4 m down. Floor 17, ceiling 23, walls 15 lux; bounced share 9 lux. Within 10%.
3. **Ceiling / floor light, 70/50/20**: hung bulb 1.0-1.3, tube on batten 1.1, dome 0.6, recessed 0.27.
4. **Reflectance**: white paint 0.80, cream 0.77, mid blue 0.60, mid green 0.43, pink 0.57, render 0.25, concrete floor 0.25, ply 0.30, dark wood 0.12, light terrazzo 0.38, new sheet 0.70, rusty sheet 0.13 and thatch 0.17 (both unverified), dry red earth 0.25.
5. **Lamps**: bulb 800 lm; 36 W tube about 3,240 lm bare, 2,850 out of a batten.
6. **Evening exposure**: set it for rooms of 5 to 25 lux; a tube-lit white shop is about 100.
7. **Bounces**: about 7 for painted rooms, 13 or more for all-white ones, or carry the light over from frame to frame.
## 9. Could not be found
- Measured ceiling to floor ratios in real rooms for surface against recessed fittings.
- Lux in Ghanaian homes, shops, chop bars or markets at night, on a surface; daylight factor in Ghanaian homes. Studies of Kumasi hostels and Abuja housing exist but their files refused to open.
- Eye-weighted reflectance for thatch, rusty sheet, laterite, poured terrazzo and PVC ceilings. A phone photo beside a grey card in Accra would settle these.
- A free photograph of a Ghanaian home, chop bar or church at night with the lit bulb and the ceiling both in view. Commons search was overloaded and only its categories were gone through; Flickr and Geograph were not searched. Kobina's own photos would be the best reference.
- The text of EN 12464-1 and of CIE 171 (both sold); their numbers here come from the pages linked.
