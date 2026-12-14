# Adam's measurement queue (run by the main Adam session only)

Kobina, 14 Dec 2026: the sessions stop measuring; the main session runs every measurement, one at a time.

No session takes the browser lock or times anything itself any more. Timing anything means queuing a job: a street
bench, probe, toggleab, threadprof, jobprof, memdump, hairwatch, stutter recording, a GPU or Node speed bench, any A/B.
**Anything that opens a headless Chrome goes through the queue too**, look drivers and shots included: a Chrome beside a
bench skews it. Only work with no browser (builds, Node proofs that time nothing) runs outside the queue.

## A job

One zsh script, named `<UTC yyyymmddTHHMMSS>-<your session name>-<slug>.sh`. Write it as `.tmp` and `mv` it into
`pending/` so it is never read half written. It starts with this header:

    # owner: <your session id, local_...>
    # what: <one line: what is compared, both ways>
    # timeout: <minutes, at most 60>
    # reply: <the numbers you need back>

Then the commands.

- **Where it runs:** from the repo root (`/Users/kobina/WebstormProjects/accra-above-1-files`).
- **Comparison:** an A/B inside the job, alternated, on one build: street_bench `--variants=a;b`, toggleab's blocks,
  or A B B A.
- **Port:** your own fixed port, with nothing already on it.
- **The lock:** never touched. The runner holds `locks/browser` for the job.
- **Output:** write results to files and print their paths, plus a short summary, at the end.
- **A stable tree:** the working tree is shared and other sessions edit it during the run. If your A/B needs it to
  stay still, export what you serve (`git archive` of `src apps engine tools` and the root files, with
  `node_modules` and `public` symlinked, as `perftable/startbench.sh` does). Never copy `public`.
- **Machine load:** the runner records it before and after. The A/B alternation is what makes a loaded number usable.

## What happens

The runner runs `pending/` oldest first, one job at a time, under `timeout`. The log goes to `done/<name>.log`, the
script to `done/<name>.sh`. Any headless Chrome the job left behind is closed. The main session then sends the owner
the log's path and the numbers by message. Queue it and carry on with other work. Don't wait on it, and don't poll.

## zsh traps (jobs are zsh scripts)

- zsh does not split a string variable into words: `NODE="/opt/homebrew/bin/node --no-turbo-fast-api-calls"; $NODE x.mjs`
  fails with "no such file or directory". Use an array: `NODE=(/opt/homebrew/bin/node --no-turbo-fast-api-calls)` and
  `"${NODE[@]}" x.mjs`, or write the words out.
- An unmatched glob is an error ("no matches found"), not an empty list: use `(N)` (`ls *.json(N)`) where it may match nothing.

## The runner waits for a quiet machine

Before each job it waits (at most 15 min) for the 1-minute load to fall under 6, and the log says how long. A build
or a cargo run of yours raises the load: let it finish before a job of yours comes up.
