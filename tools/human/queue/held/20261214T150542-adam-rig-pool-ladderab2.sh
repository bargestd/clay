#!/bin/zsh
# owner: local_3f748ef9-2339-4b7c-a8a5-d3db944e3b96
# what: ladderab's edge and 45 m parts again (20 m is done), every page with &walk=old (the walk before CrowdWalk, the same on both sides; fcdecd6's kernel crashed the first run): old High (?captake=0&ladder=ts, caps 1/6/16, lines x1) against new High (CAP 2x for 4 s, accra-ladder, caps 1/8/20), old Ultra (?captake=0&ladder=ts, lines x1) against new Ultra (lines x1.5); 60 people, street_bench, one snapshot, pages A B C D D C B A, 5 rounds of 240 frames a page, as before
# timeout: 50
# reply: every summary line of the log (one a variant a camera: frame p50/p99/worst, main ms, draws, tris, and the "ladder:" part: below their height's level, level changes a minute, into or out of L0 a minute), any page errors, and the two json paths
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
R=/private/tmp/claude-501/s/705226106435/scratchpad/rig
SNAP=$R/snap6
NODE=(/opt/homebrew/bin/node --no-turbo-fast-api-calls)
PORT=4432
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then echo "port $PORT busy"; exit 1; fi
rm -rf $SNAP; mkdir -p $SNAP
git -C $REPO archive HEAD engine tools package.json tsconfig.json vite.config.ts index.html | tar -x -C $SNAP
rsync -a $REPO/src $REPO/apps $SNAP/
cp $REPO/tools/human/street_bench.mjs $SNAP/tools/human/street_bench.mjs
ln -s $REPO/node_modules $SNAP/node_modules
ln -s $REPO/public $SNAP/public
mkdir -p $SNAP/docs/perf
echo "snapshot $(du -sh $SNAP | cut -f1) at $(date -u +%FT%TZ), HEAD $(git -C $REPO rev-parse --short HEAD); load $(sysctl -n vm.loadavg)"
grep -n "export const CAP" $SNAP/src/human/ladder.ts
grep -n "^const WALK = " $SNAP/apps/sandbox/street-life.ts
cd $SNAP
V='q=high&captake=0&ladder=ts&linescale=1&qset=humanLadder:1/6/16/160/1300;q=high;q=ultra&captake=0&ladder=ts&linescale=1;q=ultra'
for C in edge:'' 45m:0,1.7,45,0,1.1,0; do
  T=${C%%:*}; P=${C#*:}
  "${NODE[@]}" tools/human/street_bench.mjs --tag=ladderab2-$T --people=60 --levels=ladder --settle=8000 --rounds=5 --port=$PORT \
    --query='walk=old' ${P:+--camera=$P} --variants="$V"
  echo "load after $T $(sysctl -n vm.loadavg)"
done
mkdir -p $R/results
cp $SNAP/docs/perf/*-street60-ladderab2-*.json(N) $R/results/ && ls -l $R/results/*street60-ladderab2-*.json(N)
