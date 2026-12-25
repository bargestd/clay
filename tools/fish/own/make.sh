#!/bin/sh
# Our own fish made: their photos made ready (pics.py), each built in Blender (make.py) in a process of its own at the lowest priority, and drawn from six sides
# (view.py) for looking at.   sh tools/fish/own/make.sh [ids]   ->  models/fish-own/making/public/fish/v2/<id>.glb, models/fish-own/views/<id>.png
cd "$(dirname "$0")/../../.." || exit 1
M=$PWD/models/fish-own/making; B=/Applications/Blender.app/Contents/MacOS/Blender; O=tools/fish/own; V=$PWD/models/fish-own/views
mkdir -p "$V" "$M/scripts/fishgen/logs"
uv run --no-project --with numpy --with opencv-python-headless python -I $O/pics.py models/fish-own/photos "$M/refs/fish" || exit 1
for id in ${*:-white hammerhead marlin catfish mudfish}; do
  ( nice -n 15 $B -b --factory-startup -P $O/make.py -- "$M/scripts/fishgen" "$id" > "$V/$id.log" 2>&1; nice -n 15 $B -b --factory-startup -P $O/view.py -- "$V/$id.png" "$M/public/fish/v2/$id.glb" >> "$V/$id.log" 2>&1; grep -h "FISHSTATS\|FISHFAIL\|Error" "$V/$id.log" | cut -c1-200 ) &
done
wait
