# ADR-0041: The Outfit's layers, the Garment tab's three views, a combobox with a search

Status: accepted, 25 Nov 2026. Kobina had asked to be walked through the editor's flow ("the user experience and flow
is so confusing"), and then gave his own:

> 1. I don't know what the fit compact tab (c tab) in the wardrobe dock tab (d tab) is for but move it to the garment
>    d tab (which should now have 3 c tabs outfit settings, fit and garment options)
>    1. the outfit settings tab is for outfit tab in wardrobe d tab and lists the settings for only the layers that
>       have a garment selected (in panel groups). also disabled if outfit tab is not active.
>    2. the garment tab is for the Make tab and disabled if make tab is not active.
> 2. outfit tab should now only list the layers (which should now be selectable when you click an part of a layer).
> 3. the outfit dropdown (select inputs in the outfit tab should now be changed to a combobox with search).
> 4. use the combobox for the make recipe dropdown as well.

Then: "put the combobox in clay". And after trying it: "make the outfit layers collapsible. all collapsed by default.
also when selected, remove the ugly thick left border. replace with something else" (decision 2, amended).

Reversible: these are views of the same state. The outfit, its undo steps and the Make section's recipe are unchanged.

## Decision

1. **The Wardrobe tab has three views: Outfit, Make, Import.**
   - The Fit moved to the Garment tab.
   - `garmentTab.ts`: `WardrobeTab` is `'outfit' | 'make' | 'import'`.

