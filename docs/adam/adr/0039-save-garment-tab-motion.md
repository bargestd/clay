# ADR-0039: Saving a made garment to the Outfit list, the Garment tab, the cloth in motion

Status: accepted, 25 Nov 2026, after Kobina's notes on Bespoke's garments:
- #7: "draping: cloth physics preview or settings";
- #9: "how to save one I've made";
- #10: "you didn't make some to add to the outfits list" (his answer: "Both": his saves, and more of ours);
- #13: "a tab on the right when making or editing an outfit, for more control".

Reversible: Save is an endpoint of the sandbox's own server and a folder of recipes. The Garment tab is one entry in
the window's dock, and the motion is one option of the importer's preview.

## Decision

1. **Save packs the recipe as every recipe is packed.**
   - The Make section's (and the Garment tab's) **Save to the Outfit list** sends the recipe to the sandbox:
     `POST /__bespoke` in `tools/sandbox-server.mjs`.
   - The sandbox keeps it as `tools/human/bespoke/recipes/saved/saved-<line>-<name>.json` and runs
     `tools/human/bespoke/pack.mjs` on it. That is the same packer, on the line's reference, with the same QA and the
     same street levels as the repo's recipes. A save is never a lesser garment.
   - **Bands.** It is packed on its line's bands. An adult-only shape is packed for adults only (D4). The body in
     hand's band goes first.
   - **No waiting.** The sandbox answers at once. The section asks `GET /__bespoke?job=` every 4 s and reads the library
     again as each band lands. The garment is in the Outfit's lists for that band, on any body (a body outside its cut
     gets it made again from its recipe, ADR-0035).
   - **Outcome.** A band that fails its QA is left out, and the note says which band and why. A recipe with no band
     packed is removed.
   - **Saving again** under the same name replaces the earlier save. `GET /__bespoke` lists the saves; the Make
     section offers them first, marked "saved".
   - **Where it is kept.** `pack.mjs` reads `recipes/saved/` with `recipes/`, so a full re-pack packs the saves too.
     The saved recipe is a source file in this repo, and Kobina commits the ones he keeps. The packed files are under
     `public/data`, outside git, as every garment's are. Each pack writes its licence line in `ATTRIBUTION.md`, as every
     pack does.
2. **The Garment tab.**
   - A tab in the dock's right column, beside Body and Head, with its own icon. It follows the Wardrobe's view in hand
     (`garmentTab.ts`).
   - **In Make, with a garment in hand:** its controls, as `makeItems` and `saveItems` in `MakePanel.tsx` build them:
     the shape, the parts, the cloth (the fabric, the colour, the weave), the drape and motion, and the save. The tab
     is shown when a garment is taken in hand. The Make section keeps the start, the status, the save, the copy and
     taking it off.
   - **Otherwise:** one worn garment at a time, by default the one last put on. It shows:
     - what it is: its slot, its cut (and whether it is made again on this body), its QA and its source;
     - its fit's numbers on this body;
     - its colours, print, tuck and rings, with room (`wornSections`, as in the Outfit view);
     - for a Bespoke garment, **Edit in Make**, which takes its packed `recipe.json` in hand with the colour it is worn in.
   - Each worn garment in the Outfit view links to it.
   - The window's change is small: the tab's entry, its home group, its panel, and revealing it when asked
     (`HumanWindow.tsx`).
3. **The cloth in motion.**
   - The Garment tab's **Drape and motion** group has the hang's `drape` (how far it falls onto the body, ADR-0036).
   - **Cloth in motion** makes the garment's own correctives with the preview (`ImportOptions.own`). These are the
     packer's correctives:
     - a skirt's or a dress's cloth is draped by our XPBD solver at each key pose of the hips and knees (ADR-0034);
     - any garment is pushed off the body at each pose.
   - They are made on the wearer alone, without the band's figures or the game's clips, so they fit this body.
   - **Walk in it** plays the walk in the Anim mode. The garment stays worn and its cloth swings as made. The clip bar
     and the Anim tab have every other clip.
   - The drape is the physics, run ahead of time; the game does not simulate cloth (`live-cloth.md`).

## Consequences

- **Measured:**
  - A-line skirt with Cloth in motion: 48 poses draped (2,784 frames) in 10.9 s, then pushed out in 6.3 s. It was made
    and worn in 17.8 s against 4.5 s without. Each change with the switch on takes that long, and the switch says so.
  - A save of the men's crew tee on adult and teen took 32 s.
  - A save of the A-line skirt on teen and adult took 483 s: the street's five levels, a hang's own correctives on the
    editor and close levels draped on the band's figures and pushed out at the game's clips, up to three budget
    passes, then the QA.
- A hang's save takes minutes. That is why a save does not hold the section, and why the body in hand's band is
  packed first.
- The sandbox's server reads its plugin at start: a running dev server must be restarted to get `/__bespoke`.
