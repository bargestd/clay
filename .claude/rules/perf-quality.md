---
paths:
  - "src/core/quality.ts"
  - "pipeline/**"
  - "tools/bench.mjs"
  - "tools/lib.mjs"
  - "tools/profile.mjs"
  - "src/debug/bench.ts"
  - "src/ui/perf.ts"
---

# Presets, data and the measuring tools

- **`src/core/quality.ts`**: a preset value is a promise about frame rate on a class of hardware. Load `perf-gate`
  before changing one or adding a field. A new field gets a value designed for all four presets and its cost in its
  comment; a changed value is measured on and off and all touched presets re-gated
  (`node .claude/skills/perf-gate/scripts/gate.mjs`). Turning a default on for a preset is a performance change
  even when no code changes.
- **`pipeline/`**: what the pipeline ships is multiplied by 900,000 buildings and downloaded before the city is
  flyable. Load `perf-world`; report pack size and download to flyable before and after. Decide in the pipeline
  whatever would otherwise be searched for or classified at run time.
- **The bench and profile tools**: load `perf-measure` first. Results in `docs/perf/` are compared across weeks, so
  a change to the flight path, the viewports, the browser flags or what the samples record makes old and new
  results incomparable: say so in the result's tag and in the worklog.
