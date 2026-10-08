# Street 3, last part: the N4 to Legon and the University of Ghana campus core (M5 Track B)

From the Tetteh Quarshie Interchange north on J.J. Rawlings Avenue (N4) through Shiashie and East Legon to Legon, and
the campus core within 450 m of the Balme Library. Inventory and map: `inventory.json`, `inventory.md`, `map.png` here
(`tools/hero/inventory.py n4-legon --road=N4 --buffer=130 --clip=5.6180,-0.1880,5.6500,-0.1660
--circle=5.6520,-0.1870,450`): 797 buildings, 14 of 15 m and more, 137 of 8-15 m. Specs: `src/hero/areas/n4Legon.ts`.

## N4 frontage (Street View on the N4, Sept 2024; look only)

Only what was seen is authored; the rest of the frontage stays procedural (it is mostly two- to four-storey villas and
apartment blocks behind walls and trees):
- Gulf House, Shiashie: a sand-coloured six-storey block, a reddish-brown lift tower (5.62894,-0.17672 h262).
- The unfinished concrete frame by the Shiashie footbridge (5.62769,-0.17650 h80).
- Light-blue blocks with grey hip roofs and arched ground floors, and Hotel Obama behind them; the white five-storey
  block north of them (5.63301,-0.17694 h60).
- Cream apartments with a terracotta hip roof, and the dark grey-blue block beside them (5.63715,-0.17739 h80).

## University of Ghana campus core

There is no Street View on the campus roads. The satellite (look only) shows every roof in the core in terracotta, and
Commons photos (Rtevels "Department of Economics.JPG"; Nanakwafoa "University of Ghana Bookshop.jpg", "University of
Ghana - Department of Economics.jpg"; Simon Ontoyin "Legon hall main entrance - panoramio.jpg"; all CC BY-SA 3.0) show
the 1950s Legon style: white render, broad-eaved terracotta hip roofs, dark window frames, loggias and arches. So the
216 buildings within 450 m of the Balme Library are drawn by the procedural kernel with that roof and colour, at the
storeys of the height data, 59 of them named (searchable in Fly-to). The campus has no compound walls round its
buildings: none are generated in the core (`nowalls` on the Balme Library entry). The Balme Library is a landmark.

Next for Legon (with "other places"): the Great Hall and Commonwealth Hall on Legon Hill, the halls of residence
(Legon, Akuafo, Mensah Sarbah, Volta), the main gate; facade detail (loggias, arches, clerestories) beyond what the
procedural shell draws.
