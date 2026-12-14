#!/bin/zsh
# owner: local_45a3e8ef-bca6-4272-8f58-7f99c6d66eec (adam-open-items: Kobina's tears through skirts and dresses, top priority)
# what: a timing: what the new untangle of skirts and dresses (wasm skin::untangle, after the leg hold, L0/L1 only) costs, off against on, one build. (1) Node, the clothes worker's Fitter: the 49 skirt and dress people at close (L1), then at the editor level (L0): a pose (skin 2) at 16 frames of walk and 8 of walkOld, and the fit with its first pose, quartets off on on off, 3 rounds (fitbench-untangle.mjs; "ready" is a control that must read about 0). (2) The page: street_bench at 40 people, all at close, ?untangle=0 against the default, pages in order and reverse, &walk=old (the new walker's crash): frame intervals, the workers' ms a person
# timeout: 45
# reply: the log (fitbench's tables; street_bench's summary and its JSON's path)
cd /private/tmp/claude-501/s/210572283206/scratchpad/tear
echo "load at start: $(uptime)"
for lv in 1 0; do
  /opt/homebrew/bin/node --no-turbo-fast-api-calls fitbench-untangle.mjs --dna=hang-look.json --level=$lv --rounds=3 --out=/private/tmp/claude-501/s/210572283206/scratchpad/tear/fbu-L$lv.json 2>&1 | grep -v '^    at' | cut -c1-300
done
echo "load between: $(uptime)"
cd /Users/kobina/WebstormProjects/accra-above-1-files
/opt/homebrew/bin/node --no-turbo-fast-api-calls tools/human/street_bench.mjs --tag=untangle --people=40 --levels=close --views=1280x720 --rounds=3 --frames=240 --query=walk=old --variants='untangle=0;untangle=1' --port=4586 2>&1 | grep -v '^    at' | tail -40 | cut -c1-300
echo "load at end: $(uptime)"
