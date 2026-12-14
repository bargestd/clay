#!/bin/zsh
# owner: the SIMD side session, now on "people walk through other people" (notes: side-session-notes/.../simd-agent.md), started by local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8
# what: not a timing: the look check of the street playground's walkers at c304049 (a code-only export, node_modules and public linked): ?walk=old at 40 people (the before: overlaps counted, two passing through each other shot), ?walk=rust at 40 and at 60, each 70 s of the page's own time with two walkers held as lone standers: pair-frames under 0.6 m and 0.5 m counted from where the page puts everyone, each walker's seconds stood, and strips (5 shots 0.35 s apart from beside, one from above) of two meeting head on, an overtake, a walker passing a lone stander and a pair, two of each
# timeout: 45
# reply: the log (each run's JSON line: under06, under05, closest, stoodMean, stoodMost, shots); the shots and walk-look.json are in /private/tmp/claude-501/s/406040489868/scratchpad/walk/look1
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
T=/private/tmp/claude-501/s/406040489868/scratchpad/walk/tree-c304049
echo "load at start: $(uptime)"
rm -rf $T; mkdir -p $T
git -C $REPO archive c304049 src apps engine tools package.json tsconfig.json vite.config.ts | tar -x -C $T
for f in $(git -C $REPO ls-tree --name-only c304049 | grep -E '\.(json|ts|mts|mjs|html)$'); do git -C $REPO show c304049:$f > $T/$f; done
ln -s $REPO/node_modules $T/node_modules
ln -s $REPO/public $T/public
cd $T
/opt/homebrew/bin/node --no-turbo-fast-api-calls tools/human/walk_look.mjs --look --runs=old@40,rust@40,rust@60 --secs=70 --out=/private/tmp/claude-501/s/406040489868/scratchpad/walk/look1 --port=4613 2>&1 | grep -v '^    at' | cut -c1-600
ls /private/tmp/claude-501/s/406040489868/scratchpad/walk/look1 | wc -l
echo "load at end: $(uptime)"
