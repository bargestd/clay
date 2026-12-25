#!/bin/bash
# The one test page there is over all the sessions (docs/research/water-play/PLAN.md), handed out in the order it was asked for.
#   tools/look/turn.sh run <name> <command...>   waits in line, runs the command with the page, gives it back however it ends
#   tools/look/turn.sh take <name>               for work by hand in the browser pane: waits in line up to 100 s; not yet yours: call it
#                                                again (exit 2), the place in line is kept
#   tools/look/turn.sh give <name>               gives it back (page to about:blank first)
#   tools/look/turn.sh who                       who has it, for how long, and who waits
# The lock is the old one (a directory with `owner` in it), so whoever still takes it by hand is respected. `run` sets ACCRA_TURN=1: a tool
# with the lock built in leaves it alone then. Who waits writes a ticket (when it asked) and touches it every 2 s; one not touched for 15 s is
# passed by, but keeps its place for when it is back.
LOCK=${TURN_LOCK:-/tmp/accra-sea-shore.lock}; LINE=${TURN_LINE:-/tmp/accra-sea-shore.line}
mkdir -p "$LINE"
now() { date +%s; }
age() { local t; t=$(stat -f %m "$1" 2>/dev/null) || { echo 0; return; }; echo $(( $(now) - t )); }

first() {   # is nobody before ticket $1 still waiting?
  local mine f t; mine=$(cat "$LINE/$1")
  for f in "$LINE"/*; do
    [ -e "$f" ] && [ "$f" != "$LINE/$1" ] || continue
    [ "$(age "$f")" -gt 15 ] && continue
    t=$(cat "$f" 2>/dev/null); [ -n "$t" ] || continue
    [[ "$t" < "$mine" ]] && return 1
  done
  return 0
}
get() {     # ticket $1, for at most $2 seconds
  local end=$(( $(now) + $2 ))
  [ -s "$LINE/$1" ] || printf '%s %s\n' "$(perl -MTime::HiRes=time -e 'printf "%.3f", time')" "$1" > "$LINE/$1"
  while :; do
    touch "$LINE/$1"
    if first "$1" && mkdir "$LOCK" 2>/dev/null; then echo "$1, $(date +%H:%M:%S)" > "$LOCK/owner"; rm -f "$LINE/$1"; return 0; fi
    [ "$(now)" -ge "$end" ] && return 2
    sleep 2
  done
}
give() { [ "$(cut -d, -f1 "$LOCK/owner" 2>/dev/null)" = "$1" ] || { echo "not $1's to give: $(cat "$LOCK/owner" 2>/dev/null || echo free)"; return 1; }; rm -f "$LOCK/owner"; rmdir "$LOCK"; }
who() {
  if [ -d "$LOCK" ]; then echo "has it: $(cat "$LOCK/owner" 2>/dev/null) ($(( $(age "$LOCK") / 60 )) min)"; else echo "free"; fi
  local f; for f in "$LINE"/*; do [ -e "$f" ] && echo "$(cat "$f") (asked $(( ($(now) - $(cut -d. -f1 "$f")) / 60 )) min ago, seen $(age "$f") s ago)"; done | sort | cut -d' ' -f2- | sed 's/^/waits: /'
}
case "$1" in
  run) name="$2-$$"; shift 2; trap 'rm -f "$LINE/$name"; [ -n "$had" ] && give "$name"' EXIT; trap 'exit 130' INT TERM HUP
       get "$name" "${TURN_WAIT:-3000}" || { echo "no turn in time"; who; exit 2; }; had=1; ACCRA_TURN=1 "$@";;
  take) if [ "$(cut -d, -f1 "$LOCK/owner" 2>/dev/null)" = "$2" ]; then echo "yours already"; exit 0; fi
        if get "$2" "${TURN_WAIT:-100}"; then echo "yours: give it back within 5 minutes"; else echo "not yet"; who; exit 2; fi;;
  give) give "$2" && echo "given back";;
  who) who;;
  *) sed -n 2,9p "$0"; exit 1;;
esac
