"""The State Banquet Hall in the State House compound: the twin of Parliament House's pavilion across the drive from
State House's gate to Job 600, built with the same `pavilion` (blender/landmarks/parliament_house.py). OSM has it as an
unnamed square (way 881616803, 55.2 m a side; its "Banquet Hall" name sits on a small building west of it).

References (looked at only; docs/hero/landmarks/parliament-house.md): visitors' photos on Google Maps (from the air with
Job 600 behind, Oct 2016: the glazed front to the drive with broad steps, louvres on the other faces, a pale sand roof;
the front, Jun 2019); Commons "Ghana Job 600.jpg" (Fkoku, 2017), the pavilion left of the drive.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import accra as A  # noqa: E402
from parliament_house import pavilion  # noqa: E402

A.reset()
# (not a "mid" group: that stands on the mean ground of its box, whose far corners lie up the bank to the north, and the hall
# and its stair hung 1.5 m over the drive, 25 Dec 2026. On the lowest ground the stair meets the lawn, and uphill the ground
# comes 2.3 m up the 3.1 m of render under the basement's windows)
pavilion("banq", (0.0, 0.0), (0.7414, -0.6711), 27.6, A.op("ribbed", "#cbbf9f", rough=0.5, metal=0.3, wear=0.35),
         {'+u': 'glass', '-v': 'louvre', '+v': 'louvre', '-u': 'louvre'},
         steps=[('+u', 0.0, 16.0, 7.0)])
A.export("banquet-hall")
