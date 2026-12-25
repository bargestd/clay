"""A fried mackerel for the food tables' tray, 25 Dec 2026: the sea's own (the Fish Kit's, CC0; tools/trade/kitfish.py), its head off, its
skin fried brown, taken down by Kobina's remesher (remesh.mjs) and its look baked on what is left. (Before: a scan that came with no licence.)

  uv run --no-project --with numpy --with pillow --with scipy python tools/trade/stands/fish.py
  -> pipeline/cache/trade/stands/src/fish_{near,mid}.bin and _{color,normal,orm}.rgba, for pictures.py and pieces.py

The tail towards -x and the cut end towards +x, one side up (+y); as long as LONG, its middle on 0."""
import subprocess

from kit import *  # noqa: F401,F403

import kitfish  # noqa: E402
from common import acs1  # noqa: E402

LONG = 0.26
FLAT = 0.82                                                    # (it sinks a little in the pan, gutted: as round as in the sea it looks a stick)
LEVELS = ('near:132:256', 'mid:29:128')                         # (triangles, its picture's side in px)
H = 1024


if __name__ == '__main__':
    P, T, _, c, high, rough, _ = kitfish.load('mackerel-fried')
    p = P.reshape(-1, 3) * LONG / np.ptp(P[..., 0])
    q, t = np.stack([p[:, 0], FLAT * (p[:, 2] - p[:, 2].min()), -p[:, 1]], 1), T.reshape(-1, 2)      # (on its side: turned, not mirrored)
    _, first, i = np.unique(np.round(np.concatenate([q * 20000, t * 8000], 1)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    i = i.reshape(-1, 3)
    i = i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
    print('box', np.round(np.ptp(q, axis=0), 4), len(i), 'triangles')
    acs1(SRC / 'fish_src.bin', q[first], t[first], i.reshape(-1), np.zeros(len(i)))
    n = kitfish.slope(size(high, H, H), 0.35)
    put = lambda k, a: (SRC / f'fish_{k}.rgba').write_bytes(np.round(np.concatenate([np.clip(a, 0, 1), np.ones((H, H, 1))], -1) * 255).astype(np.uint8).tobytes())
    put('albedo', srgb(size(c, H, H)))
    put('normal', np.concatenate([n, np.sqrt(np.clip(1 - (n ** 2).sum(-1, keepdims=True), 0, 1))], -1) / 2 + 0.5)
    put('orm', np.stack([np.ones((H, H)), np.clip(size(rough, H, H), 0.2, 0.9), np.zeros((H, H))], -1))
    subprocess.run(['node', str(Path(__file__).with_name('remesh.mjs')), str(SRC), 'fish', *LEVELS], check=True)
    for f in ('src.bin', 'albedo.rgba', 'normal.rgba', 'orm.rgba'):
        (SRC / f'fish_{f}').unlink()                            # (what the remesher was handed: made again in a second)
