"""Heavy commands of the market sessions, two at a time on the whole machine (19 Dec 2026: 18 GB and 11 cores for five
sessions). Waits for a free place, runs the command niced, gives the place back however it ends.

  python3 tools/trade/slot.py <command> [arguments...]       Blender, the remesher, cargo, basisu
"""
import fcntl
import os
import subprocess
import sys
import time
from pathlib import Path

D = Path(__file__).resolve().parents[2] / 'pipeline/cache/trade/.slots'
D.mkdir(parents=True, exist_ok=True)
files = [open(D / str(k), 'w') for k in range(2)]
t0 = time.time()
while True:
    for f in files:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            continue
        if time.time() - t0 > 2:
            print(f'(waited {time.time() - t0:.0f} s for a place)', file=sys.stderr)
        sys.exit(subprocess.call(sys.argv[1:], preexec_fn=lambda: os.nice(15)))
    time.sleep(0.5)
