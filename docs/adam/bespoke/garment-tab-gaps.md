# The Garment tab: what is missing (25 Nov 2026)

Kobina asked for this list after looking at the Bespoke garments: "look at what is missing in the garment c tab and
list them out, thoroughly, customising garments based on where they're worn (top, down, long)".

The list was written from three sources:
- the tab's code (`GarmentPanel.tsx`, `MakePanel.tsx makeItems`, `WardrobePanel.tsx wornSections`);
- the block parameters (`bespoke/blocks.json`) and the part builder (`bespoke/parts.ts`);
- close-ups of the men's shirt, jeans, hoodie, zip jacket, polo, chino shorts and jersey shorts, rendered in Adam.

**Marks:** ✗ missing · ◐ there, but crude or wrong · ✓ there and fine.

## 0. What the tab has today

- **Garment** (Make in hand):
  - Shape: line, the block's choices (neck, sleeve, hem, cut, ease, …) and three length sliders.
  - Parts: a checkbox for each part, with at most one "style" select.
  - Cloth: a fabric drop-down (73 names, no pictures), a colour, the weave.
  - Drape and motion: stiffness or drape, Cloth in motion.
  - Save.
- **Outfit settings** (a worn garment): colours, print, cloth stiffness (tops only), tuck, and the rings (with the ring
  handles in the picture).
- **There are no handles in the picture** for anything a garment is *made* from: a collar, a pocket, a sleeve's width,
  a hem's length.

## 1. Every garment

| What | State | Notes |
| --- | --- | --- |
| Change the fabric of a worn garment | ✗ | Only Make has a fabric choice. The Outfit settings have none, so a garment from the Outfit list keeps its packed fabric. |
| Fabric picker you can see | ✗ | A plain drop-down of 73 names. There are no swatches, no grouping (cotton, denim, knit, wool, leather, …) and no search. |
| Fabric at real scale | ◐ | The tiles are the sources' scan sizes, not the size of the weave. The polo's piqué cells read about 8 mm (real: 1.5–2 mm). The denim's mottling reads at 10 cm. Fabric046–066 are 40 cm tiles of coarse cloth. |
| Fabric scale control | ✗ | No way to make the weave finer or coarser on a garment. |
| Topstitching at real scale | ◐ | The jeans' stitches read about 4 mm wide with 1 cm dashes (real: under 1 mm thread, 3 mm stitches). The atlas is 800 px a metre (1.25 mm a texel), so a thread cannot be drawn finer. This is the "blocky" look. |
| Thread colour, stitch length, single or double needle | ✗ | Only denim's gold is fixed in the code. |
| Seam lines in the right places | ◐ | The trousers show vertical seam grooves down the front of each leg. Jeans have only side seams and inseams. The shirt back has no yoke seam. |
| Smooth surface | ◐ | The editor level is 2.2 cm between points, so sleeves and collars show facets on their outline. |
| Buttons | ◐ | A dark ten-sided disc: no holes, no rim, no dish, one size for every garment. There is no button style, size, colour or count. |
| Trim colours (buttons, thread, zip, cords, rivets) | ✗ | The zones colour the cloth only. |
| Lining | ✗ | |
| Hem finish (single fold, double fold, rolled, raw, rib band, cuffed) | ◐ | Rib band exists on tops only. |

## 2. Tops (worn on the upper body)

### 2.1 Neck and collar

