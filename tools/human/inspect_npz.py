"""List what a downloaded .npz holds (names, shapes, dtypes, value ranges), without unpickling anything.

    node tools/py.mjs tools/human/inspect_npz.py <file.npz>
"""
from __future__ import annotations

import sys

import numpy as np

if len(sys.argv) != 2:
    sys.exit(__doc__)
with np.load(sys.argv[1], allow_pickle=False) as z:
    for k in sorted(z.keys()):
        a = z[k]
        rng = ""
        if a.size and a.dtype.kind in "fiu":
            rng = f"  [{a.min():.4g} .. {a.max():.4g}]"
        elif a.dtype.kind in "SU" and a.size <= 8:
            rng = f"  {a.tolist()}"
        print(f"{k:40s} {str(a.dtype):10s} {str(a.shape):24s}{rng}")
