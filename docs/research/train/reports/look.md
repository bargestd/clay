# Cab, saloon, paint, glass and light

- **Budgets**: Dovetail's Train Simulator guide: cab 40,000 triangles, passenger interior 20,000, 1024 px textures, no
  sunlight or hard shadows painted in ([guide](https://www.christrains.com/tscdevdocs/reference-manual/art-guidelines/train-cab-guidelines.html)).
  Train Sim World's figures: not found.
- **Layers**: a unique map, then small tiled detail (256 px normals for leather, headliner, carpet), then a wear map;
  text, bolts and stitching as stickers ([BeamNG](https://documentation.beamng.com/modding/vehicle/vehicle-art/texturing/texture-setup/)).
- **Wear**: a rebuilt BART car's seats were criticised as "too new"; a used and a dirty version were painted in by vertex
  ([80.lv](https://80.lv/articles/making-a-train-car-lighting-decals-materials-scale)). A subway interior was relit with
  only a low fill and a repeated spot ([80.lv](https://80.lv/articles/train-interior-in-unreal-engine-4)). Both are
  artists' scenes, not shipped games.
- **Paint**: a clear coat is a second, dielectric highlight over the base, which loses some light through it
  ([Filament](https://google.github.io/filament/Filament.md.html)).
- **Faked rooms**: rays against planes in the window's shader
  ([van Dongen](https://joostdevblog.blogspot.com/2018/09/interior-mapping-real-rooms-without.html)); done for a tube car
  ([80.lv](https://80.lv/articles/fake-tube-interior-using-classic-parallax-windows-trick)).
- **Saloon light**: EN 13272 allows 2,800 to 7,000 K; London asks 350 to 450 lux on average
  ([TfL](https://tfl.gov.uk/corporate/transparency/freedom-of-information/foi-request-detail?referenceId=FOI-0094-2425))
  [both per the search summary, not read]. Ghana's units: not found.
- **Rain on the windscreen**: no studio talk found; Train Simulator's shader takes four textures
  ([article](https://www.christrains.com/en/ts_faq_weatherglass.html)).
- **Moving trains**: Uncharted 2's train strained its frame rate
  ([Escapist](http://www.escapistmagazine.com/news/view/99074-Naughty-Dog-Says-Train-Level-Almost-Broke-Uncharted-2))
  [per the search summary].
- **Real 002** [seen]: glossy, slightly wavy panels; copper-tinted glass; warm grey window band and skirt; yellow doors.
- **Free models** (Sketchfab, CC BY; pictures seen, none downloaded): [Train Seat](https://sketchfab.com/3d-models/train-seat-927f586a3b3a4858bde4dcff5f134721),
  [European style train seat](https://sketchfab.com/3d-models/european-style-train-seat-d4a2865ed3fc4f5bbf838d4822c75f79),
  [NGt cab](https://sketchfab.com/3d-models/ngt-cab-d96b74f21dc94ee596fd602d8f481935),
  [Simple train cabin](https://sketchfab.com/3d-models/simple-train-cabin-7290c22a76a5478998021eaa05e0ab31). None suits.
  No Pesa Link came up in the search.
