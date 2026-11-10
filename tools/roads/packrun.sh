#!/bin/zsh
# Pack a run root (tools/roads/mkrun.sh) into a staging folder of its own: never into public/data/v1 (pack.run deletes
# the packs it finds in its output folder, and a run root's public/data/v1 links to the live data).
#   tools/roads/packrun.sh NAME          -> $RUNS/NAME/stage/v1
set -e
S=${RUNS:-/private/tmp/accra-runs}
R=$S/$1
OUTD=$R/stage/v1
rm -rf $OUTD; mkdir -p $OUTD
cd $R/pipeline && .venv/bin/python -c "
from pathlib import Path
import accra_pipeline.pack as p
p.OUT = Path('$OUTD')
p.run()
"
echo "packed $R -> $OUTD"
