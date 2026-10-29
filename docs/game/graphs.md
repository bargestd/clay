# Game graphs

The game's rules are node graphs, as Unreal's blueprints are: getting in and out of vehicles, spawning, righting a
car, the horn and lamps, being thrown off an okada. A graph is a JSON file in `src/game/graphs/`; `npm run graphs`
checks it and compiles it to TypeScript (`src/game/graphs/generated/`), which the game worker runs. There is no
interpreter: a graph costs what the same code would.

Draw them in the editor's Graphs window (the bottom bar's graph button, dev server only), or write the JSON by hand or
with an AI: the editor lays out a graph that has no positions.

What to read: this page, then the node catalogue `docs/game/nodes.md` (every node, its pins, their types and defaults)
and, for a validator, the JSON Schema `docs/game/graph.schema.json`. Both are written from the node library
(`src/game/graph/nodes.ts`) by `npm run graphs -- --schema`, so they always match it.

## The file

```json
{
  "graph": "vehicle.enter-exit",
  "title": "Getting in and out",
  "doc": "F: out of the vehicle the player drives; on foot, into the nearest one within two and a half metres.",
  "nodes": [
    { "id": "use", "type": "event.action", "in": { "action": "use" } },
    { "id": "driving", "type": "player.vehicle" },
    { "id": "isDriving", "type": "vehicle.valid" },
    { "id": "which", "type": "flow.branch" },
    { "id": "out", "type": "player.exitVehicle" },
    { "id": "near", "type": "vehicle.nearest", "in": { "radius": 2.5 } },
    { "id": "in", "type": "player.enterVehicle" }
  ],
  "links": [
    "use.then -> which.in",
    "driving.vehicle -> isDriving.vehicle",
    "isDriving.out -> which.condition",
    "which.true -> out.in",
    "which.false -> in.in",
    "near.vehicle -> in.vehicle"
  ]
}
```

- `graph`: its id, lower case with dots and dashes; the file is `<id>.graph.json`.
- `nodes`: each with an `id` of your own (letters, digits, `_`), a `type` from the catalogue, and in `in` the values of
  inputs that have no wire.
- `links`: `"from.output -> to.input"`.
- `vars` (optional): variables kept between events, `{ "count": { "type": "float", "value": 0 } }`, read with
  `var.get` and written with `var.set` (their `name` is a constant in `in`).
- `layout` (optional): `{ "use": [0, 0], ... }`, written by the editor.

## The rules

- **Exec wires say when** (the white ones): a chain starts at an event node (`event.start`, `event.action`,
  `event.vehicleHit` ...) and runs from its `then` along exec wires. An exec output goes to one input; to run several
  things in order, put a `flow.sequence` in. Several exec wires may come into one input.
- **Value wires carry values** (coloured): an output may go to many inputs; an input takes one wire, or a value in
  `in`, or its default. Types must match; an `int` may go into a `float`.
- **Pure nodes** (no exec pins: maths, `player.vehicle`, `vehicle.nearest` ...) are worked out where their output is
  used, each time. **Exec nodes** (`player.spawn`, `vehicle.spawn` ...) run when their exec input is reached; their
  outputs keep their last value, so a later node anywhere in the graph may read them.
- **Handles**: a `vehicle` or a `person` is a number, `-1` for none. Ask with `vehicle.valid` / `person.valid`.
- **Places** are `vec3`, three.js axes: x east, y up, z south. Headings are radians clockwise from north.
- **Time**: `flow.delay` runs what follows later (a second run before then does not start another); `event.every` runs
  every so many seconds; `event.tick` every physics step (120 a second: keep it short).
- No loops yet: an exec wire may not lead back into a node already running.

## Checking

`npm run graphs` stops at the first graph with errors and writes nothing; each issue names the node and pin and says
how to fix it, for instance:

```
my.graph.json: error [node say]: unknown node type "hud.mesage" (fix: did you mean "hud.message"?)
my.graph.json: error [node getin.vehicle]: input "vehicle" (vehicle) has no wire and no value (fix: link it from a vehicle output, e.g. "near.vehicle -> getin.vehicle")
```

`npm run graphs -- --check` fails if a generated file is stale (for CI). The generated code names its nodes in
comments (`// node:which (flow.branch)`) and each graph has a map from generated lines to nodes
(`generated/<id>.map.json`), so the browser's debugger stops in a graph's own code.

## Adding a node type

A node is an entry in `src/game/graph/nodes.ts`: its pins and the code it compiles to (an expression for a pure node,
statements for an exec node), over the game's API in `src/game/graph/runtime.ts` (`Ctx`), which reaches the physics
(`wasm/accra-phys` lib.rs). A node can do nothing code cannot. Then `npm run graphs -- --schema` writes the catalogue
and the schema again.
