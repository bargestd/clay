#!/bin/sh
# The look check of the person in the water: each preset, at sea in the usual waves and in high ones, in the lagoon, over the water and under it, and a car driven in.
# A preset a turn of the test page (some 5 minutes).   sh tools/swim/ring.sh [preset ...]     sheets: docs/screens/look/swim/r-<preset>..., big-, lagoon-, car-
cd "$(dirname "$0")/../.." || exit 1
sea="tread:side@2,front@2,over@2,-side@2,game@3,back@3 calm:side@2.5,-side@2.5,over@2.5 fast:side@2.5,-left@2.5,game@3 under:-side@2.5,-front@3,game@3.5"
sea="$sea stand:-side@4,-front@4.7,game@5.4 run:side@1.4,side@1.7,side@2.1,-side@2.6,over@3.1,game@4.2 canoe:side@2.2,side@3,near@4.4 ski:side@2.4,left@3.1,side@3.8,back@5"
sea="$sea rock:side@3.7,left@4.5,near@5.4,side@6.4 float:side@19,over@19.7,-side@20.4 climb:side@5.6,left@6.4,side@7.2,near@8"
big="tread:side@2,front@2,over@2,-side@2,game@3,back@3 wade:side@2.5,side@4.5,near@6,front@7.5,game@8.4 calm:side@2.5,-side@2.5,over@2.5 fast:side@2.5,-left@2.5,game@3 canoe:side@2.2,side@3,near@4.4"
lagoon="tread:side@2,front@2,over@2,-side@2,game@3,back@3 stand:-side@4,-front@4.7,game@5.4 run:side@1.4,side@1.7,side@2.1,-side@2.6,over@3.1,game@4.2"
car="car:carside@3.5,carback@6,carside@10,carfront@22,carside@40,-far@52"
# (at rest aboard, balls at the physics' water: the drawn sea should cut each in half, and the hull lie in it to her stripe)
afloat="ski:side@4,side@7,left@9,side@11,back@13,side@15 boat:carside@7,carback@9,carside@11,carfront@13,carside@15,carback@17"
if [ "$1" = --turn ]; then # (inside a turn)
  p=$2; ONLY=${3:-sea,big,lagoon,car,afloat}
  for k in $(echo "$ONLY" | tr ',' ' '); do case $k in
    sea) node tools/swim/shots.mjs $p $sea --name=r-$p --limit=300;;
    big) node tools/swim/shots.mjs $p $big --waves=1.6 --name=big-$p --limit=170;;
    lagoon) node tools/swim/shots.mjs $p $lagoon --lagoon --name=lagoon-$p --limit=150;;
    afloat) node tools/swim/shots.mjs $p $afloat --balls --name=afloat-$p --limit=130;;
    car) node tools/swim/shots.mjs $p $car --name=car-$p --limit=130;;
  esac; done
  exit
fi
ONLY=sea,big,lagoon,car,afloat; P=
for a in "$@"; do case $a in --only=*) ONLY=${a#--only=};; *) P="$P $a";; esac; done
for p in ${P:-low medium high ultra}; do TURN_WAIT=${TURN_WAIT:-14000} sh tools/swim/withpage.sh sh tools/swim/ring.sh --turn $p $ONLY; done
