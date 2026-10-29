# Kotoka International Airport, Terminals 1 and 2

The old terminals north of Terminal 3. **Terminal 2** was the international terminal until Terminal 3 opened in
September 2018 and has handled domestic flights since 8 October 2018; in 2025 it was being refitted inside to take
international flights as well. **Terminal 1**, the first terminal, was the domestic one until 2018; its ground floor has
been let to McDan Aviation since January 2019 as a private-jet and logistics base. Script
`blender/landmarks/kotoka_t1t2.py`, site `kotoka-t1t2` (`blender/sites/kotoka-t1t2.json`), its planting
`blender/sites/kotoka-t1t2-plants.json`. Built 22 Oct 2026.

The model holds Terminal 2 with its arrivals shed across the landside road, the old control tower at its south end and
the low block out to the apron; and Terminal 1 with its plant room and the covered walk from Terminal 2's north-east
corner. Terminal 3 is its own model (`kotoka-t3`), 600 m south.

## References (looked at only, none traced or shipped)

- Google Street View on Airport Road, Feb 2016 (the newest there): Terminal 2 from the south-west across car park 3,
  the arrivals shed from the north-west and the west, the shed's north end and the terracotta block from the north,
  Terminal 1's west face from its north-west corner.
- Wikimedia Commons: Manuel Dohmen, "Kotoka International Airport Apron 1/2" (24 Aug 2009, CC BY-SA 3.0), the airside
  face and the pavilion; Rjruiziii, "Kotoka International Airport, Accra, Ghana" (26 Jun 2011, CC BY-SA 3.0), the
  terracotta front, the stone box, the kente wall and the pavilion's roof; Banku, "Accra Kotoka International Airport"
  (2 Sep 2011, CC BY-SA 3.0), the whole landside from the roundabout; Gq777, "Kotoka Air Traffic Control Tower" (19 Aug
  2007, CC BY-SA 3.0) and Fogster's "Gate" (Aug 2007), the tower; Masssly, "Kotoka airport arrivals" (1 Sep 2017, CC
  BY-SA 4.0), under the shed; Sean Mendis, "9GAAB-DGAA" (19 Sep 2012, CC BY-SA 4.0), Terminal 1's airside canopy.
- Kobina's pictures of Terminal 3 (about 2019 and 2024): the tower is cream now, its cab dark green; Terminal 2's
  airside and the low block, far off, light coloured.
- GACL's photos of the 2025 refit (interiors only), and news reports from 2018 to 2025 for the dates and uses.
- The satellite: Google 2026 (0.07 to 0.15 m a pixel) and Esri (0.3 m), with OSM's outlines; Open Buildings 2.5D (2023)
  for relative heights.

## How the sizes were read

- **Plan.** OSM, in the airport's own frame (Terminal 3's pier bearing, 22.8 deg): every outline here is square to it
  within half a metre. The imagery sits about 6 m north-west of OSM; it was resampled into the frame with that taken
  out, and the roofs read from it: the landside block and the pavilion's square roof (26.5 x 24.5 m, across the main
  hall's landside wall), the main hall's raised central bay and its roof lights, the airside roof's vent row, the south
  end's blocks and the helipad, Terminal 1's canopy.
- **Heights.** Renders from the Street View panoramas' positions laid over the 2016 frames. The viewer's field is 120
  deg across (its `fov` is vertical); with that the shed, the pavilion, the south-west block and the tower line up to a
  few pixels. Over the forecourt: the shed's roof 7.6 m, the landside wall 14 m, the landside block 14.5 m, the
  pavilion's eaves 19.5 m at the middle of each side and 21.9 m at the tips, the south-west block 23.5 m. The tower's
  block is 24 m and its cab's roof 36.5 m: a five-floor block, as the 2016 and 2024 views show (Gq777's 2007 photo shows
  four floors over the ground floor, but its foot is hidden). The airside face, from Dohmen's photo: the baggage floor
  2.1 m, the canopy band to 4.7 m, the glazing to 8.5 m, the band that carried the letters to 10.4 m over the apron.
  Terminal 1 is 9 m (Street View). The 2.5D raster agrees within 1 to 3 m except the shed (it reads 9 m).

## What the model has

