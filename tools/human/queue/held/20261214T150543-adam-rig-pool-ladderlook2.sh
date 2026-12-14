#!/bin/zsh
# owner: local_3f748ef9-2339-4b7c-a8a5-d3db944e3b96
# what: no timing, every page with &walk=old (fcdecd6's kernel crashed ladderab; replaces the held ladderlook): (1) the toggle fix in the page, 60 s a scene, camera still: a camera 4.5 m from a standing woman with 40 people walking round, on High (two women) and on Ultra, and the playground's own camera with 40 people; every level change counted (hers must be 0); (2) the levels at the new distances, looked at: 60 people from the plaza's edge, 20 m and 45 m, old against new on High (caps 1/6/16, the pick before) and Ultra (lines x1, the pick before), two shots a scene with each person's level
# timeout: 50
# reply: every summary line (frames, level changes a minute, into or out of L0 a minute, standers, her), any page errors, and the shots' folder
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
R=/private/tmp/claude-501/s/705226106435/scratchpad/rig
SNAP=$R/snap7
NODE=(/opt/homebrew/bin/node --no-turbo-fast-api-calls)
PORT=4433
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then echo "port $PORT busy"; exit 1; fi
rm -rf $SNAP; mkdir -p $SNAP
git -C $REPO archive HEAD engine tools package.json tsconfig.json vite.config.ts index.html | tar -x -C $SNAP
rsync -a $REPO/src $REPO/apps $SNAP/
cp $R/ladder/ladderrec.mjs $SNAP/tools/human/ladderrec.mjs
ln -s $REPO/node_modules $SNAP/node_modules
ln -s $REPO/public $SNAP/public
echo "snapshot $(du -sh $SNAP | cut -f1) at $(date -u +%FT%TZ); load $(sysctl -n vm.loadavg)"
grep -n "export const CAP" $SNAP/src/human/ladder.ts
rm -rf $R/ladder/rec2 $R/ladder/look2
cd $SNAP && "${NODE[@]}" tools/human/ladderrec.mjs $R/ladder/rec2 $PORT \
  'her40|people=40&q=high&walk=old|stander:0:4.5|60' \
  'her40b|people=40&q=high&walk=old|stander:1:4.5|60' \
  'her40u|people=40&q=ultra&walk=old|stander:0:4.5|60' \
  'def40|people=40&q=high&walk=old|default|60'
echo "load between $(sysctl -n vm.loadavg)"
O='captake=0&ladder=ts'
cd $SNAP && SHOTS=5 "${NODE[@]}" tools/human/ladderrec.mjs $R/ladder/look2 $PORT \
  "hiEo|people=60&q=high&walk=old&$O&qset=humanLadder:1/6/16/160/1300|default|10" \
  'hiEn|people=60&q=high&walk=old|default|10' \
  "hi20o|people=60&q=high&walk=old&$O&qset=humanLadder:1/6/16/160/1300|at:0,1.7,20,0,1.1,0|10" \
  'hi20n|people=60&q=high&walk=old|at:0,1.7,20,0,1.1,0|10' \
  "ul20o|people=60&q=ultra&walk=old&$O&linescale=1|at:0,1.7,20,0,1.1,0|10" \
  'ul20n|people=60&q=ultra&walk=old|at:0,1.7,20,0,1.1,0|10' \
  "ul45o|people=60&q=ultra&walk=old&$O&linescale=1|at:0,1.7,45,0,1.1,0|10" \
  'ul45n|people=60&q=ultra&walk=old|at:0,1.7,45,0,1.1,0|10'
echo "load after $(sysctl -n vm.loadavg)"
ls -la $R/ladder/rec2 $R/ladder/look2
