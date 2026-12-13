// HumanDNA migrations (PROMPT.md §3: `migrate(dna, fromVersion)`). A saved DNA of an older schemaVersion is brought to
// the current one here, as plain JSON, one version at a time; the Rust validator (wasm/accra-human/src/schema.rs)
// then clamps and canonicalises it, and accepts only the current version. Migrations live in TypeScript because saved
// DNAs are read here (settings.humans, .human.json), and a step is easier to review as a small JSON edit.
//
// Version 1 is the first schema, so the table is empty. A step is added with each schema change that renames, moves
// or reinterprets a field (adding a field with a default needs none: the validator fills it). Each step takes a
// document of version `n` and returns one of version `n + 1`; it must not mutate its input, and `migrate` sets the
// version itself, so a step cannot forget it. tools/human/check_dna.mjs tests the chain.

import { DNA_SCHEMA_VERSION } from './dna.gen';

export type Json = null | boolean | number | string | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

/** one step, from version `n` (its key in the table) to `n + 1` */
export type Migration = (doc: JsonObject) => JsonObject;

/** the migrations by the version they start from (none yet: version 1 is the first) */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type MigrateFailure = 'not-an-object' | 'no-version' | 'newer' | 'no-migration';

export type Migrated =
  | { ok: true; dna: JsonObject; from: number; steps: number }
  | { ok: false; reason: MigrateFailure; version: number | null };

const isObject = (x: unknown): x is JsonObject => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * The document at the current schema version, or why not. `fromVersion` defaults to the document's own
 * `schemaVersion`; `migrations` is for tests. The input is never changed.
 */
export function migrate(dna: unknown, fromVersion?: number, migrations: Readonly<Record<number, Migration>> = MIGRATIONS): Migrated {
  if (!isObject(dna)) return { ok: false, reason: 'not-an-object', version: null };
  const v = fromVersion ?? dna.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return { ok: false, reason: 'no-version', version: null };
  if (v > DNA_SCHEMA_VERSION) return { ok: false, reason: 'newer', version: v };
  let doc: JsonObject = structuredClone(dna);
  for (let n = v; n < DNA_SCHEMA_VERSION; n++) {
    const step = migrations[n];
    if (!step) return { ok: false, reason: 'no-migration', version: n };
    const next = step(doc);
    if (!isObject(next)) return { ok: false, reason: 'no-migration', version: n };
    doc = { ...next, schemaVersion: n + 1 };
  }
  if (doc.schemaVersion !== DNA_SCHEMA_VERSION) doc = { ...doc, schemaVersion: DNA_SCHEMA_VERSION };
  return { ok: true, dna: doc, from: v, steps: DNA_SCHEMA_VERSION - v };
}
