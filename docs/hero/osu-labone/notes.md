# The next places: Osu and Labone (M5 Track B)

North of Oxford Street (Ringway, Osu RE) and Labone. Specs are in `src/hero/areas/osuLabone.ts` (area `osu-labone`).
Oxford Street, Osu Castle and the Ministries have their own areas and notes.

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py osu-labone --box=5.5480,-0.1900,5.5720,-0.1600
--min-h=7`): 1,267 buildings of 7 m and more. Mostly compounds and houses in gardens, with apartment towers going up
among them. Storeys come from Street View (Aug 2024); the Open Buildings heights run high.

## Built

- **The tower on Gamel Abdul Nasser Avenue:** about sixteen storeys with stacked balconies, and its stair core.
- **The pink towers on Asafoatse Tempong Street:** four apartment towers of twelve to sixteen storeys in pink render,
  with white surrounds and white balconies.
- **The white block on Asafoatse Odweni Lane:** eleven storeys with rounded balconies.
- **The tower on stilts on Nii Nortey Omaboe Street:** nine storeys over an open ground floor of round columns.
- **The cream block on South Link:** seven storeys; the height data's 32 m was too high.
- **Job 600** (the Ministries area): Open Buildings had detected its stair towers again as two footprints at the
  mast's height (72 and 77 m), which stood as two pale towers beside it. They are now skipped, since the Job 600 spec
  draws the stair towers.

- **The two blocks left unclear** (9 Oct, from the "Left" list; both found again from other viewpoints):
  - **Access Bank's office** on Starlets '91 Road at Rev. Hesse Street (w889488318):
    - six storeys of blue glass on a white base;
    - a broad white frame round a glazed panel on the front, standing proud;
    - a mast on the roof.
    - The data's 47 m is too high. Its lettering and brand colour are left out.
  - **The slim tower on Nmetsobu Crescent** (w1536959403), from Nmetsobu Street (Aug 2024):
    - about twelve storeys of grey render, the windows in white frames;
    - a red stripe up the west end of the south face.
  - Shots `osu-accessbank.jpg`, `osu-nmetsobu.jpg`.

## Left

- The rest of Osu and Labone: houses and small blocks, still procedural.

Shots: `docs/screens/osu-v1/`.
