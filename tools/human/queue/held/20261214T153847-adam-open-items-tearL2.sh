#!/bin/zsh
# owner: local_45a3e8ef-bca6-4272-8f58-7f99c6d66eec (adam-open-items: Kobina's tears through skirts and dresses, top priority)
# what: not a timing: Kobina's two women (the red polka skirt and the green maxi) at the near level (L2, skinned on the GPU: the nearest people on Low and Medium), at his framings and the hips ring, walking (walk 2/8 and 5/8, walkOld 6/8) and standing (idle): do the street levels' turned triangles (counted offline: 5% of a skirt's in a walk, 12% in walkOld) show? Pages with &walk=old
# timeout: 20
# reply: the log; the shots are in /private/tmp/claude-501/s/210572283206/scratchpad/tear/kobL2-kob and kobL2-ring
cd /private/tmp/claude-501/s/210572283206/scratchpad/tear
echo "load at start: $(uptime)"
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kob-two.json --set=kob --rung=2 --poses=walk@2,walk@5,walkOld@6,idle@0 --out=kobL2-kob --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kob-two.json --rung=2 --poses=walk@2,walkOld@6 --out=kobL2-ring --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
for d in kobL2-kob kobL2-ring; do echo "$d $(ls $d | wc -l)"; done
echo "load at end: $(uptime)"
