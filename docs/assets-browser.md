# The assets browser: what joins the final build

A plan for a later version of the editor's assets browser. Nothing of it is built yet.

Kobina, 25 Dec 2026: "i don't think we need all the species in the final build so make a note that in the future version of our assets browser
under animals/fishes/ we'll select what joins final build like we have for the cars. this will save us space. there's a way to build web based
games for native platforms, and I'm considering this and so we may even make the selection into build, platform based."

## What is wanted

- Under **Animals / Fishes**, every species as a card, with a switch for whether it joins the final build, as a converted car has today
  ("Not in the game", `<id>:o` 0, src/editor/ui/VehiclesLibrary.tsx).
- The choice may differ **by platform**: the web, and native builds if he goes that way (he is considering it; not decided). So what is saved is
  a set of builds a kind is in, not one yes or no. A kind left out of one is still in the editor and in the others.
- The other animals, and any other family of models, can use the same switch later.

## What the fish need for it (as they are packed now)

| | a species | all 26 of the kit's |
|---|---|---|
| models, `public/fish/fish.bin` | about 40 kB | 1.03 MB |
| pictures, Ultra (1024) | about 490 kB | 12.7 MB |
| pictures, High and Medium (512) | about 145 kB | 3.7 MB |
| pictures, Low (256) | about 40 kB | 1.0 MB |

A player downloads one size of pictures, not the three. A native build carries only the sizes its platform uses, which saves more than leaving
out species does.

- **The leaving out is done when the fish are packed** (`tools/fish/pack.mjs`, from `tools/fish/kinds.json`): the pictures are one array loaded
  whole, so hiding a species in the game saves nothing. One pack a platform.
- **A species left out keeps its place in `FISH`** (src/render/seaLife/species.ts): saved shoals, the hidden kinds' bits and the editor's rows go
  by that order. The sea must then deal none of it, and a saved shoal of it draws nothing, or a stand-in that he picks.
- The bait of the hunts (sardinella, Madeiran sardinella, mackerel) and the yellowfin tuna, which hunts, cannot be left out without another in their place.
- The browser should show what the choice comes to in MB, for each platform.