| What | State | Notes |
| --- | --- | --- |
| Collars as neck types | ✗ | Today the neck (crew, V, scoop, camp, one shoulder) and the collar (a separate part with a style) are separate. So a "crew neck with a point collar" is how a shirt is made, and nothing stops a scoop neck with a polo collar. |
| Necklines | ◐ | Crew, V, scoop and one shoulder exist. Missing: boat (bateau), square, sweetheart, halter, off-shoulder, cowl, keyhole, Henley, mock neck, turtleneck, funnel. |
| Neckline depth and width | ✗ | Fixed constants (`CAMP_DEPTH`, `SCOOP`, the V at 11 cm). |
| Neck binding / rib band | ✗ | A tee's crew neck has no rib band. The cut edge shows as a hem fold. |
| Shirt collars | ◐ | There are four (point, button-down, polo, mandarin), plus camp and blouse. All are flat slabs: the points are cardboard triangles, the leaf has a step at the shoulder, and the stand stops short of the placket. Missing types: semi-spread, spread, cutaway, club (round), tab, wing, Johnny, Peter Pan, sailor, shawl, notched lapel, peak lapel, stand-up (jacket), funnel. |
| Collar shape controls | ✗ | No point length, spread, stand height, leaf height, tie space, point roundness, roll, or lapel width and notch. Each one is a constant in `parts.ts`. |
| Collar joined to the placket | ✗ | The stand ends before the placket starts, leaving a gap and a notch. On a real shirt the stand's ends line up with the placket's edges, and the top button sits on the stand. |
| Collar thickness and roll | ◐ | 1.5 mm slabs with a hard rim. Real collars are interlined, about 3 mm, with a rounded fold where the leaf rolls over the stand. |

### 2.2 Front opening and closures

| What | State | Notes |
| --- | --- | --- |
| Placket type | ◐ | Full or short. Missing: French front (no placket), concealed (fly front), Henley, polo two- or three-button, wrap, double-breasted. |
| Placket width, button count, button spacing | ✗ | Hard-coded: 3.2 cm, by band. |
| Buttonholes | ✗ | None are drawn. |
| Which side laps over (men's left over right, women's right over left) | ✗ | |
| Zip | ◐ | A dark strip with a dark tab. It has no teeth or slider, and no zip type (coil, metal, vislon, invisible), length, or colour. |
| Zip storm flap, zip garage, chin guard | ✗ | |
| Snaps and press studs | ◐ | Onesie and cargo pockets only. |

### 2.3 Shoulders and sleeves

| What | State | Notes |
| --- | --- | --- |
| Sleeve length | ◐ | A slider, but nothing in the picture. |
| Sleeve width (bicep) and opening (hem or wrist) width | ✗ | Only the whole garment's ease, which is shared by the body and the sleeves. |
| Sleeve shape (straight, tapered, bell, bishop, puff, flared) | ✗ | |
| Shoulder construction (set-in, raglan, drop shoulder, dolman, cap) | ✗ | Only set-in. |
| Shoulder width / drop | ✗ | |
| Sleeve hem finish (plain hem, rolled cuff, rib cuff, shirt cuff) | ◐ | |

### 2.4 Cuffs

| What | State | Notes |
| --- | --- | --- |
| Shirt cuff | ◐ | A band the same width as the sleeve, so the sleeve does not narrow into it. There are no pleats where the sleeve meets the cuff, no sleeve placket (gauntlet), and no overlap. |
| Cuff types (barrel one- or two-button, French, convertible, mitred, rounded) | ✗ | |
| Cuff height and tightness | ✗ | |
| Rib cuff gathering the sleeve | ◐ | The rib is a band on a straight sleeve. |
| Turned-up / rolled sleeves | ✗ | |

### 2.5 Body, hem and back

| What | State | Notes |
| --- | --- | --- |
| Hem shape (straight, curved shirt-tail, split side hem, high-low, asymmetric) | ✗ | Only straight lengths. |
| Side slits / vents | ✗ | Tops have none. |
| Back yoke, box pleat, locker loop | ✗ | |
| Darts, princess seams | ✗ | |
| Chest pocket | ◐ | A flat rectangle. Missing: its shape (square, pointed, rounded), flap, pen slot, size, place, and one or two pockets. |
| Kangaroo pocket | ◐ | A flat trapezoid, with no openings at its sides. |
| Welt and zip pockets on jackets | ✗ | |
| Hood | ◐ | A thick polygonal roll. The drawcords are flat strips lying on the chest, with no eyelets and no ends. |
| Hood up | ✗ | |
| Epaulettes, tabs, sleeve tabs | ✗ | |

## 3. Bottoms (worn on the lower body)

### 3.1 Waist

