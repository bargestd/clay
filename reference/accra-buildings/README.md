# Accra buildings → game-ready 3D tiles

Turns real building footprints for Accra into extruded, chunked GLB files you can stream into a Three.js game. You own the output meshes, so they work offline, take any material you like, and make clean collision geometry.

## Quick start

```bash
pip install -r requirements.txt
python accra_buildings.py            # fetches central Accra from OpenStreetMap, writes ./out
python -m http.server 8000           # then open http://localhost:8000/viewer.html
```

The first run downloads the footprints from the public Overpass API in 9 small requests and caches them to `osm_cache.json`, so later runs are offline and fast. The default area is central Accra (Jamestown/CBD, Osu, Ridge, Adabraka, Cantonments, Labone, Airport City, Dzorwulu). Change it with `--bbox south,west,north,east`.

## What comes out

`out/chunks/c_i_j.glb` holds one mesh per 500 m square, with two primitives: `facade` walls and `roof` caps. All buildings in a chunk are merged, so the whole city costs about two draw calls per visible chunk.

`out/manifest.json` describes the coordinate frame, the origin lat/lon, chunk bounds, triangle counts, stats and the required attribution.

`out/landmarks.json` lists every named building with position, height and height source, largest first.

The coordinate frame is metres, +X east, +Y up, −Z north, with the origin at the bbox centre (or `--origin lat,lon`).

On walls, `TEXCOORD_0` is (metres along the wall, metres above ground). That lets a shader place window rows at real storey heights without any textures; `viewer.html` shows how, including lit windows at night. On roofs, `TEXCOORD_0` is planar east/north in metres. `COLOR_0` carries a per-building tint from Accra-ish palettes: painted render and sand walls, metal-sheet roofs on small buildings, concrete roofs on large ones.

## Making heights real

OSM in Accra has few height tags, so the script resolves each building in this order:

1. OSM `height` or `building:levels`.
2. Open Buildings 2.5D heights (`--heights`).
3. A deterministic guess from building type and footprint area.

The run prints how many buildings came from each source. To get the raster:

1. Run `earthengine_export.js` in the Earth Engine Code Editor (needs a free Earth Engine account). It exports `accra_building_heights.tif` and `accra_dem.tif` to your Drive.
2. Rerun with the rasters:

```bash
python accra_buildings.py --heights accra_building_heights.tif --dem accra_dem.tif
```

`--dem` puts each building on real terrain, sinking walls 0.6 m into the ground so nothing floats on slopes. Without it everything sits on y = 0. Accra is fairly flat near the coast but rises inland.

## Filling gaps in OSM

Google Open Buildings v3 footprints often cover areas OSM hasn't mapped yet. Download the CSV tile covering Ghana from the Open Buildings site and run:

```bash
python accra_buildings.py --open-buildings <tile>.csv.gz --ob-confidence 0.75
```

The script only adds polygons that don't intersect an existing OSM building, so OSM's tags and names win wherever both exist.

## Hand-modelled landmarks

Look up the OSM ids in `landmarks.json` and pass them to `--exclude`, for example `--exclude way/123,relation/456`. The procedural block is cut out and your hand-built model goes in its place, using the landmark's `x`, `z` and `ground` values.

## Using it in the game

Load `manifest.json`, then stream chunks by distance. The `stream()` function in `viewer.html` is about 20 lines you can lift directly.

Swap the loaded materials for two shared ones so the shader compiles once.

For collision, build a `three-mesh-bvh` per chunk when it loads. For a plane, a cheap first pass is the chunk AABB, then a BVH raycast along the velocity vector.

To ship smaller files, compress the chunks with meshopt:

```bash
gltfpack -i in.glb -o out.glb -cc
```

or

```bash
npx @gltf-transform/cli meshopt in.glb out.glb
```

Then add `MeshoptDecoder` to the loader.

## Attribution (put this in your credits)

- Building data © OpenStreetMap contributors, ODbL.
- Google Open Buildings (CC BY 4.0), if you used `--heights` or `--open-buildings`.
- Copernicus DEM GLO-30, if you used `--dem`. The exact wording is in `manifest.json`.

## Known limits / next upgrades

- **Roofs:** all flat. Much of Accra's low-rise housing has pitched metal-sheet roofs, so hipped-roof generation for small residential footprints is the obvious next visual win.
- **Building parts:** `building:part` is ignored, so complex towers are a single extrusion. These are good candidates for hand modelling.
- **Heuristic heights:** plausible, but not real. Use `--heights`.
- **Viewer ground:** a flat plane. A terrain mesh from the same DEM is the next step if you use `--dem`.
- **Overpass etiquette:** the public instance is shared. For areas much bigger than the default, use a Geofabrik Ghana extract instead.
- **Earth Engine export:** `earthengine_export.js` was written against the published dataset docs but couldn't be run from the sandbox where this was built. Check the preview layer looks right before exporting.
