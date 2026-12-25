#!/bin/sh
# The person in the water in the full game at Labadi and in its lagoon, a preset a turn of the page (about 5 minutes).   sh tools/swim/gamering.sh [preset ...] [--only=1,2,3]
# Pictures: docs/screens/look/swim/g_<preset>_...; sheets: gs-<preset>-1.jpg, -2.jpg, -3.jpg
cd "$(dirname "$0")/../.." || exit 1
ONLY=1,2,3; P=
for a in "$@"; do case $a in --only=*) ONLY=${a#--only=};; *) P="$P $a";; esac; done
# (not while another session is half way through an edit: the page would not load, or load half of it)
whole() { n=0; until npx tsc --noEmit >/dev/null 2>&1; do n=$((n + 1)); [ $n -gt 40 ] && { echo "the tree does not type-check"; return 1; }; sleep 20; done; }
sheet() {
  out=$1; pre=$2; shift 2; set -- $(for v in "$@"; do f=docs/screens/look/swim/${pre}_$v.jpg; [ -f "$f" ] && echo "$v=$f"; done)
  [ $# -gt 0 ] && uv run --no-project --with pillow python tools/sheet.py "$out" 3 "$@"
}
S1="tread:side@2,over@3 calm:side@3 fast:side@2.5,game@3.6 under:under@2.5,game@3.2 stand:game@4.5 wade:side@4,game@8"
S2="dive:wide@0.7,wide@1.2,game@4 canoe:quarter@1.2,quarter@2,quarter@2.8,quarter@3.6,game@6 boat:quarter@1.5,quarter@2.6,quarter@3.8,game@6"
S3="ski:side@2.6,quarter@4,side@8,game@10 lagoon:tread:side@2,game@3 lagoon:fast:side@3 lagoon:under:game@3.2"
for p in ${P:-low medium high ultra}; do
  acts=; for k in $(echo "$ONLY" | tr ',' ' '); do eval "acts=\"\$acts \$S$k\""; done
  for a in $acts; do b=$(echo "${a%:*}" | tr ':' '_'); rm -f docs/screens/look/swim/g_${p}_${b}_*; done
  whole && TURN_WAIT=${TURN_WAIT:-14000} sh tools/swim/withpage.sh node tools/swim/swimgame.mjs --q=$p --limit=420 $acts
  sheet docs/screens/look/swim/gs-$p-1.jpg g_$p tread_side2 tread_over3 calm_side3 fast_side2.5 fast_game3.6 under_under2.5 under_game3.2 stand_game4.5 wade_side4 wade_game8
  sheet docs/screens/look/swim/gs-$p-2.jpg g_$p dive_wide0.7 dive_wide1.2 dive_game4 canoe_quarter1.2 canoe_quarter2 canoe_quarter2.8 canoe_quarter3.6 canoe_game6 boat_quarter1.5 boat_quarter2.6 boat_quarter3.8 boat_game6
  sheet docs/screens/look/swim/gs-$p-3.jpg g_$p ski_side2.6 ski_quarter4 ski_side8 ski_game10 lagoon_tread_side2 lagoon_tread_game3 lagoon_fast_side3 lagoon_under_game3.2
done
