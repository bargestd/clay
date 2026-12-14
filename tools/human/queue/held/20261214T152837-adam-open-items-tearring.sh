#!/bin/zsh
# owner: local_45a3e8ef-bca6-4272-8f58-7f99c6d66eec (adam-open-items: Kobina's tears through skirts and dresses, top priority)
# what: not a timing: the whole ring of every skirt and dress (49, adult and teen, the skirts with a top) at L1 with the new untangle (default): walking (walk 2/8), bent (walkOld 6/8) and standing (idle 0), 14 views each (8 round at the hips, 4 low round the shins, 2 from below between the legs). Pages with &walk=old
# timeout: 45
# reply: the log; the shots are in /private/tmp/claude-501/s/210572283206/scratchpad/tear/ring-new
cd /private/tmp/claude-501/s/210572283206/scratchpad/tear
echo "load at start: $(uptime)"
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=hang-look-top.json --rung=1 --poses=walk@2,walkOld@6,idle@0 --out=ring-new --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
ls ring-new | wc -l
echo "load at end: $(uptime)"
