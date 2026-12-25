#!/bin/sh
# Runs a command while holding one of the sessions' locks (docs/research/water-play/PLAN.md), and gives back only a lock it took
# itself: one held by another session is waited for, never passed and never removed.
#   sh tools/fish/withlock.sh <lock folder> <who> <seconds to wait> <command...>
lock=$1; who=$2; left=$3; shift 3
until mkdir "$lock" 2>/dev/null; do
  [ "$left" -le 0 ] && { echo "not run: $lock is held by $(cat "$lock/owner" 2>/dev/null)"; exit 75; }
  sleep 5; left=$((left - 5))
done
mark="$who, $(date +%H:%M:%S), $$"
echo "$mark" > "$lock/owner"
back() { [ "$(cat "$lock/owner" 2>/dev/null)" = "$mark" ] && rm -f "$lock/owner" && rmdir "$lock"; }
trap back EXIT
trap 'exit 130' INT TERM HUP
"$@"
