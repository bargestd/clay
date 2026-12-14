#!/bin/zsh
# owner: the SIMD side session, now on "people walk through other people" (notes: side-session-notes/.../simd-agent.md), started by local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8
# what: a timing at c304049 (a code-only export, node_modules and public linked): (1) the page, uncapped, 60 people: the walking's main-thread ms a frame (window.__walkMs: walk() or the new crowdStep, the rigs' updates not counted) and the people's update ms, ?walk=old (the before) against ?walk=rust (the new, the default) and ?walk=ts (its TypeScript twin), pages old, rust, ts, ts, rust, old, 3 x 240 frames each. (2) Node: the new step alone a frame, TypeScript against Rust alternated, 7 rounds over the same 1,800 recorded frames at 40 and 60 people (walk_sim.mjs --bench)
# timeout: 50
# reply: the log (the three summary lines of (1): walking ms p50/p99/mean, update ms, frame ms by variant; (2)'s JSON: tsMsAFrame and rustMsAFrame at 40 and 60)
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
T=/private/tmp/claude-501/s/406040489868/scratchpad/walk/tree-c304049-time
echo "load at start: $(uptime)"
rm -rf $T; mkdir -p $T
git -C $REPO archive c304049 src apps engine tools package.json tsconfig.json vite.config.ts | tar -x -C $T
for f in $(git -C $REPO ls-tree --name-only c304049 | grep -E '\.(json|ts|mts|mjs|html)$'); do git -C $REPO show c304049:$f > $T/$f; done
ln -s $REPO/node_modules $T/node_modules
ln -s $REPO/public $T/public
cd $T
/opt/homebrew/bin/node --no-turbo-fast-api-calls tools/human/walk_look.mjs --time --people=60 --variants=old,rust,ts --rounds=3 --frames=240 --port=4614 2>&1 | grep -v '^    at' | cut -c1-600
echo "load between: $(uptime)"
/opt/homebrew/bin/node --no-turbo-fast-api-calls tools/human/walk_sim.mjs --bench 7 2>&1 | cut -c1-2000
echo "load at end: $(uptime)"
