# The desk: what each control does, and the rules

Source: Deutsche Bahn's driver's manual for class 640, 493.0640, 1 Feb 2006
([PDF, German](http://users.fini.net/~bersano/Allemand-German/Baureihe%20640%20(Deutsche%20Bahn%20DB%20German%20railways%20manual%20Microsoft%20Train%20Simulator%20MSTS%20Trainz%20Loksim%20ProTrain%20Zusi%20Eisenbahn.exe).pdf)),
read as text; its pictures were not seen. **Another maker's train**: it gives functions and rules for our Link desk, whose
layout comes from the class 632 photos. The Link's own manual: not found.

- **Desk** (pages 13 to 17): one power and brake lever with the vigilance button in it (47); a separate driver's brake
  valve (48); direction switch (5); door selector (8); engine start and stop (37); parking brake on, red, and off, green
  (38, 39); magnetic brake (28); sand (29); high and low beam (10); cab light (14); saloon light (45); wiper and washer
  (41, 40); windscreen heating (11); instrument dimmer (26); announcement (50); speed dial (23); two double gauges, main
  reservoir and brake pipe (21), and brake cylinders (24); red emergency mushroom at the far right.
- **Warning lamps** (page 18): slipping or sliding, stop requested, vigilance, doors, high beam, fault, magnetic brake,
  traction lock, holding brake (over 2 bar), direction fault, brake test.
- **Doors** (pages 26 to 28): the driver releases, passengers open; a door shuts after about 3 s with nobody in it; the
  door lamp is out when released, blinks while closing, steady when shut and locked. **No power until all are shut.**
- **Starting** (pages 42, 43): on the level up to 60% of the lever is enough, more on a climb; after coasting, wait 2 to
  3 s before asking for more.
- **Braking** (pages 43, 44): the lever blends air brake, retarder and magnetic brake; the holding brake comes on below
  3 km/h; the magnetic brake drops out below 20 km/h in an emergency stop.
- **Vigilance**: every 30 s a lamp, a buzzer 2.5 s later, the brake after 2.5 s more (December's 04, section 3.2).

The page's desk, checked by `check.mjs`: 0 to 30 km/h 13.4 s, to 100 km/h 78 s in 1.36 km; from 100 km/h a full brake
408 m, emergency 315 m. December's estimates were 12 s, 80 s, 440 m and 340 m. It simplifies: no brake pipe, grades or
curves, and it holds the magnetic brake to a stand.
