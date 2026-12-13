# ADR-0009: The face space, the head tools and the face's parts

Status: accepted (Phase 5, under the "make the best choices" approval). 20 Nov 2026. Reversible: everything here is
pack data and core code; the DNA's face fields (`presetBlend`, `regionBlends`, `sculpt`, `asymmetry`) are the
schema's since Phase 2 and do not change.

## Context

- PROMPT.md §4.2 and Phase 5 ask for a Head mode with four tools (Blend, Transform, Sculpt, Teeth & Eyelashes),
  symmetry on by default with an asymmetry amount, the 16 saved faces migrated, and an identity-safety check: every
  face at least d_min from every source identity.
- The face reference library (Phase 4b) waits on Kobina's go-ahead per step. Until then GNM Head v3's identity space
  stands in (PLAN.md, decided at Phase 0).
- The head is hm08's own (ADR-0006). GNM's head is another mesh (no shared vertices), with its own eyes, teeth and
  tongue.
- hm08's face controls (MakeHuman's targets) are semantic ("nose width") but few and coarse; GNM's components are
  data-driven but have no names. The tools need both: names to talk about, and a plausible space to stay in.
- Phase 1's controls merged a target head's several axes into one control (`nose/nose-trans` drove up, forward and
  out at once). The face tools need each axis on its own.

## Decision

### The face space: three kinds of control

| Kind | What | Count | Value |
|---|---|---|---|
| (none) | MakeHuman's face targets, one control per axis (`nose/nose-trans-up`, `-forward`, `-out`) | 109 (and the body's 114) | −1..1, or 0..1 one-sided |
| `asym` | MakeHuman's `asym/asym-*` targets, each one side of the face, tagged with its region | 58 | 0..1 |
| `identity` | GNM's head identity components, carried onto hm08 (`gnm/head-000`…) | 113 (99.51 % of the face's variance) | ±5, linear (a coefficient in standard deviations, N(0, 1) over real faces) |

- **The split.** A control whose head held several (decrease, increase) pairs is split, each pair named by its
  positive end (`torso/torso-trans-up`, `-out`, `-forward`). The old name is then only an alias: the manifest's
  `aliases` map it to its parts, and the core gives its value to every part, so a DNA saved before Phase 5 bakes as
  it did (tested). The 16 placeholders carry over exactly. The 14 new body names are appended to the binary DNA's
  dictionary (`names.txt`, now 122 frozen).
- **GNM carried onto hm08** (`tools/human/carry_gnm.py`):
  1. 45 landmarks on each head (`landmarks.py`: 11 midline, 17 pairs; 28 shared with GNM).
  2. A similarity fit by the shared landmarks and the eyeball centres, then a thin-plate warp.
  3. Closest points with a facing check, within 8 mm. The shared landmarks are pinned to GNM's own points.
  4. The ears by an affine fit per side over GNM's ear group, blended by GNM's own soft ear mask (an ear mask taken
     from MakeHuman's ear target reached into the temple and tore it).
  5. A harmonic fill (uniform Laplacian) of the skin left unmatched, then a fade below GNM's neck.
  6. The eyes, teeth and tongue helpers take GNM's eyes, teeth and tongue; the lash helpers follow the skin.
  - Checked over 200 random faces: the landmarks agree to 0 mm median, 2.6 mm p95 (only the ears, which move whole).
    Edge strain at 1 s.d.: p99 0.88, worst 2.0 on a few lip-corner and lid edges. hm08's lips are closed and GNM's
    are open (ADR-0006 expected it).
  - GNM's licence (Apache-2.0) ships in the pack with a notice of the changes (`LICENSE-GNM.txt`).
- **Until the face library**, the face space is the 113 GNM coefficients (whitened). The library replaces the basis
  and keeps the control kind; a preset becomes a point in it.

### Blend

- **Up to 3 preset slots** round the view, as in PROMPT.md §4.2. A slot's weight in the region under the pointer is
  set by dragging that region toward the slot; with no region (the global mode) the whole head blends.
- **In control space, not vertex space.** A region blend replaces the region's own controls (`region` in the
  manifest), as the core has done since Phase 2. The controls are smooth targets, so a region's edge needs no feather.
  The `identity` controls have no region: until presets carry GNM coefficients they blend globally only. The face
  library's presets will need feathered vertex masks per region for them; `face.json` keeps each vertex's region (the
  region whose face controls move it most) for the hover and for those masks.
- A preset's asymmetry pattern (its `asymmetry` record over the `asym` controls) blends like its controls and is
  scaled by the DNA's `face.asymmetry`. Symmetric at 0, the default.

### Transform and Sculpt: landmark offsets, solved into the identity space

- The DNA's `face.sculpt` holds landmark offsets (metres, at the base head's size). Transform and Sculpt both write
  it; nothing writes vertices.
- **Transform** moves a feature (eye, brow, nose, mouth, chin, jaw, cheek, ear, forehead: `face.json` features) by
  on-face handles: a move, a scale about the feature's centre, a turn about its centre. Each writes its landmarks'
  offsets.