- **Terminal 2's main hall.** The beige landside wall with a few square windows and a white coping, its glazed doors
  under a slim white canopy on posts, a lawn strip in front; the raised central bay with its roof lights and a plant
  well; the airside bay with its vent cowls; the airside face as in 2009: a dark baggage floor between cream piers under
  a ribbed canopy on posts with a cream ribbed fascia, a glazed storey with heavy piers every 7.8 m and a transom, a deep
  cream band (the letters it carried are left out) and a white coping; a gate box through the canopy; the white north
  block with ribbon windows high on its landside and north faces and an entrance canopy.
- **The landside block and the pavilion.** The terracotta front, 0.8 m proud, its north end rounded back to the stone
  box; a ribbon of windows under a sunshade fin near its top, a shorter finned ribbon low at its south end, the framed
  window box, a glazed ground floor under it; the cream stone box with its joints and doors; the kente brick wall behind
  it (a generated pattern of buff and red-brown bricks); a low service box and an annex in the notch. On top, the
  pavilion: a kente box, a glazed clerestory with dark mullions, posts at its corners, and the roof: a square whose
  eaves sag in the middle of each side and sweep up to the corners, a slight crown, a deep grey-green lip and a dark
  underside.
- **The south end.** The dark grey south-west block with its big curtain wall in a proud frame, a band of glazing
  under its roof, the taller stair core at its north end, a plant penthouse; the cream helipad block with three ribbons
  of windows and the ring and H on its dark roof; the low white block out to the apron with ribbon windows, stepped in
  three where the ground rises.
- **The control tower.** A glazed ground floor, five floors of white-framed windows between cantilevered slab bands
  (the roof slab deeper), the shaft with a slot window, the cab's dark-green glazing between white posts under a wide
  white roof, masts, and the steel fire stair on its apron side. Cream, as it is now.
- **The arrivals shed.** A flat dark roof with a white fascia and beamed soffit on 20 round columns clad in blue to 4.4
  m; a narrow white room across its north end on a terracotta base, with blue-framed windows and a blank billboard
  frame on its west end; the arrivals hall's shopfront under a dark band; the pizza kiosk and a glazed kiosk on its west side.
- **Terminal 1.** Two white storeys with a slab band; glazed bays on the ground floor, window groups on the upper floor;
  a low metal roof behind the parapet; four antennas; the tan corrugated canopy along its airside on posts and beams.
  The marquee tent on its west face in 2016 is gone from the 2026 imagery and is left out. The plant room between the
  terminals with its air-conditioning units.
- **The grounds.** Paving along the departures curb, in front of the south-west block and under the landside canopy,
  the lawn strip, paving under the shed and along its west side, Terminal 1's footway; the covered walk from Terminal 2
  out to the apron on posts. Planted through the game's vegetation (22): four small trees in the lawn strip, the big
  tree in the notch by the kente wall, eleven shrubs along the shed's west footway, a conifer, a palm and four shrubs in
  the bed at its north-west corner.

## Guessed

- Every height, to 1 or 2 m.
- The airside face's colour today: cream. Dohmen's 2009 photos show a red-brown band and a green canopy roof; the tower
  has been repainted from terracotta to cream since and Kobina's far view shows the face light, so the face is cream
  with a pale ribbed canopy.
- The north block, the gate box, the helipad block's and the low block's facades (from the roofs and far views only).
- What stands under the shed, and its column grid (5 x 4 by the photos' rhythm).
- Terminal 1's airside below its canopy; its facades are as in 2016.
- The pavilion's exact curve (fitted to the 2009 and 2016 photos), the kente pattern, the terracotta block's windows'
  count.

## Grounding

The game's terrain rises about 6 m here, from the landside's south-west (3.8 m under the anchor's ground) to the apron
at the north end (3.7 m over it). Terminal 2 stands rigid at the anchor's ground with its landside on the forecourt
(1.3 m under the anchor, 3.0 m at the south-west block) and its airside on the apron (1.6 m over it, 2.4 m at the north
end), so its floors step as Terminal 3's do; its walls run 6.5 m under the anchor. Terminal 1, the shed, the tower and
the low block's three pieces each stand on the mean ground under them; the paving and the covered walk follow the
terrain.

## Numbers

13,355 triangles, GLB 747 KB, 16 objects and 43 looks (the runtime merges them into one opaque and one glass mesh). No
textures. Not yet measured in the game: it is drawn once registered.
