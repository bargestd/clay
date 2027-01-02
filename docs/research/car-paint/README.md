# Car paint and reflections

Asked for on 1 January 2027: "the vehicle reflections still don't look great. I think it's because of the materials and finish". Research from all four kinds of source, with a page.

- `page/index.html`: before and now in the game's own shots, something to try, the findings, the decisions, the cost, and the calls left to make. Its pictures are not in git.
- `games-and-papers.md`: what other games and the papers do, with links.
- `real-and-open.md`: real paint, dirt and burnt cars, what open code does, with links and starting values.
- Live: `playground/interiors.html`, section "Paint and wear" (any vehicle, colour, finish, dust, mud, age, rust, burning, and the stripes test).

## What was wrong (in our code and pictures)

1. Metallic paint was 0.55 metal; the other half was matt colour, so silver read as white.
2. The colour layer kept a wide white shine of its own under the varnish (three.js does not take it away; Filament, Babylon.js and Godot do). The mirrored sky was lifted 2.8 times over on top. Black read as grey.
3. The low-poly bodies' normals jumped from triangle to triangle, so what a panel mirrored broke up.
4. A door mirrored sunlit ground where the car's own shadow lies, so cars seemed to float.
5. Any strongly shaded face lost its metal (a rule meant for shut lines), so a silver car's sills were flat blue plastic.

## Decided and built

| What | Where | Turned down |
|---|---|---|
| Metallic: metal 0.96, roughness 0.4, under varnish. Silver and grey are always metallic | `src/npc/vehicleLook.ts` LOOK_PARTS | A brighter silver colour: only whiter |
| The base layer's shine goes by how much varnish covers it | COAT_FRAG | |
| The mirrored sky lifted less (1.2), in sharp reflections only | `src/render/lighting/street.ts` | The old lift in rough ones: it whitened metal |
| The normals of all 37 vehicles evened when they are packed, no triangle added | `wasm/accra-cabin/src/fair.rs` | More triangles |
| The car keeps the light from what it mirrors of the ground close by | MAPS_FRAG `lNg`, `lNc` | Screen-space reflections: about 3 ms on a PS4 (Mafia III) |
| Fresnel put right between 50 and 65 degrees | MAPS_FRAG `lFr` | |
| Flakes lean only the metal's own shine, not the mirrored street | FLAKE_FRAG `lEven`, `lEvenR` | |
| Lamps: a soft reflector under clear plastic | `src/npc/materials.ts` | A sharp mirror: clouds in the headlamps |
| Finishes: 1 solid, 2 metallic, 3 pearl, 4 matt | the record's finish, `docs/game/vehicle-life.md` | |
| Dust, mud, age, rust and burning in the same program, from one 256-pixel pattern made in Rust | `src/npc/wear.ts`, `wasm/accra-cars/src/wear.rs`, `Quality.carWear` | A set of dirt pictures for each model |

## Still to decide

On the page, under "Your calls": how dirty traffic is, the share of metallic cars, glow on sun glints by day, neighbouring cars in the reflection, orange peel. A decision that is changed is changed here too, with the date.

## Not done

Cars do not mirror other cars. The mirrored street is taken again every 4 m, so at speed it changes in steps.
