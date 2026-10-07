// Deterministic hashing shared with the pipeline (pipeline/accra_pipeline/common.py: hash32).
// Every procedural choice is seeded from a feature's stable key so the same building always looks the same.

/** lowbias32 (C. Wellons): 32-bit integer hash. */
export function hash32(x: number): number {
  x >>>= 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** Hash of a key and a purpose salt, in [0, 1). */
export function rand01(seed: number, salt: number): number {
  return hash32((seed ^ Math.imul(salt + 0x9e3779b9, 0x85ebca6b)) >>> 0) / 4294967296;
}

/** Seed for an OSM feature (source 0 way, 1 relation, 3 building:part). */
export function osmSeed(key: number, source: number): number {
  return hash32((key ^ Math.imul(source + 1, 0x9e3779b9)) >>> 0);
}

/** Seed for an Open Buildings footprint: its quantised absolute first vertex (the plus code is a location too). */
export function locationSeed(qx: number, qy: number): number {
  return hash32((Math.imul(qx | 0, 73856093) ^ Math.imul(qy | 0, 19349663)) >>> 0);
}
