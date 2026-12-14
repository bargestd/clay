#!/bin/zsh
# owner: local_45a3e8ef-bca6-4272-8f58-7f99c6d66eec (adam-open-items: the L1 tears through skirts and dresses)
# what: not a timing: the before and after of the hang's hold at L1: (1) seven garments (the maxi dress adult and teen, the maxi skirt, the maxi-slit skirt, the sheath, the white bodycon skirt, the full bodycon) with ?leghold=0, the same 14 views as tearlook's; (2) Kobina's green maxi-dress woman at L0 and L1 side by side, the same frame (walk 2/8, walk 6/8, idle 0), 10 views, with the hold and with ?leghold=0
# timeout: 25
# reply: the log; the shots are in /private/tmp/claude-501/s/210572283206/scratchpad/tear/look-off, pair-on, pair-off
cd /private/tmp/claude-501/s/210572283206/scratchpad/tear
echo "load at start: $(uptime)"
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=hang-look.json --who=8,35,21,22,12,16,1 --rung=1 --poses=walk@2,idle@0 --q=leghold=0 --out=look-off --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kobina1.json --pair=1 --poses=walk@2,walk@6,idle@0 --out=pair-on --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
/opt/homebrew/bin/node --no-turbo-fast-api-calls tearlook.mjs --dna=kobina1.json --pair=1 --poses=walk@2,walk@6,idle@0 --q=leghold=0 --out=pair-off --port=4586 2>&1 | grep -v '^    at' | cut -c1-300
ls look-off pair-on pair-off | wc -l
echo "load at end: $(uptime)"
