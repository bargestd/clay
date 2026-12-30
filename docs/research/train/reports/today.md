# What is wrong today (29 Dec 2026)

Shot in the game on High (look server :5271, 1600 x 900), train standing at Tema Harbour; ballast at the new line's
`new_*` views of `tools/stone/game.mjs`. Not shot: night, Low, Medium, Ultra, the old line, the full look-check ring.

- **Shape**: about 620 triangles a car (quality.ts `trainNear`). Stripe straight, a vertical green slab behind the
  windscreen; the real one arches over the cab door (`ghana-002-link-bydgoszcz-2024-09.jpg`). Real lamp clusters sweep
  back; ours are small rectangles.
- **Surface**: the white body shows a repeating diagonal wedge pattern close up. Cause not found.
- **Windows and doors**: flat panels, nothing behind, no frames.
- **Bogies**: boxes, 12-sided wheels, one model at 2.3 m axle spacing for all three.
- **Missing**: cab, saloon, lamps lit at night, moving doors, sounds, anything to operate.
- **Ballast**: High uses two reads of the height (offset mapping), 3 cm deep, gone by 25 m; Ultra up to 12 steps to 40 m;
  Low and Medium none (`dirtRelief`, `dirtReliefFar`, `RELIEF_M`). The bank is 1:1.5 (`rail.rs` CREST 1.6, FOOT 2.1,
  TOP 0.30), flat enough to count as a top and get relief. **Its foot is dropped to the ground at a fixed 2.1 m, so
  where the ground falls the bank steepens, and past about 53 degrees the shader treats it as a wall: no relief** (the
  `top` test, normal's y over 0.6). The foot is a straight edge; there are no loose stones.
