#!/bin/zsh
# owner: the SIMD side session (CrowdWalk's crash, asked for by local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8 at 15:0x Z), started by local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8
# what: not a timing: the smoke proof of 5b0dcbb (accra-crowd's glue started once a page) in the browser: walk_look.mjs --smoke, a fresh page for 20, 40 and 60 people at each of street_bench's cameras (edge, 20 m, 45 m), 8 s each once everyone is made; (A) a snapshot as rig-pool's ladderab made it (HEAD's engine/tools/root files, the working copy's src and apps, so the far crowd's loadCrowd races the walkers' init, where it crashed), twice round; (B) HEAD alone (c304049), once round. Each page: uncaught and console errors (must be 0), everyone made, accra-crowd's module fetched (1 = one instance), the far crowd on the page, pairs under 0.6 m
# timeout: 50
# reply: the two "smoke:" summary lines and every page line with an error or not ready (the full log is short)
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
NODE=(/opt/homebrew/bin/node --no-turbo-fast-api-calls)
A=/private/tmp/claude-501/s/406040489868/scratchpad/race/snapA; B=/private/tmp/claude-501/s/406040489868/scratchpad/race/snapB
echo "load at start: $(sysctl -n vm.loadavg)"
rm -rf $A $B; mkdir -p $A $B
git -C $REPO archive c304049 engine tools package.json tsconfig.json vite.config.ts index.html | tar -x -C $A
rsync -a $REPO/src $REPO/apps $A/
git -C $REPO archive c304049 src apps engine tools package.json tsconfig.json vite.config.ts index.html | tar -x -C $B
for f in $(git -C $REPO ls-tree --name-only c304049 | grep -E '\.(json|ts|mts|mjs|html)$'); do git -C $REPO show c304049:$f > $B/$f; done
for d in $A $B; do ln -s $REPO/node_modules $d/node_modules; ln -s $REPO/public $d/public; done
echo "A: the working copy's src/apps at $(date -u +%FT%TZ); its spawn.ts calls loadCrowd: $(grep -c 'loadCrowd()' $A/src/human/spawn.ts), farBatch.ts there: $(ls $A/src/human/farBatch.ts 2>/dev/null | wc -l | tr -d ' '); its glue once a page: $(grep -c __wbg_init_once $A/src/wasm/crowd/accra_crowd.js)"
echo "== (A) working-copy snapshot"
(cd $A && "${NODE[@]}" tools/human/walk_look.mjs --smoke --people=20,40,60 --cameras=edge,20m,45m --repeat=2 --secs=8 --budget=28 --port=4615 2>&1 | grep -v '^    at' | cut -c1-900)
echo "load between: $(sysctl -n vm.loadavg)"
echo "== (B) HEAD c304049 alone"
(cd $B && "${NODE[@]}" tools/human/walk_look.mjs --smoke --people=20,40,60 --cameras=edge,20m,45m --repeat=1 --secs=8 --budget=14 --port=4615 2>&1 | grep -v '^    at' | cut -c1-900)
echo "load at end: $(sysctl -n vm.loadavg)"