2. **The Outfit lists the layers alone.**
   - There is one row per layer, skin outwards: Base, Inner, Mid, Outer, Feet, Head, Face.
   - **Each row collapses** (amended the same day, Kobina: "make the outfit layers collapsible. all collapsed by
     default"). Every row starts closed. A closed row is one line: a chevron, the layer's name, and at the right what
     is worn on it ("Tee, crew neck (adult) · Jeans (adult)", or "nothing worn"), cut short with an ellipsis when it
     does not fit. A garment kept in the outfit but not worn at this age is named with "(not worn)". The head is a
     button (`aria-expanded`) that opens the row on its garments' comboboxes (a top and a bottom on a stacking slot).
     Which rows are open is kept in `garmentTab.ts` (`openLayers`, `toggleLayer`), so it lasts while the Wardrobe's
     views change.
   - A press or the focus anywhere on a row picks that layer (`pickLayer`): its head or a combobox. A press in a
     combobox's list does not pick it again: the list is in the body, and the focus in its box had picked the layer
     already. (It did, through React's portal, and the redraws it set off mid-press moved the list under the pointer;
     see "Also fixed".) Picking a layer shows the Garment tab on its Outfit settings, opens that layer's group, and
     scrolls to it. Picking and opening are apart: a press on a closed row's head picks it and opens it, a second
     press closes it and leaves it picked.
   - **The picked row** is tinted with the accent (9 % over the row's own colour), outlined in it at 60 %, and its
     name and chevron are in the accent's text colour. It had a 3 px accent bar down its left side, which Kobina
     called "the ugly thick left border".
   - Above the rows: the fit's status and the outfit's issues, with garments named by their names (a Bespoke one's id
     included now). Below them: "Take off everything".
   - **The base layer under 18 is unchanged.** Its row is the lock ("Base layer · always worn under 18"), with no
     combobox. No control can remove it (W12).
   - **Adults wear pants by default** (amended 26 Nov, Kobina: "the subjects should always by default wear pants/or
     leggings like boxer shorts. (I should be able to take it off and also should not render if completely
     covered …)"). They are the built-in layer's shorts without its vest (`baseLayer.ts` `PANTS`, `pantsField`): drawn
     by the stage on the body's own triangles, with a darker waistband, from a line 55 % of the way from the crotch
     to the waist down to mid-thigh. The Base row's head names them ("Pants · …"), and a **Pants** switch in its body
     takes them off and puts them back (one undo step). The DNA keeps only taking them off, as a `wardrobe` entry
     `{ id: "Adam/pants", worn: false }` with no slot, which `outfitOf` passes by (`library.ts` `pantsWorn`,
     `wardrobeOf`). None are worn under a base bottom (briefs, a bikini's), and "Take off everything" leaves them on.
     After each fit the stage casts a ray out from each of their triangles on the skin at rest against the garments
     (`rayHits`, about 5 to 17 ms): covered all round (all but 1 %, the crotch's looking down between the legs) they
     are not drawn; under shorts or trousers what shows below the hips is cut away (the boxers' legs past a pair of
     booty shorts), and what shows above them stays (the waistband over trousers worn low); and wherever the cloth is
     nearer the skin than their own surface (plus 3 mm) they are cut too, as they would show through it. The garments'
     hide masks could not decide this: they mark the skin that may go, not what is covered (852 triangles under loose
     trousers, 399 of the pants' 1,071 left out). The game's street meshes do not carry them yet.

3. **The Garment tab has three views: Outfit settings, Fit, Garment** (Clay's `CompactTabbedView`, its `disabled`
   tabs).
   - **Outfit settings** is enabled only while the Wardrobe's Outfit is in hand. It is in three levels (amended the
     same day, Kobina: "sections for layers (not muted labels) > panel groups for top bottom / layer content > inner
     sections (regular sections as it currently is)"):
     - **a section per layer** that has a garment, skin outwards. The built-in base layer has none. Its title is a
       heading of its own (13 px, semi-bold, the text's strong colour), not Clay's muted capitals, and the picked
       layer's is in the accent's text colour, as its row in the Wardrobe is. A rule runs between layers. The picked
       layer's section opens (the first layer's, when none is picked) and the others start closed; each keeps its own
       open state after that. Picking a layer again opens its section if it was closed, by its own title, so what is
       open inside it stays as it was, and scrolls to it;
     - **a plain panel group per garment** in it: "Top: …" and "Bottom: …" on a layer with two, else the garment's
       name. They start open. (It was one group per layer, titled with the layer and its garments, each garment under
       a muted "Top:" or "Bottom:" label);
     - **in each group, the garment's settings**, Clay's regular sections among them as before.

     Each garment's group shows:
     - its cut, QA and source;
     - its colours, print and tuck;
     - the whole garment's ring and each opening's (`wornSections`);
     - Edit in Make (a Bespoke garment) and Walk in it.
     A garment kept in the outfit but not worn at this age says so and offers none of these. The picture's ring handles
     (`CanvasGizmo`) are mounted by the Garment tab while the Outfit is in hand.
   - **Fit** is always enabled. It holds the overlays and each worn garment's §14 numbers (`FitView`, as before).
   - **Garment** is enabled only while Make is in hand. It holds the garment in hand: its shape, parts, cloth, drape
     and motion, and its save (`makeItems`, `saveItems`). With nothing in hand, it says where to start.
   - **Which view shows** (`garmentView`): the Fit when it was chosen, or when the Import is in hand (both others are
     off then). Otherwise it follows the Wardrobe: Outfit settings with the Outfit, Garment with Make.
   - The old "Worn" select and the "In the Garment tab" link are gone: every worn garment is in its layer's group.

4. **A combobox with a search** (`src/editor/ui/Combobox.tsx`, `combobox.css`): a WAI-ARIA combobox, an editable box
   over a listbox.
   - **Display.** The box shows the choice. Focused, its text is selected, so typing replaces it.
   - **Filtering.** Each typed word must start a word of an option's label, group or detail ("men" finds the men's,
     not the women's). Where no option matches that way, any substring matches. Matching ignores accents and case, and
     the matches are marked.
   - **Keys.** The arrows skip what cannot be picked. Page Up and Page Down move 8. Enter picks. Escape puts the choice
     back and closes. Tab or leaving the box closes it unchanged. Typing never reaches the editor's own keys.
   - **Rows.** Options can sit under group headings, carry a muted detail at the right, and be disabled with their
     reason as a tooltip.
   - **The list.** It is put in the body under `ctx-root`, so it carries Clay's colour tokens and no dock clips it. It
     opens under the box, or above where there is more room. It follows the box while anything scrolls, and its width
     is at least the box's.
   - **The Outfit's comboboxes:** "None", then what this body can wear, grouped by category (Short sleeves, Trousers,
     Shoes, …). The detail is the line and the QA ("men's · QA warn"), so the men's and the unisex crew tee, which share
     a name, can be told apart. A garment kept for another age is shown disabled, "not for teen".
   - **Make's Recipe:** the saves under "Saved", then the repo's recipes by block (Tops, Trousers and shorts, Skirts,
     Dresses, One-pieces), each with its line. The recipe in hand is shown in the box.
   - **Not changed:** the Block select (five entries) and the Fabric select (73) stay selects. He asked for the
     recipe's.

5. **Where the combobox lives.** It was written for Clay's `src/editor/ui`, beside `SearchBox.tsx`, and imports nothing
   but React. Kobina asked for it in Clay. This repo's `.claude/settings.json` denies every edit and write under Clay
   (`Edit(//…/accra-above-1-files/**)`, `Write(…)`), and that rule is his to change, so the file is kept here in
   `src/editor/ui/` for now. Moving it means moving its two files and changing two imports (`WardrobePanel.tsx` and
   `MakePanel.tsx` then import it as `'@clay/editor/ui/Combobox'`).

## Also fixed

- **Make's Fabric list** was keyed by the fabric's source, which two entries share: Fabric Pattern 05, and the same
  fabric in its own colours. React warned about a duplicate key, and the second entry could not be told from the
  first. Each entry is now keyed by its unique name (`<id>` or `<id>.colour`). The recipe still keeps the source, with
  `pattern: 'fabric'` for its own colours.

- **The combobox's list moved under the pointer** (Kobina, 25 Nov: "when i attempt to select an option in the oufit
  combobox, the list moves somehow and it barely works"). A pick is a click, so the press and the release must land
  on the same row, and three things moved the list between them:
  - the active row was kept by its place, and put back on the choice whenever the options came anew. The Outfit's
    pickers make their options at each drawing, so any redraw while the list was open scrolled it back to the choice
    ("None", at the top): with the list scrolled down, a press on "Trousers, tight (adult)" left "MH classic jeans"
    under the pointer. The active row is now kept by its option's value, and set to the choice only when the list
    opens or the typed text changes;
  - the active row was scrolled into view however it became active, so hovering a row half in view at the list's
    edge scrolled the list 6 px under the pointer, onto the next row. Only the keys and the opening scroll it now;
  - a press in the list reached the layer's row through React's portal and picked the layer again, which redrew the
    window and scrolled the Garment tab mid-press. The row now picks only on presses inside its own markup.

## Consequences

- The Wardrobe's Outfit is short: seven one-line rows when all are closed, and what the whole outfit is can be read
  from their heads without opening any.
- A garment's settings are only in the Garment tab, so a layer is set with both tabs in view, the Wardrobe at the left
  and the Garment at the right.
- A garment's fit numbers are in the Fit view, not beside its settings.

## Amended 27 Nov: pictures, a list and a grid

Kobina: "I want the garment select as well as the outfit select combo box list items to have 2 modes. list view as
exists but now with thumbnails and grid view like the fabric drop down but with max 3 items per row; to make it easy to
select garments and outfits."

- **Pictures.** An option may carry a `picture`, drawn in a square beside its label. The Outfit's comboboxes and Make's
  Recipe give each garment its own (`src/editor/human/wardrobe/thumbs.tsx`). None was packed with the garments, so each
  is drawn once in the browser: its close level as packed, in its own colours and maps, with no body, on a mid grey so a
  black garment reads as well as a white one. Tops and bottoms are seen from the front; shoes, hats and glasses from
  three-quarters above. The picture is kept in the viewer's IndexedDB under its `garment.json`'s stamp, so it is drawn
  again only when the garment is packed again. It is checked once a session, and a list's pictures are drawn when the
  list is first opened. All 197 take about 10 s and about 650 KB. A recipe's picture is its garment packed on this
  body's band.
- **Two views** (`views`, a key the choice is kept under per viewer in localStorage: `chm-outfit` for the Outfit's
  pickers, which share it, and `chm-make`). A toggle at the top of the list, beside the count ("3 of 43" while
  filtering), switches between:
  - the **list**, a row an option as before, with its picture, at least 300 px wide;
  - the **grid**, three tiles a row under each group's heading, each a larger picture over its name and detail, the
    choice outlined in the accent.
- **Keys in the grid.** Up and Down go a row, to the tile nearest the active's column. Left and Right go a tile; in the
  list they still move the caret. Page Up and Page Down go three rows. Typing, Enter, Escape and the pointer are as in
  the list, and so is the fix above: the active tile is kept by its value, and only the keys scroll.
- **The list's box** is now a wrapper (`.cbx-pop`) holding the toolbar and the scrolling list. The list is the rows'
  offset parent, so the scrolling still measures from it.

## Amended, 27 Nov 2026: the outfit worn at any age

Kobina: "when I reduce the person's age to anything below 18, whatever clothes they're wearing goes off". Every
garment in the library is packed for one band (`bespoke/adult/men-tee-crew`, `bespoke/teen/men-tee-crew`,
`fixture/child/tee`...), and W11 wears a garment only on its band, so an outfit chosen at 30 was dropped whole at 17:
only the base layer was left, and the reason was said only in the Wardrobe's Outfit. The outfit as chosen is still
what the DNA keeps; what is worn is each garment's version for the body's age (`format/versions.ts` `forWearer`, run
by the driver before `validateOutfit`):

- the garment itself when this body can wear it;
- else the same garment packed for this band (its family: the id without its band), or the same garment in another
  cut (a men's tee under 10 is the unisex one: the lines' bands, D3);
- else a stand-in of the same kind made for this band (the same category or the same parts, the nearest recipe and
  name, the best QA, the Wardrobe's own garments before the fixtures): an artist's tee at 14 is the teen crew-neck tee,
  a crop top at 17 a blouse;
- else nothing: an adult-only shape with nothing like it for the band (a bra under 18), or a dress at 8 (no dress is
  made for 3 to 9 yet).

No rule is loosened: what is worn is always `wearable()` on the body (W11, D3, D4). Each switch is said in the
Outfit (the layer's head names what is worn, its picker shows it), in the garment's group in the Garment tab, and over
the picture for a while (`AgeNotice.tsx`). The garments chosen come back with the age: 30 → 3 → 30 wears the adult
outfit again. The game's outfit (`runtime/outfit.ts`) still drops by W11 alone; it can take `forWearer` when it wears
a DNA's outfit.

## Amended, 27 Nov 2026: the recipes' variants

Kobina: "let's do something with making a new class of outfit garments from these recipes". A variant is a recipe
with its fabric, its colours, its lengths or its parts changed, kept in `tools/human/bespoke/recipes/variants/` and
naming the recipe it is made from (`variantOf`, recipe.ts). It is made and packed as any recipe (`pack.mjs` reads the
folder; a variant is fitted and passes the importer's QA on its own bands), and its index entry carries `variantOf`
(`library_files.mjs`), so:

- the Outfit's pickers list the variants under their own heading, **Variants**, after the garments' kinds, each with
  its kind and its line beside it ("Short sleeves · men's"): typing "variants" or a kind finds them;
- the Make section lists them under Variants too, to start from; a garment saved from one is the user's own (the
  sandbox drops `variantOf` from a save), listed under its kind.

The first sixteen use the new settings as much as the old: a cinched midi dress and a high-waisted skirt (waist size
under 0), an empire and a drop-waist dress (a dress's waist height), long-sleeved versions of the polo and the tee,
cargo trousers from the baggy shorts, denim shorts from the jeans, a cropped sweatshirt (adult only, as a crop is),
and shirts, trousers, a jacket, a blouse and a skirt in linen, denim, corduroy, fleece, satin and velvet. Their fabrics
are the library's free ones (Poly Haven's and ambientCG's, CC0): never Binary Cloth's in a packed garment.
