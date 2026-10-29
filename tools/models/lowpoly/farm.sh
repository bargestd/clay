#!/bin/sh
# A public folder of links to the live one, with the staged vehicles (stage.py) in place of the live ones:
#   sh tools/models/lowpoly/farm.sh [stage=models/lowpoly-stage]  ->  <stage>/public
set -e
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
STAGE=$ROOT/${1:-models/lowpoly-stage}
P=$STAGE/public
rm -rf "$P"
mkdir -p "$P/data/v1/npc"
for f in "$ROOT"/public/*; do [ "$(basename "$f")" = data ] || ln -s "$f" "$P/"; done
for f in "$ROOT"/public/data/*; do [ "$(basename "$f")" = v1 ] || ln -s "$f" "$P/data/"; done
for f in "$ROOT"/public/data/v1/*; do case "$(basename "$f")" in npc|cars) ;; *) ln -s "$f" "$P/data/v1/" ;; esac; done
for f in "$ROOT"/public/data/v1/npc/*; do case "$(basename "$f")" in vehicles*) ;; *) ln -s "$f" "$P/data/v1/npc/" ;; esac; done
for f in "$STAGE"/v1/npc/vehicles*; do ln -s "$f" "$P/data/v1/npc/"; done
ln -s "$STAGE/v1/cars" "$P/data/v1/cars"
echo "$P"