| What | State | Notes |
| --- | --- | --- |
| Rise and waist height | ✓ | |
| Waistband height | ✗ | 4 cm (4.5 cm elastic), fixed. |
| Waistband closure (button, hook and bar, extension tab) | ◐ | One dark disc on the band. The band has no extension or overlap. |
| Paperbag, pleated, or yoga waistbands | ✗ | |
| Belt loops | ◐ | Flat strips floating 4.5 mm over the band with nothing at their ends. Real loops are tucked under at the top and bottom, bar-tacked, and stand off the band only in the middle. Their count, width and length cannot be changed. |
| Drawstring | ◐ | Two flat strips with square ends lying on the front, coming out of nothing. Real drawstrings are round cords from eyelets (or a buttonhole) in the band, ending in aglets or knots, and falling with gravity. |
| Belt | ✗ | |

### 3.2 Fly and front

| What | State | Notes |
| --- | --- | --- |
| Fly | ◐ | A straight-sided flap with a fixed J. Missing: zip or button fly, the J-stitch's curve and width, and which side it laps. |
| Front pockets | ◐ | The slant, jeans and side-seam pockets are narrow raised strips stuck on the cloth. A real pocket mouth is the front panel's own edge, with the pocket facing visible behind it. Missing: their depth and opening, rivets, and a coin pocket you can turn off. |
| Pleats (single, double) | ✗ | |

### 3.3 Back, sides and legs

| What | State | Notes |
| --- | --- | --- |
| Back pockets | ◐ | Flat rectangles. Missing: the pentagon patch shape, welt (jetted) pockets with a button, a flap, size and place, and decorative stitching. |
| Back yoke (jeans) and back darts (chinos) | ✗ | |
| Cargo pockets | ◐ | A flat patch with a flap. They have no bellows, and size and place cannot be changed. |
| Leg shape | ◐ | Slim, straight or wide. Missing: skinny, tapered, bootcut, flare, and the thigh, knee and hem widths separately. |
| Hem finish (plain, cuffed / turn-up, raw, split, elastic, rib) | ✗ | |
| Knee and hem width sliders | ✗ | |
| Side stripe (track pants) | ✗ | |

## 4. Long (full-length: dresses, long skirts, one-pieces)

| What | State | Notes |
| --- | --- | --- |
| Dress sleeves | ✗ | The dress block is sleeveless only. |
| Dress collars | ✗ | No shirt dress or collared dress. |
| Waist seam place (empire, natural, drop waist) | ✗ | Only the natural waist. |
| Skirt panels (gored, A-line, circle, mermaid, tiered) | ◐ | Flare only. |
| Pleats and gathers (knife, box, accordion, gathered) | ✗ | |
| Wrap front / wrap skirt | ✗ | |
| Hem shapes (handkerchief, high-low, asymmetric) | ✗ | |
| Slits | ✓ | |
| Zip and button closures on dresses | ◐ | The back zip is a dark strip. |
| Belt / sash / tie | ✗ | |
| Adult jumpsuit / overalls | ✗ | The one-piece is the toddler's only. |
| Coats (full-length outer layer: trench, overcoat) | ✗ | |
| Lining | ✗ | |

## 5. Editing in the picture (handles)

Today the only handles are the rings in the Outfit settings, which move, size and turn a fitted opening. None of a
garment's design can be shaped in the picture. These need handles:

- **Collar:** the point's tip (point length and spread), the stand's height at the front and the back, and the leaf's
  height at the back. A lapel's width and notch.
- **Neckline:** its depth at the front and the back, and its width at the shoulder.
- **Sleeve:** its end (length), and the width rings at the bicep and the opening.
- **Cuff:** its height.
- **Hem:** its height at the front, back and sides, and the curve of a shirt-tail.
- **Pockets:** each corner (size and place), and the mouth's curve on a jeans or slant pocket.
- **Placket:** its width and length. The buttons' spacing.
- **Waistband:** its height. The belt loops' places.
- **Legs:** the thigh, knee and hem widths.

## 6. Outfit settings (a worn garment from the Outfit list)

| What | State | Notes |
| --- | --- | --- |
| Fabric and fabric scale | ✗ | |
| Its parts (collar type, pockets on or off, cuff type) | ✗ | Only through "Edit in Make", which leaves the outfit. |
| Sleeve and leg lengths for this wearer | ◐ | Only through the rings' "Length %", which scales the whole garment. |
| Trim colours (buttons, thread, zip) | ✗ | |
