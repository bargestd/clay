# The jewellery: the drive's pieces, worn at places on the body

28 Nov 2026. Kobina asked for this: *"let's add jewellery c tab to wardrobe d tab. there are some in
'/Volumes/Arx 1T/clothing/Accesories'"*.

The Wardrobe tab now has a fourth view, **Jewellery**, beside Outfit, Make and Import. It lists the places on the body
and the pieces each place can take. A piece is worn as made: it is rigid, placed at its place on the body as baked, and
carried by its bone in a pose.

The pictures are in `jewellery/`:

- `pieces-1.png` to `pieces-4.png`: each piece as imported, in its place's frame;
- `hands.png`: the rings on all five fingers and the tennis bracelet, on the adult women's and men's bodies, the teen and
  the child; the back of the hand, the side, the palm, and the right hand's mirror;
- `ears.png`: each earring, stud and piercing at the lobe and the upper ear, from the side and the front;
- `face.png`: the nostril, septum, brow, lip and navel piercings;
- `chains.png`: each chain round the neck of the adult women's and men's bodies and the teen, from the front and the side.

## 1. What was imported

There are 42 pieces from seven packs in `/Volumes/Arx 1T/clothing/Accesories`
(`tools/human/wardrobe/jewellery/sources.json`). All are licensed as bought.

| Pack | Pieces | Kind |
|---|---|---|
| Delicate rings for woman - classic pack | 7 | rings |
| Pack of rings - Jewellery - by smakologg | 5 | rings |
| Rings Pack | 4 | rings, with their maps |
| Cushion Diamond Jewelry Pack | 4 | 2 rings, a tennis bracelet, studs |
| Earrings Pack - Low Poly Fashion Accessories | 5 | earrings, with their maps |
| Piercings | 5 | a bead ring, a horseshoe, a barbell, a J-curve, a gem stud |
| Rappers Chains Jewelry Cuban Link - low poly pack | 12 | chains |

The bucket hat and the sunglasses in the same folder are not jewellery: they belong to the Outfit's Head and Face slots.

**The models are not reshaped.** `import.mjs` does five things to each piece:

- it cuts the piece out of its pack (a pack holds many pieces side by side);
- it converts the units to metres;
- it turns the piece into its place's frame:
  - a ring or a bracelet: its hole along +y, its top (its stone) at +z, its origin at the hole's middle;
  - an earring or a piercing: +z out of the skin, +y up, its origin where it goes through (a stud's back, where it sits
    on the skin);
  - a chain: +y up, +z forward, its loop scaled to 0.5 m round;
- it makes the heaviest pieces lighter (meshoptimizer, a group at a time);
- it makes the packs' maps smaller (1024 px).

A piece's materials are *metal*, *stone* or *made*:

- metal and stone are drawn in the colours worn (yellow gold and diamond by default);
- made parts keep their own maps (the Rings Pack and the Earrings Pack).

The pack is `public/data/v1/npc/jewellery/`. It holds each piece's `piece.json`, `mesh.bin` and `thumb.png`, the maps,
and `index.json`. Its section in `ATTRIBUTION.md` lists every pack.

## 2. The places

There are 24 places (`jewel.ts` `PLACES`). Each is found again on every body, from the contract's sockets and
landmarks, the face's landmarks and the skin around them (`placeFrame`):

- **Ears**: each lobe, each upper ear (the helix). The frame comes from the ear's own vertices: their plane, its top
  rim, and the skin's thickness, found by rays through the ear.
- **Face**: each nostril, the septum, each brow, the lower lip.
- **Neck**: the middle of the neck's skin at its base. Its radius is measured: 46 mm on the adult women's body, 56 mm on
  the men's, 49 mm on the teen.
- **Wrists**, and **each hand's five fingers**: the ring's station on the finger, and the skin's radius there.
- **Body**: the navel.

A right side's frame is its left's mirror, so a pair is worn as mirror images.

How each piece is sized:

- a ring or a bracelet is sized to the skin it goes round: its hole to the finger's or wrist's radius, plus 0.4 mm of
  room for a ring and 2.5 mm for a bracelet;
- an earring or a piercing is worn at its own size;
- a chain is dropped round the neck until it rests on the shoulders and the chest (`chainRest`): it is tried tilted
  (0 to 24°) and slid forward and back, lowered until its links would go into the skin, and the lowest rest wins. It is
  sized to the wearer's neck first, and made bigger only when it will not go round. This takes about a second and a
  half a chain a body, so the editor finds it in a worker (`jewelleryRest.ts`) and keeps it for that body.

Each place is carried by one street bone in a pose:

- the head carries the ears and face;
- the chest carries the neck;
- each forearm carries its wrist;
- each finger's first bone carries its ring (the thumb's second);
- the spine carries the navel.

## 3. The Jewellery tab

`JewelleryPanel.tsx`:

- **The places**: listed by group, one row each, closed at first (as the Outfit's layers). A closed row says what is
  worn there.
- **An open row**: shows the pieces that go at that place, a picture each, by kind, and None.
- **A worn piece's settings**:
  - its metal and its stones, from swatches or any colour (a made piece is worn in its own colours);
  - its size over the fit;
  - its move in millimetres (along the finger for a ring; across, up and out elsewhere);
  - its turn in degrees;
  - "As fitted", which takes those three back.
- **Both sides** (on at first): sets a pair's places together. The right wears the left's mirror.
- **Take off all the jewellery**.

What is worn is kept in the DNA's `wardrobe` as one entry, `adam/jewellery`, with a list of
`{ place, piece, metal?, stone?, size?, at?, turn? }`:

- the outfit's own entries and the game's reading of them are not touched;
- the Outfit's changes keep it (`library.ts` `wardrobeOf`);
- each change is one undo step;
- a field's drag shows as it goes and is kept on release.

The editor draws the pieces in `jewellery.ts` (`PlacedJewellery`), beside the placed shoes. The stage tells it of each
pose drawn (`stage.ts` `posedWatchers`). The sandbox serves the pack (`tools/sandbox-server.mjs`).

## 4. Running it

```
node tools/human/wardrobe/jewellery/import.mjs [ids]
node tools/human/wardrobe/jewellery/look.mjs [hands,ears,face,chains]
```

The import needs the drive. `look.mjs` places each piece with the editor's own code, on the reference bodies at rest.

## 5. What is not done

- A chain is rigid: its back sits a little high on the neck, and it does not swing in a pose (the chest carries it).
- The navel bar shows slightly above the skin.
- A ring does not bend with its finger's middle joint. It is carried by the first bone only.
- A garment does not take a piece into account: a chain worn under a shirt may show through it.
- The piercings are offered at every age, as the clothes are.
