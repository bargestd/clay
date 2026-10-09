# The next places: Kaneshie (M5 Track B)

Specs are in `src/hero/areas/kaneshie.ts` (area `kaneshie`).

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py kaneshie --box=5.5580,-0.2520,5.5800,-0.2250
--min-h=7`): 1,512 buildings of 7 m and more. Mostly two- to four-storey shops and houses, still procedural.

## Built

- **Kaneshie Market Complex**, built in Blender by a script (`blender/landmarks/kaneshie_market.py`), reworked twice
  from Kobina's photos:
  - **The roof:** one wave, a row of parallel barrel vaults, one per bay of the highway front, running from the front
    to the back. Their crowns clear the band's crests by only 0.2 m (Kobina: the waves stood far above the parapet).
    The first version ran vaults in from every side, so they crossed and doubled the roof.
  - **The parapet:** wavy only on the highway front (Dr. Busia High Street, the outline's long south-west side). It
    is a band of its own, standing in front of the pilasters, which run up behind it and are covered by it:
    - its bottom is an arch over each bay with a cusp at each pilaster;
    - its top is the mirror image, a sharp peak over each pilaster sagging in a scallop over the bay;
    - so it is thick over the pilasters and thin over the bays (measured on Kobina's panorama: about 3.1 and 1.2 m);
    - each vault's end, with a dark rim, shows in the dip and stands 0.2 m over the peaks;
    - the first versions had both edges parallel, which read as an arcade resting on the pilasters;
    - the other sides have straight parapets.
  - **The screen blocks**, from Kobina's close-up:
    - each block has a narrow slot round a fat tongue;
    - in one row the tongue hangs from the top (a U-shaped slot), in the row above it rises from the bottom (an
      arch-shaped slot), so each pair of tongues joins into one long bar across the joint;
    - where the tongues meet, the block corners are cut back and leave the small dark dots;
    - the slots are real openings onto the dark interior;
    - about 4,600 blocks, stored once per shape and placed by reference (glTF EXT_mesh_gpu_instancing; at runtime
      one InstancedMesh per shape): the model went from 2.8 MB to 0.6 MB.
  - **The rest:** bays of about 6.7 m between deep yellow pilasters; a teal fascia over the stalls on the front (its
    advertising left out), yellow on the sides; solid yellow end bays (the stairs); on the sides, the lower storey
    white under two rows of screen (the older photo).
  - **Colour:** the yellow is drawn as Kobina asked; the logos and slogans stay out.
  - References: Kobina's photos (9 Oct 2026: the long front, a 2024 panorama, the block close-up), and Commons:
    - "Kaneshie market.jpg" (Kwameghana, 2014);
    - "Kaneshie Market Accra.jpg" (NanaYawBotar, 2020);
    - "Kaneshi market - 2.jpg" (Fquasie, 2021);
    - all CC BY-SA 4.0.

- **The stair bays** (9 Oct, from the "Left" list): the front's two end bays and the side bays that meet them at the
  corners are solid yellow, with one small barred window on the lower storey towards the outer side. Below them the
  ground floor is closed (a roller shutter on the side). From the Commons photos ("Kaneshi market - 2.jpg" shows the
  east corner); shots `kn-corner.jpg`, `kn-corner-w.jpg`.
- **The Kaneshie Second footbridge** (OSM way/632223480) over Dr. Busia High Street, south of the market: Open
  Buildings took the bridge for a 51 m long, 6.8 m tall building lying across the carriageways
  (`ob@-1761.1,-4944.5`); skipped (Kobina, 9 Oct), so the footbridge the roads draw shows again
  (`kn-footbridge.jpg`).

- **The Oil Dome** (9 Oct, from the "Left" list): Royalhouse Chapel International's auditorium (about 21,000 seats,
  Citi Newsroom), the large footprint OSM's "Oil Dome" area holds (Open Buildings, 7,100 m2, 24 m).
  - No clear photograph: Street View has it hidden behind the shops on Dr. Busia Highway and an unfinished block on
    Ring Road West, with only a cream wall showing; Commons has none.
  - So a spec: one great low hipped roof of maroon sheet over the irregular plan (the satellite, looked at only),
    plain cream walls, the 24 m kept for the ridge.
  - Searchable in Fly-to as "Oil Dome". Shot `kn-oildome.jpg`.

## Left

- The "office blocks" by the First Light junction: on a closer look nothing there passes 12 m (two churches and
  three-storey blocks), so nothing to author.

Shots: `docs/screens/kn-v1/`.
