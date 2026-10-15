// ACCRA: flight-sim's src/atmosphere/index.ts re-exports its whole atmosphere package; here only what the vendored
// files import through it (Clay's sound catalogue: wrapTimeOfDay; the clock for its time windows). Not a copy.
export { formatClock, wrapTimeOfDay } from './sunPosition';
