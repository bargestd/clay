#!/bin/zsh
# A run root for the pipeline that writes nothing in the shared tree: RUN/pipeline (a copy of the package; the cache
# symlinked but for the stage files a run writes), RUN/public/data/v1 (symlinks but for what a run writes), RUN/src,
# RUN/tools linked, RUN/blender/sites copied (the roads stage writes site files there).
#   tools/roads/mkrun.sh NAME        (RUNS=<dir> to choose where; default /private/tmp/accra-runs)
# (copies are APFS clones, cp -c: no disk until a run writes them; 16 Nov 2026)
# then, e.g.: cd $RUNS/NAME/pipeline && GRADE_OUT=$RUNS/NAME/public/data/v1/grade.bin .venv/bin/python -m accra_pipeline.run roads
set -e
T=/Users/kobina/WebstormProjects/accra-above-1-files
S=${RUNS:-/private/tmp/accra-runs}           # where run roots go (outside the repo): RUNS=... mkrun.sh NAME
R=$S/$1
rm -rf $R; mkdir -p $R/pipeline/cache/stage $R/public/data/v1 $R/blender $R/public $R/docs
cp -cR $T/pipeline/accra_pipeline $R/pipeline/
rm -rf $R/pipeline/accra_pipeline/__pycache__
cp $T/pipeline/pyproject.toml $T/pipeline/uv.lock $T/pipeline/sources.lock.json $R/pipeline/
ln -s $T/pipeline/.venv $R/pipeline/.venv
for f in $T/pipeline/cache/*; do b=$(basename $f); [[ $b == stage ]] || ln -s $f $R/pipeline/cache/$b; done
for f in $T/pipeline/cache/stage/*; do b=$(basename $f); case $b in roads.pkl|clear.pkl|walls.pkl) cp -c $f $R/pipeline/cache/stage/$b;; *) ln -s $f $R/pipeline/cache/stage/$b;; esac; done
for f in $T/public/data/v1/*; do b=$(basename $f); case $b in grade.bin|signals.json|traffic.bin|ways.json|ways-edit.json|ways-baked.json|walkroom.bin) cp -c $f $R/public/data/v1/$b;; *) ln -s $f $R/public/data/v1/$b;; esac; done
for d in edits; do ln -s $T/public/$d $R/public/$d; done
ln -s $T/src $R/src; ln -s $T/tools $R/tools; ln -s $T/node_modules $R/node_modules
cp -cR $T/blender/sites $R/blender/sites
for d in landmarks lib; do ln -s $T/blender/$d $R/blender/$d; done
echo "run root $R"
