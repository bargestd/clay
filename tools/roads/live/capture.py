"""The classifier's training pairs from the whole city, as the roads stage takes them (its first ~40 s), for the live
road preview (core.Live.training). Run in a root of its own (root.make), whose edits the server has written (the
baked ones) and whose stage holds the whole city's inputs:

    python tools/roads/live/capture.py CROOT OUT

The stage is stopped where it would train the classifier; its pairs (way id, features, label, prior, ...) go to OUT.
"""
import pickle
import sys
from pathlib import Path

croot, out = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(croot / "pipeline"))
import accra_pipeline.roads as roads  # noqa: E402  (the capture root's copy, with the preview's hooks)


class Got(Exception):
    pass


class Take:
    def training(self, ids, X, y, P, L, F):
        raise Got((list(ids), list(X), list(y), list(P), list(L), list(F)))

    def cells(self, cells):
        return cells

    def context_only(self, cell):
        return False


roads.LIVE = Take()
try:
    roads.run()
except Got as g:
    tmp = out.with_suffix(".tmp")
    with open(tmp, "wb") as f:
        pickle.dump(g.args[0], f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.rename(out)
    print(f"capture: {len(g.args[0][0])} training pairs", file=sys.stderr)
    sys.exit(0)
sys.exit("capture: the stage ran to its end without training the classifier")
