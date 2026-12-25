#!/bin/sh
# tools/swim/withpage.sh <command...>: the one test page there is over all the sessions, in the order asked (tools/look/turn.sh)
exec "$(dirname "$0")/../look/turn.sh" run swim "$@"
