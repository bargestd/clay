# Work log: black frames at night at street level (a NaN in the glass's rooms)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "black frames at night on High" (Claude Desktop), 24 Oct 2026, started by the session that was adding the
vehicles' head lamps (its helper found the frames; they happen without its work).
State: committed (the glass fix, `tools/nanhunt.mjs`, this file). `src/render/heroMaterial.ts` also holds another
session's uncommitted timber work in the opaque material: only this session's two hunks in the glass were committed.

## The problem

At night on High (`?q=high&night=1`), at street level, whole frames went black: the `kerb` pose in
`tools/npc/poses.json` turned to heading 190 to 210, and `art-front`. Still there with `qset=lifeHeadlights:0` and
`sky=0`, gone with `bloom:0`: a NaN or Inf in the scene buffer, spread over the frame by bloom's blur.

## What it was (measured first)

`tools/nanhunt.mjs` (new, below) reads back every post pass's output and counts non-finite texels:

```
kerb, heading 200, 40 frames: RenderPass 30 to 87 non-finite texels on every frame, carried through NightLights, N8AO
and the ocean composite; all on one screen row (y 476 of 1080), around x 1230
```

So it was in the scene itself, not a post pass. Hiding the scene's objects one at a time (`--bisect`): only hiding
`landmarkglass_octagon` (the Octagon's glass, about 430 m away) cleared them. The probe's cube faces and its PMREM
target were clean.

The shader: `interior()` in the glass of `src/render/heroMaterial.ts` (the rooms behind authored and hand-built
glass, landmark and `heroglass_` alike). Patched at runtime and counted again (bit checks inside the shader are not to
be trusted here: Metal compiles with fast math and may fold them, so the stored texels are the measure):

| variant | non-finite texels per frame |
|---|---|
| as it was | 57 to 72 |
| `t = max(t, 0)` | 0 |
| falloff capped at 1 | 0 |
| zero-tangent guard only | 54 to 63 |
| no interior at all | 0 |

The cause: a ray entering the pane above the suspended ceiling (`p.y > ceilH`, the top 0.6 m of a storey) and
rising met the ceiling *behind* the glass: `ty = (ceilH - p.y) / d.y` was negative. On the eye-level row at street
height the ray rises a hair above level, so `ty` was far back; once `h.z` passes about 490 m, `exp(-(-h.z) * 0.18)`
passes the float maximum and is Inf, and `0.1 * day * (0.5 + 0.5 * fall)` with `day = 0` at night is `0 * Inf`, a
NaN. By day the same texels were Inf (a short row of black pixels after the grade, no black frame: the day pass has no
bloom). This GPU, checked in a blank WebGL2 page: `normalize(vec3(0))` gives NaN, `exp(200.0)` Inf, `0.0 * Inf` NaN, and
`max(NaN, 0.0)` 0, which is why the grade hides one and bloom spreads it.

## The fix (`src/render/heroMaterial.ts`, the glass's `interior()`)

- `ty = d.y > 0.0 ? max(ceilH - p.y, 0.0) / d.y : ...`: a rising ray that enters above the suspended ceiling meets it
  at once. Every `t` is now at least 0, so `h.z <= 0` and the falloff stays in (0, 1]: nothing in the function can
  overflow (the largest `t` is `tz`, at most 8 m / 1e-3).
- The same pattern as the lobby lights' (normalising a zero vector): a pane facing straight up has no horizontal
  tangent, so `T` falls back to x. Not seen in a frame (the Cathedral's, Mövenpick's and CalBank's flat glass with rooms
  showed no non-finite texels from above, probably under their roofs), but those panes exist (468, 6 and 576 vertices
  with a normal of (0, 1, 0) and the rooms flag) and this GPU makes that NaN.

The picture: with the scene frozen and bloom off (so the old picture is not black), the fixed render differs from the
old by 66 to 141 pixels, as many as two renders of the old code differ from each other (57 to 134), apart from the bad
row. By day the noise (the sky) is larger than either. Both reported poses render at night with no non-finite texel in
20 frames (kerb at 190, 200 and 210, art-front).

## Perf

```
Perf: glass rooms' ray kept in front of the glass (bug fix, two instructions in the glass's rooms branch)
Scales with: glass pixels with rooms; no new pass, draw, texture, program or memory
Frame, before -> after (uncapped interval, median of 6 interleaved rounds x 240 frames, Apple M3 Pro, Chromium,
1920 x 1080, High, night; before = the two old lines patched back in at runtime, same page):
  kerb, heading 200:       14.9 -> 14.4 ms (per-round difference median 0.0, rounds scattered +-2.6)
  art-front:               13.7 -> 14.1 ms (median -0.2, scattered +-2.4)
  oct-east (worst case, the Octagon's glass filling the screen): 12.5 -> 12.6 ms (median +0.1, spread 0.6)
  oct-east with every glass mesh drawn 9 times: 13.9 -> 13.7 ms (-0.2), so under 0.03 ms a draw
Draws / triangles / GPU MB: unchanged (the draw counts move with the traffic: 477 to 542 either way); 523 to 541 MB
Main thread: unchanged   Worker: none   Download: none
Per preset: low and medium none (no authored glass); high and ultra the same two instructions
Bench flight: not run (no change to what is drawn or loaded; the poses are where the code runs)
Not measured: other GPUs. The machine was loaded (load average 5 to 12, Photo Booth at 74% CPU), so the street poses'
rounds scattered by +-2.6 ms; the worst-case pose was steady (0.6 ms spread).
```

Seen on the way, not this change: High at night at street level ran at 12 to 15 ms a frame here (GPU-bound: `cpuMs.render`
is the whole frame, the GL calls waiting), against the 8.3 ms p99 gate. Measured under that load, so not a number to
quote as the game's, but worth a quiet-machine look.

oct-east is `{ x: 1905, y: -6437, agl: 1.8, heading: 270, pitch: 12 }`.

## How to run and look

```bash
node tools/nanhunt.mjs --base=http://127.0.0.1:5173/ --pose=kerb --heading=200            # per pass, 20 frames
node tools/nanhunt.mjs --base=http://127.0.0.1:5173/ --pose=kerb --heading=200 --bisect   # which object writes them
```

It reads back every frame it scans (a debugging tool: its frame times mean nothing). The A/B script (runtime patch of
the glass, interleaved rounds, clones for the 9x run) was a one-off in the session's scratchpad: the pattern is
`m.onBeforeCompile` wrapped with string replacements and `customProgramCacheKey` suffixed, then `needsUpdate`.

## Log

- 24 Oct 2026: found (`landmarkglass_octagon`, the rooms' ceiling ray), fixed, measured, committed.
