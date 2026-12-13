"""Round-trip check of the HTGT format on random sparse targets (no downloads needed).

    node tools/py.mjs tools/human/test_htgt.py

Prints the worst error against the bound for each case and exits non-zero on any failure.
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from htgt import DROP, Target, read_bundle, sparsify, write_bundle  # noqa: E402

if "--fixture" in sys.argv:
    # the small file wasm/accra-human's tests read, so Rust checks what Python writes (src/htgt.rs)
    from htgt import lowbias32  # noqa: E402
    pos = np.arange(24, dtype=np.float32) * np.float32(0.5)
    fx = [Target(np.array([2, 5]), np.array([[0.001, -0.002, 0.003], [0.0, 0.004, 0.0]])),
          Target(np.array([0, 1, 7]), np.array([[0.01, 0, 0], [0, 0.02, 0], [0, 0, -0.03]])),
          Target(np.zeros(0, np.int64), np.zeros((0, 3)))]
    out = Path(__file__).resolve().parents[2] / "wasm" / "accra-human" / "tests" / "data" / "fixture.htgt"
    out.parent.mkdir(parents=True, exist_ok=True)
    write_bundle(out, fx, 8, lowbias32(pos.view(np.uint32)))
    print(f"wrote {out} ({out.stat().st_size} bytes)")
    sys.exit(0)

rng = np.random.default_rng(20261120)
N = 13380
cases = {
    "tiny (sub-mm face detail)": 0.0008,
    "regional (cm)": 0.02,
    "macro (tens of cm)": 0.35,
}
targets, sources = [], []
for name, amp in cases.items():
    n = int(rng.integers(200, 6000))
    idx = rng.choice(N, n, replace=False)
    d = rng.normal(0, amp / 3, (n, 3))
    t = sparsify(idx, d)
    targets.append(t)
    sources.append((idx, d))
targets.append(Target(np.zeros(0, np.int64), np.zeros((0, 3))))  # an empty target must survive too

ok = True
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / "t.htgt"
    info = write_bundle(path, targets, N, 0xDEADBEEF)
    head, back = read_bundle(path)
    assert head["baseCount"] == N and head["baseCheck"] == 0xDEADBEEF and head["targets"] == len(targets)
    for (name, _), (idx, d), t, (ri, rd), meta in zip(list(cases.items()) + [("empty", 0)], sources + [(None, None)], targets, back, info["targets"]):
        if idx is None:
            good = len(ri) == 0
            print(f"{name:28s} count 0 -> {len(ri)}  {'ok' if good else 'FAIL'}")
            ok &= good
            continue
        dense = np.zeros((N, 3)); dense[idx] = d
        got = np.zeros((N, 3)); got[ri] = rd
        err = float(np.abs(dense - got).max())
        bound = max(meta["scale"] / 2 + 1e-9, DROP)
        good = err <= bound and np.all(np.diff(ri) > 0)
        ok &= good
        print(f"{name:28s} n {len(idx):5d} -> {len(ri):5d}  max err {err * 1e3:.5f} mm  bound {bound * 1e3:.5f} mm  {'ok' if good else 'FAIL'}")
    print(f"bundle {info['bytes']} bytes for {sum(len(t.idx) for t in targets)} moved vertices "
          f"({info['bytes'] / max(1, sum(len(t.idx) for t in targets)):.2f} B each)")
print("HTGT round trip:", "OK" if ok else "FAILED")
sys.exit(0 if ok else 1)
