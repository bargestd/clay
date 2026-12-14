#!/bin/zsh
# Runs ONE job from pending/ (waiting for one to arrive), then exits so the main session is told. Main session only.
Q=/private/tmp/claude-501/s/377065659050/scratchpad/measure
LOCK=/private/tmp/claude-501/s/377065659050/scratchpad/locks/browser
REPO=/Users/kobina/WebstormProjects/accra-above-1-files
# the job's own processes: everything it starts inherits MEASURE_JOB (Playwright passes the environment on)
mine() { ps -Aww -E -o pid=,command= | grep "MEASURE_JOB=$1" | grep -v grep | awk '{print $1}'; }
job=""
while [ -z "$job" ]; do job=$(ls $Q/pending/*.sh 2>/dev/null | sort | head -1); [ -z "$job" ] && sleep 20; done
waited=0
until mkdir $LOCK 2>/dev/null; do sleep 15; waited=$((waited+15)); done
name=$(basename $job .sh)
# wait for a quiet machine (the 1-minute load under 6: builds and Spotlight spoil timings and look runs), at most 15 min
quiet=0; while [ $quiet -lt 900 ]; do l=$(sysctl -n vm.loadavg | awk '{print $2}'); [ ${l%.*} -lt 6 ] && break; sleep 20; quiet=$((quiet+20)); done
echo "measure queue (main Adam session): $name, $(date -u +%FT%TZ)" > $LOCK/owner
trap 'rm -rf $LOCK' EXIT
mv $job $Q/running/$name.sh
mins=$(grep -m1 '^# timeout:' $Q/running/$name.sh | grep -oE '[0-9]+'); mins=${mins:-40}; [ $mins -gt 60 ] && mins=60
{ echo "# job $name"; echo "# waited for the lock ${waited} s, for a quiet machine ${quiet} s"; echo "# start $(date -u +%FT%TZ) load $(sysctl -n vm.loadavg)"; } > $Q/done/$name.log
(cd $REPO && MEASURE_JOB=$name timeout --kill-after=30 $((mins*60)) zsh $Q/running/$name.sh) >> $Q/done/$name.log 2>&1
code=$?
echo "# end $(date -u +%FT%TZ) exit $code load $(sysctl -n vm.loadavg)" >> $Q/done/$name.log
for p in $(mine $name); do kill $p 2>/dev/null && echo "# closed a process the job left: $p" >> $Q/done/$name.log; done
mv $Q/running/$name.sh $Q/done/$name.sh
echo "ran $name: exit $code; $(ls $Q/pending/*.sh 2>/dev/null | wc -l | tr -d ' ') still pending"
