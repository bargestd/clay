#!/bin/zsh
# owner: local_45a3e8ef-bca6-4272-8f58-7f99c6d66eec (adam-open-items: Kobina's tears through skirts and dresses, top priority)
# what: not a timing: Kobina's two women at his own framings (the red polka skirt close from the front and three quarters, hands in view; the green maxi from behind at 2.4 m and low at the shins; from below), standing (idle, idleShift) and walking (walk at 2/8 and 5/8, walkOld 6/8), at L1: the new untangle (default), the hold alone (?untangle=0), and before both (?untangle=0&leghold=0); then the maxi woman at L0 and L1 side by side, new against before. All pages with &walk=old (the new walker's crash)
# timeout: 30
# reply: the log; the shots are in /private/tmp/claude-501/s/210572283206/scratchpad/tear/kob-new, kob-hold, kob-before, kpair-new, kpair-before
cd /private/tmp/claude-501/s/210572283206/scratchpad/tear
echo "load at start: $(uptime)"
P=(walk@2 walk@5 walkOld@6 idle@0 idleShift@3)
for v in new:: hold:untangle=0 before:untangle=0\&leghold=0; do
  name=${v%%:*}; q=${v#*:}; q=${q#:}
  /opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kob-two.json --set=kob --rung=1 --poses=${(j:,:)P} --q=$q --out=kob-$name --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
done
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kobina1.json --pair=1 --poses=walk@2,walk@5,idle@0 --out=kpair-new --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kobina1.json --pair=1 --poses=walk@2,walk@5,idle@0 --q=untangle=0\&leghold=0 --out=kpair-before --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
for d in kob-new kob-hold kob-before kpair-new kpair-before; do echo "$d $(ls $d | wc -l)"; done
echo "load at end: $(uptime)"
