# Ballast with depth

- **Stone size**: EN 13450 32/50 ballast, one supplier's typical grading: 70 to 99% passes 50 mm, 1 to 25% passes 31.5 mm
  ([Holcim](https://www.holcim.co.uk/sites/uk/files/docs/hol8049_rail-ballast-tds-v1.pdf)). Which grading Tema to Mpakadan
  used: not found.
- **Our scan** (Poly Haven `gravel_stones`, CC0, 2 x 2 m): 3,143 height peaks in the tile, a mean spacing of 36 mm
  [measured here]. At 2.3 m a tile, 41 mm. No Poly Haven or ambientCG scan is tagged as ballast except `terrain_red_01`
  (tagged "railroad", a red earth), so his pick stays.
- **Techniques, costs, what games do**: `docs/research/stone-surfaces/03-depth-techniques.md`. In short, POM on the top
  settings only ([GTA V](https://www.nvidia.com/en-us/geforce/news/grand-theft-auto-v-pc-graphics-and-performance-guide/)),
  close range, no change to outlines. RDR2 draws footprints and wheel tracks into its terrain's POM height
  ([frame study](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2/)). How any AAA game draws ballast: not
  found.
- **Refining the hit**: linear steps then a refinement; relaxed cone stepping needs a prepared map
  ([GPU Gems 3, ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)).
- **Our measured costs** (M3 Pro, 25 Oct 2026, laterite): High 8 steps +0.48 ms worst pose (+0.22 at 6 steps over 16
  pairs), 2 reads +0.02 to +0.06; Ultra 12 steps +0.32 looking down. Ballast itself has never been timed.
- The page's viewer is a stand-in: its own shader, our scan, up to 28 steps. It shows the look and says nothing of cost.
