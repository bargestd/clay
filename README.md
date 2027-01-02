# Accra Flight

A browser flight game over a faithful 3D Accra, built from OpenStreetMap, Google Open Buildings and Copernicus data.
Brief: [BRIEF.md](BRIEF.md). Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Milestones: [docs/PLAN.md](docs/PLAN.md).
Progress: [docs/PROGRESS.md](docs/PROGRESS.md).

## Run it

```bash
npm install
npm run data     # rebuild public/data from the original sources (needs uv + GDAL; first run downloads ~1.7 GB)
npm run dev      # http://127.0.0.1:5173 (the city), /project.html (projects of your own)
```

Controls: drag to look, W A S D to fly, E / Q up and down, Shift boost, wheel for speed, N night, P perf overlay,
L labels. You can fly down to standing eye level (1.7 m) to walk the streets; speed scales with height.
URL options: `?q=low|medium|high|ultra`, `?qset=key:value,...` (override any quality field, e.g. `roadTex:uastc`,
`terrain:clipmap`, `splat:nearest`, `macroFmt:webp`), `?bm=<bookmark>&view=overview|low`, `?perf=1`,
`?curve=1` (Earth curvature), `?debug` (terrain panel: relief exaggeration, curvature, LOD mode),
`?m5=0|1` (the M5 buildings: roofs, compound walls, the authored and hand-built ones; on by default on High and Ultra),
`?qset=ocean:0|1|2` (the sea: the plane, the GLSL ocean, gpuocean on WebGPU, which also draws the lagoons, the
reservoir and the rivers; High and Ultra default to 2, and where the browser has no WebGPU they keep the plane and say
so under the position readout),
`#@lat,lon,agl,heading,pitch` (the reference viewer's hash).

## Tools

| Command | What it does |
|---|---|
| `npm run data` | Pipeline: fetch + lock sources, OSM, Open Buildings, heights, terrain (bare earth, flattening, 40 km ring), overview, Sentinel-2 composites, roads, ground classes and colour, packs, `docs/data-report.md` |
| `npm run textures` | Road and ground texture arrays from the ambientCG scans -> `public/textures/` (needs the basisu build in `pipeline/cache/tools`) |
| `npm run wasm` | Build the Rust kernels (`wasm/accra-gen`) into `src/wasm/pkg` (needs Rust + wasm-bindgen-cli + binaryen) |
| `npm run shots -- M0 [--baseline]` | Screenshot harness: 14 bookmarks x (600 m overview, low pass) -> `docs/screens/M0/` |
| `npm run bench -- M0` | Benchmark flight on High and Low (uncapped) + time to flyable at 25 Mbit/s -> `docs/perf/` |
| `node tools/street.mjs M4 [--dev] [--night] [--only=ring,oxford]` | Street-level, drone and horizon shots at named poses -> `docs/screens/M4-street/` |
| `node tools/parity.mjs` | Cold load and uncapped fps against the old viewer at every bookmark pose |
| `uv run --no-project --with pillow python tools/contact_sheet.py M1 M0` | Side-by-side contact sheet of two milestones |
| `node tools/variants.mjs '{"a":{...},"b":{...}}' --poses=cbd,bm:weija:overview` | Same poses under different debug settings (`setTerrain` options, night), against the dev server -> `test-results/variants/` |
| `node tools/profile.mjs '{"on":{},"off":{"terrainVisible":false}}' [--q=low]` | Uncapped frame time at fixed poses with features or layers switched off: what each part costs |
| `uv run --no-project --with pillow python tools/sheet.py out.jpg 3 a=x.jpg b=y.jpg` | Labelled grid of screenshots |
| `node tools/watershots.mjs [--plane] [--night] [--q=ultra] [--poses=lagoon,weija,…]` | The sea and the inland water at fixed poses, in a browser with WebGPU -> `test-results/water/` |
| `node tools/waterprof.mjs [--q=ultra] [--poses=…] [--variants=…]` | What the water costs: uncapped frame time with the plane and painted water, and with gpuocean |
| `npm run deploy` | Build and publish to Cloudflare Pages (run `npx wrangler@4.148.0 login` once first) |

## Working on it

[How a change gets in](.github/CONTRIBUTING.md), [how a version goes out](docs/releasing.md), and [every version of Clay](https://github.com/bargestd/clay/releases).

## Licence

The code written for this project is under the [MIT licence](LICENSE). It does not cover, and nobody may assume it for:

- **Data, models, pictures and sounds** (`public/`, `models/`, `blender/`, `tools/veg/kits` and what is made from them). Each has its own
  terms in [`ATTRIBUTION.md`](ATTRIBUTION.md): the map is ODbL, many models are CC BY, some were bought, and some have no known licence.
- **Other people's code**, which keeps its own licence (`src/destruct/vendor/three-pinata`, `engine/physics/vendor/rapier3d`,
  `tools/veg/plants/presets`, the parts of `src/render/gpuocean/vendor` named in `ATTRIBUTION.md`).
- **What follows spiderbench**, whose licence does not allow passing it on: see its section in `ATTRIBUTION.md`.
