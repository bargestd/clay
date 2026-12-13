// node tools/human/check_dna.mjs: the HumanDNA migrations (src/human/migrate.ts) and the generated types
// (src/human/dna.gen.ts), run with Node's own TypeScript type stripping. Clay's tsconfig resolves imports without
// extensions (moduleResolution bundler), so a resolve hook adds `.ts` to relative imports. Nothing is installed.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        // not a .ts module: resolve it as written
      }
    }
    return next(specifier, context);
  },
});

const { migrate, MIGRATIONS } = await import('../../src/human/migrate.ts');
const { DNA_DEFAULT, DNA_SCHEMA_VERSION, DNA_RANGES, FACE_REGIONS } = await import('../../src/human/dna.gen.ts');

let checks = 0;
const check = (name, fn) => {
  fn();
  checks++;
  console.log(`ok  ${name}`);
};

check('the generated default is at the current version and carries the ranges it is checked by', () => {
  assert.equal(DNA_DEFAULT.schemaVersion, DNA_SCHEMA_VERSION);
  assert.deepEqual(DNA_RANGES['body.age'], [0, 100, 30]);
  assert.equal(DNA_DEFAULT.body.age, DNA_RANGES['body.age'][2]);
  assert.equal(FACE_REGIONS.length, 8);
});

check('a current document passes through unchanged, as a copy', () => {
  const doc = structuredClone(DNA_DEFAULT);
  const r = migrate(doc);
  assert.equal(r.ok, true);
  assert.equal(r.steps, 0);
  assert.deepEqual(r.dna, DNA_DEFAULT);
  assert.notEqual(r.dna, doc);
});

check('refusals: not an object, no version, a newer version, a gap in the chain', () => {
  assert.deepEqual(migrate([1]), { ok: false, reason: 'not-an-object', version: null });
  assert.deepEqual(migrate(null), { ok: false, reason: 'not-an-object', version: null });
  assert.deepEqual(migrate({ body: {} }), { ok: false, reason: 'no-version', version: null });
  assert.deepEqual(migrate({ schemaVersion: 1.5 }), { ok: false, reason: 'no-version', version: null });
  assert.deepEqual(migrate({ schemaVersion: DNA_SCHEMA_VERSION + 1 }), { ok: false, reason: 'newer', version: DNA_SCHEMA_VERSION + 1 });
  assert.deepEqual(migrate({ schemaVersion: 0 }), { ok: false, reason: 'no-migration', version: 0 });
});

check('the shipped table has a step for every version below the current one', () => {
  for (let n = 1; n < DNA_SCHEMA_VERSION; n++) assert.equal(typeof MIGRATIONS[n], 'function', `no migration from ${n}`);
});

check('a chain runs in order, sets each version, and never mutates its input (a test table, 0 to 1)', () => {
  const seen = [];
  const table = {
    0: (doc) => {
      seen.push(doc.schemaVersion);
      const { skinTone, ...rest } = doc;
      doc.mutated = true; // a careless step: the input must still come out untouched
      return { ...rest, skin: { ...DNA_DEFAULT.skin, melanin: skinTone } };
    },
  };
  const old = { schemaVersion: 0, skinTone: 0.8, body: { age: 40 } };
  const before = structuredClone(old);
  const r = migrate(old, undefined, table);
  assert.equal(r.ok, true);
  assert.deepEqual(seen, [0]);
  assert.equal(r.from, 0);
  assert.equal(r.steps, 1);
  assert.equal(r.dna.schemaVersion, 1);
  assert.equal(r.dna.skin.melanin, 0.8);
  assert.equal('skinTone' in r.dna, false);
  assert.deepEqual(old, before);
});

check('fromVersion overrides the document (a DNA saved before it carried a version)', () => {
  const table = { 0: (doc) => ({ ...doc, upgraded: true }) };
  const r = migrate({ body: {} }, 0, table);
  assert.equal(r.ok, true);
  assert.equal(r.dna.upgraded, true);
  assert.equal(r.dna.schemaVersion, 1);
});

console.log(`check_dna: ${checks} checks passed`);
