# Adam's triangle budget

Kobina, 20 Dec 2026: at most **60,000 triangles for a whole person at L1**: head, body, clothes, shoes and hair.

Check it with `node tools/human/budget.mjs`. It adds up the heaviest outfit, shoes and hair anyone can be given and fails
if that passes 60,000 at L1. `wasm/accra-human/tests/levels.rs` holds the body's share.

## The levels

| Level | Name | Used when the person is at least | Clothes |
|---|---|---|---|
| L0 | Editor | 400 px tall | posed on the CPU in a worker |
| L1 | Close | 200 px | posed on the CPU in a worker |
| L2 | Near | 110 px | plain skinning on the GPU |
| L3 | Middle | 35 px | plain skinning on the GPU |
| L4 | Far | 8 px | plain skinning on the GPU |

## The most anyone can come to (20 Dec 2026)

| | L0 | L1 | L2 | L3 | L4 |
|---|---|---|---|---|---|
| Adult, men's clothes | 215,948 | 55,142 | 13,437 | 5,496 | 1,526 |
| Adult, women's clothes | 215,894 | 55,133 | 14,562 | 5,738 | 1,621 |

This is the worst case: a full beard, an afro, the heaviest shoes and the heaviest garments together. Someone in a tee,
jeans and sneakers with no hair is 24,243 at L1. Half the garments are under 3,400 at L1, nine in ten under 5,000.

L0 has no cap. It is the source the other levels are cut from.

## Where the cuts are made

- **Body**: `tools/human/levels.json` holds each level's budget for the head, hands, feet and body.
  `node tools/human/levels.mjs` cuts them (`wasm/accra-human/src/cut.rs`). The Adam window's Levels tool (V) cuts the
  same way as you change a number, and its Save writes the same files.
- **Hair**: `wasm/accra-hair/src/slim.rs` merges cards and thins body hair by level.
- **Clothes**: `tools/human/wardrobe/unline.mjs` takes the hidden lining out of L1. A garment was made as two layers, and
  the inner one was about half its triangles. The inside is kept 15 mm in from each opening. L0 keeps its files; its
  lining is not drawn.
- **Skin under clothes**: `tools/human/wardrobe/rehide.mjs` hides the skin nobody can see, at every level.
- **Shoes**: `tools/human/wardrobe/shoes/lighten.mjs`.

## Making the clothes' levels again

In this order:

1. `remesh_levels.mjs`, if the garment itself changed.
2. `rehide.mjs --write`
3. `unline.mjs --write`
4. `budget.mjs`

`rehide.mjs` and `unline.mjs` keep what they replace in `.cache/human-levels`, and `--undo` puts it back.
