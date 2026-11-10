#!/bin/zsh
# A data folder to look at a run with ?data=NAME: public/data/NAME (git-ignored): the run's staged packs and manifest
# (tools/roads/packrun.sh) and what its stages wrote (grade.bin, traffic.bin, signals.json, ways*.json) copied in (the
# dev server serves no link that leaves the project), links to the live v1 for everything else. It removes nothing:
# give a new NAME, or delete the old folder by hand first.
#   tools/roads/mkview.sh NAME [RUN]        (RUN defaults to NAME; RUNS=<dir> where the run roots are)
set -e
T=/Users/kobina/WebstormProjects/accra-above-1-files
S=${RUNS:-/private/tmp/accra-runs}
R=$S/${2:-$1}
V=$T/public/data/$1
if [[ -e $V ]]; then echo "$V exists: delete it first or pick another name"; exit 1; fi
mkdir -p $V
for f in $T/public/data/v1/*; do
  b=$(basename $f)
  if [[ $b == packs || $b == manifest.json ]] && [[ -e $R/stage/v1/$b ]]; then cp -R $R/stage/v1/$b $V/$b
  elif [[ $b == (grade.bin|traffic.bin|walkroom.bin|signals.json|ways.json|ways-edit.json|ways-baked.json) ]] && [[ -e $R/public/data/v1/$b ]]; then cp $R/public/data/v1/$b $V/$b
  else ln -s $f $V/$b
  fi
done
echo "view: ?data=$1 -> $V"