- **Sculpt** drags one landmark.
- **Symmetry** (on by default) writes the mirror offset to the twin landmark; a midline landmark keeps x = 0.
- **The solve.** Landmarks are vertices and the identity controls are linear, so a landmark's move is exactly J c,
  with J (3 per landmark × 113) read from the identity targets at the landmark vertices. The bake solves the change
  of coefficients Δc with the least whitened norm (a Mahalanobis prior: the plausible space) that moves the
  sculpted landmarks to their offsets and holds the others still:

  `Δc = Jᵀ (J Jᵀ + Σ)⁻¹ d`

  - d holds the offsets of the sculpted landmarks and 0 for the rest.
  - Σ is diagonal: (0.5 mm)² for a sculpted landmark (tight), (2 mm)² for the others (held softly), so a large edit
    may drag its neighbours a little rather than leave the space.
  - Δc is added to the identity controls, scaled by the face's size (`k_face`, as every face control is).
  - What the space cannot reach is not reached. The core reports the solved landmarks' miss (mm) so the editor can
    show it.
  - Tested: the nose tip asked 4 mm forward and the chin 3 mm down and 1 forward, together, on an adult: both reached
    within 0.44 mm; the ears, eyes, brows and jaw angles moved under 1.5 mm.
- The prior is on the change, not the whole face: a sculpt never pulls the preset's own identity back to the mean.

### The face's parts

- **What.** MakeHuman's eyes (high-poly), base teeth, tongue and four lash sets (CC0), fitted as MakeHuman fits its
  proxies: a part vertex is Σ wᵢ·P[refᵢ] plus an offset scaled per axis by three of the head's spans now. Their
  references are mostly helper vertices, which the pack drops; the 581 helpers they use ride as slots, with their
  moves per pack target in `face-parts.htgt` (the joints' way, ADR-0008). So a part follows every target, GNM's
  included, and grows with the stature scale.
- **Checked:** at the base, the tongue and lash sets 02–04 land on their own .obj (0.02 mm). The eyes' and teeth's
  .obj are stored at another size and place; their shape matches the fit within 2.1 mm and 0.14 mm after a scale and
  shift per axis.
- **In the bake.** The parts are vertices after the body's in the morphed array, and triangles after the body's in
  the render topology, one group per part, so the hash, the normals, the live slopes and the pose include them. The
  rig's weights extend over them (each part vertex takes its references' MakeHuman weights).
- **The eyes' cornea shell** is drawn see-through in MakeHuman (its texture's alpha is 0 there). Kept as a jpg it was
  an opaque black lid over each eye, so `face.py` leaves its 980 triangles out. The eyeball's clearcoat gives the wet
  highlight; Phase 6 brings a refracting cornea of its own.
- **Teeth & Eyelashes** picks the lash set (or none) and shows the teeth and tongue through a section of the head (the
  skin and the parts clipped at x = 0). Babies have no teeth (age under 0.5); mixed dentition waits for Phase 7.
- **The lashes are a stand-in.** Clay has a high-fidelity hair system with presets and strand lashes (Kobina, 20 Nov
  2026: its `LashParams`, length, lower, curl and density). Phase 8 draws the lashes, brows and beards with it. Until
  then the four MakeHuman lash cards stand in, chosen by `eyelashes.cards` (`lashes-01` to `-04` or `none`). That is a
  field of the hair reference's own: `eyelashes.slot` keeps its meaning (the hair library's key), and the schema keeps
  a reference's extra fields as they are.

### Identity safety

- Every face is measured against every source identity in the whitened identity space: d = ‖c − sᵢ‖ over the 113
  coefficients. A face nearer than d_min to a source is pushed out along (c − sᵢ) to d_min, by the bake (the DNA
  keeps what the user set; the report says it was pushed).
- Until the face library, there are no source identities: GNM is a model, not a set of people. The check runs on
  32 synthetic sources (seeded draws of N(0, 1)), with d_min provisional (2.0 whitened units). Phase 4b replaces
  both. The report gives the nearest source's distance and whether the face was pushed.

### The 16 faces

- Clay's live world edits hold no faces; the 16 are Clay's `FACE_DEFAULTS` (`src/npc/faces.ts`), read as text.
- Their eye, brow and lip sizes and lifts map to landmark offsets (Sculpt); colours, liner, beard and brow thickness
  wait for Phases 7 and 8; the lashes map to a lash set.
- A proposal sheet and JSON go to Kobina. Nothing is kept or retired without his word.
- **Made** (`tools/human/faces_migration.mjs`, `docs/adam/phase-5/faces-migration/`).
  - Every face's head is as made; only its eyes, brows, lips and tone vary. So within a sex the faithful migration
    gives near twins.
  - The proposal offers three choices: as proposed; the same offsets on distinct identities (recommended); or retire
    them.

## Consequences

- The face's controls grow from 98 to 280 (109 shapes, 58 asymmetry, 113 identity); the pack stays under budget
  (23.63 MB of 25 gzipped).
- A sculpt is cheap to bake: one solve of at most 135 × 135 per bake.
- A landmark or feature drag bakes at each move (the bake is about 2 ms in the worker), with no live slopes.
- The parts add 6,158 vertices and 11,080 triangles to the bake.
- When the face library arrives, its basis replaces GNM's in the `identity` bundle, its presets carry coefficients,
  and region masks become necessary for regional blends of identity.
