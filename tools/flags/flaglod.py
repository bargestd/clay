"""The flags' level switches (tools/flags/flaglod.mjs took the shots, the camera and the clock still): per switch, how
the flag's own pixels (where it differs from the same view without flags) change across it (in -> out) against the
octaves' fade alone (in -> beside): the mean change (0..255) and the share of the flag's pixels that change by more
than 12. A pop shows as the first pair well above the second."""
import sys
from pathlib import Path
from PIL import Image, ImageChops

d = Path(sys.argv[1] if len(sys.argv) > 1 else "docs/screens/flags-lod")
L = lambda p: Image.open(p).convert("L")


def change(a, b, mask):
    x = list(ImageChops.difference(L(a), L(b)).getdata())
    px = [x[i] for i in mask]
    return sum(px) / max(1, len(px)), sum(1 for p in px if p > 12) / max(1, len(px))


for k in range(5):
    i, o, s, n = (d / f"switch{k}-{t}.png" for t in ("in", "out", "beside", "none"))
    if not n.exists():
        continue
    m = [j for j, p in enumerate(ImageChops.difference(L(i), L(n)).getdata()) if p > 12]
    (ca, fa), (cb, fb) = change(i, o, m), change(i, s, m)
    print(f"level {k} -> {k + 1}: the flag {len(m):6d} px; across the switch {ca:5.1f} mean, {fa * 100:4.1f}% changed; the fade alone {cb:5.1f}, {fb * 100:4.1f}%")
