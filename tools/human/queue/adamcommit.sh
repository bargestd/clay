#!/bin/zsh
# Commit some paths of the shared checkout onto main, whole, without touching anyone else's work:
#   adamcommit.sh <message-file> <path> [<path> ...]
# - one commit at a time (a lock), built in a temp index from HEAD, the paths added from the working tree;
# - refuses pictures, renders and backups (png jpg jpeg webp gif glb fbx orig), and docs/screens, .cache;
# - type-checks the commit's tree alone (src, apps, engine, tools' scripts and types, tsconfig) in scratch;
# - commits with commit-tree + update-ref against the HEAD it started from (refuses if HEAD moved: run it again);
# - then lines the real index up with the new HEAD for those paths only.
# Prints the new commit's sha on success, the type errors on failure (nothing committed).
set -u
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
S=/private/tmp/claude-501/s/377065659050/scratchpad/commit
LOCK=$S/lock
cd $REPO || exit 2
[ $# -ge 2 ] || { echo "usage: adamcommit.sh <message-file> <path>..."; exit 2; }
MSG=$1; shift
[ -s "$MSG" ] || { echo "no message in $MSG"; exit 2; }
grep -q "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" "$MSG" || printf "\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n" >> "$MSG"
for i in {1..600}; do mkdir $LOCK 2>/dev/null && break; [ $i = 600 ] && { echo "lock held: $(cat $LOCK/owner 2>/dev/null)"; exit 3; }; command sleep 1; done
echo "$$ $(date +%H:%M:%S)" > $LOCK/owner
trap 'rm -rf $LOCK' EXIT
ID=c$$
IDX=$S/$ID.index; T=$S/$ID.tree; LIST=$S/$ID.list
rm -rf $T $IDX; mkdir -p $T
BASE=$(git rev-parse HEAD)
export GIT_INDEX_FILE=$IDX
git read-tree $BASE || exit 4
paths=("$@")
git add -A -- "${paths[@]}" 2>$S/$ID.adderr || { cat $S/$ID.adderr; exit 4; }
git diff --cached $BASE --name-only > $LIST
[ -s $LIST ] || { echo "nothing to commit in those paths"; exit 0; }
bad=$(grep -iE '\.(png|jpe?g|webp|gif|glb|fbx|orig)$|^docs/screens/|^\.cache/' $LIST)
[ -z "$bad" ] || { echo "refused (pictures, renders, backups):"; echo "$bad"; exit 5; }
# the tree alone, type-checked
git ls-files -- src apps engine tsconfig.json package.json | grep -v '^engine/physics/crate/' | grep -viE '\.(png|jpe?g|webp|glb|bin|ktx2|wasm|gz)$' > $S/$ID.co
git ls-files -- tools | grep -E '\.(ts|mts|cts|mjs|js|d\.ts)$' >> $S/$ID.co
git checkout-index --prefix=$T/ --stdin < $S/$ID.co
ln -s $REPO/node_modules $T/node_modules; ln -s $REPO/public $T/public
# wasm builds the TypeScript imports (their .js/.d.ts are text and came above; the .wasm is not read by tsc)
(cd $T && npx tsc --noEmit -p . > $S/$ID.tsc 2>&1)
n=$(grep -c 'error TS' $S/$ID.tsc)
if [ "$n" != 0 ]; then echo "type errors in the commit's tree alone ($n):"; grep 'error TS' $S/$ID.tsc | head -40; exit 6; fi
TREE=$(git write-tree)
NEW=$(git commit-tree $TREE -p $BASE -F "$MSG") || exit 7
git update-ref -m "commit: $(head -1 "$MSG" | cut -c1-60)" refs/heads/main $NEW $BASE || { echo "HEAD moved since $BASE: run again"; exit 8; }
unset GIT_INDEX_FILE
git reset -q --pathspec-from-file=$LIST
echo "committed $(git rev-parse --short $NEW): $(wc -l < $LIST | tr -d ' ') files"
cat $LIST | head -60
rm -rf $T $IDX $S/$ID.co
exit 0
