// The garment manifest's validation and migrations (A1). garment.schema.json describes the same shape for tools and
// editors; this is what the importer, the packer and the loader run (no schema library: nothing is installed here).
// The Rust side (wardrobe/format.rs `Manifest::parse`) reads only what the fit needs, and refuses an unknown category,
// layer or template, or a schema version it doesn't know.

import { LANDMARKS } from '../../contract';
import { REGISTRY, categorySpec, stacks } from './registry';
import { AGE_BANDS, CATEGORIES, FIT_TEMPLATES, GARMENT_LEVELS, GARMENT_LINES, LAYER_SLOTS } from './types';
import type { GarmentManifest } from './types';

export const SCHEMA_VERSION = 1;

/** a problem with a manifest: a stable code (the Rust side's too), the field, and a sentence */
export interface ManifestIssue { code: string; field: string; message: string }

/** schemaVersion n to n + 1; empty while there is only v1. A migration never edits its input */
const MIGRATIONS: Record<number, (m: Record<string, unknown>) => Record<string, unknown>> = {};

/** a manifest of any known version, brought to this one */
export function migrateManifest(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') throw new Error('garment manifest: not an object');
  let m = raw as Record<string, unknown>;
  let v = typeof m.schemaVersion === 'number' ? m.schemaVersion : NaN;
  if (!Number.isInteger(v) || v < 1) throw new Error(`garment manifest: schemaVersion ${String(m.schemaVersion)}`);
  if (v > SCHEMA_VERSION) throw new Error(`garment manifest: schemaVersion ${v} is newer than this reader's ${SCHEMA_VERSION}`);
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`garment manifest: no migration from v${v}`);
    m = step(m);
    v = m.schemaVersion as number;
  }
  return m;
}

const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isRgb = (x: unknown) => Array.isArray(x) && x.length === 3 && x.every((c) => isNum(c) && c >= 0 && c <= 1);

/** every problem with a manifest, in a fixed order (an empty list is a valid manifest) */
export function validateManifest(raw: unknown): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  const bad = (code: string, field: string, message: string) => out.push({ code, field, message });
  let m: Record<string, unknown>;
  try { m = migrateManifest(raw); } catch (e) { return [{ code: 'version', field: 'schemaVersion', message: (e as Error).message }]; }
  for (const f of ['id', 'name', 'version'] as const) if (!isStr(m[f])) bad('missing', f, `${f} is required`);
  if (isStr(m.id) && !/^[a-z0-9][a-z0-9._/-]*$/.test(m.id)) bad('id', 'id', 'an id is lower case letters, digits and . _ / -');
  const category = m.category as GarmentManifest['category'];
  if (!CATEGORIES.includes(category)) bad('category', 'category', `unknown category ${String(m.category)}`);
  const layer = m.layer as GarmentManifest['layer'];
  if (!LAYER_SLOTS.includes(layer)) bad('layer', 'layer', `unknown layer ${String(m.layer)}`);
  else if (CATEGORIES.includes(category)) {
    const spec = categorySpec(category);
    if (stacks(spec.layer) ? !stacks(layer) : layer !== spec.layer) bad('layer', 'layer', `a ${category} is worn on ${stacks(spec.layer) ? REGISTRY.layers.stack.join(', ') : spec.layer}, not ${layer}`);
    if (layer === 'base' && !['top.sleeveless', 'bottom.shorts', 'top.shortSleeve', 'base.top', 'base.bottom'].includes(category)) bad('layer', 'layer', 'the base layer holds underwear: a vest, a tee, shorts, a bra or briefs');
  }
  const bands = m.ageBands;
  if (!Array.isArray(bands) || !bands.length || !bands.every((b) => AGE_BANDS.includes(b))) bad('bands', 'ageBands', 'ageBands lists infant, child, teen or adult, at least one');
  else if (new Set(bands).size !== bands.length) bad('bands', 'ageBands', 'an age band is listed twice');
  if (!FIT_TEMPLATES.includes(m.fitTemplate as never)) bad('template', 'fitTemplate', `unknown fit template ${String(m.fitTemplate)}`);
  const ao = m.authoredOn as GarmentManifest['authoredOn'] | undefined;
  if (!ao || !AGE_BANDS.includes(ao.band) || !isStr(ao.bodyBundleVersion)) bad('authoredOn', 'authoredOn', 'authoredOn needs a band and the body bundle version');
  else if (Array.isArray(bands) && !bands.includes(ao.band)) bad('authoredOn', 'authoredOn.band', 'the band it was authored on is one of its ageBands');
  else if (ao.sex !== undefined && !(isNum(ao.sex) && ao.sex >= 0 && ao.sex <= 1)) bad('authoredOn', 'authoredOn.sex', 'the reference\'s sex is a number 0..1');
  else if (ao.dna !== undefined && !(isStr(ao.dna) && ao.dna.length <= 65536 && ao.dna.startsWith('{'))) bad('authoredOn', 'authoredOn.dna', 'the wearer\'s DNA is its JSON text');
  // Bespoke D3 and D8: a line is one of the registry's, and a recipe names its block and parameters
  if (m.line !== undefined && !GARMENT_LINES.includes(m.line as never)) bad('line', 'line', `unknown line ${String(m.line)}`);
  // W11 (7 Dec 2026): an age range set, when it is made for some ages only
  const ag = m.ages as { from?: unknown; to?: unknown } | undefined;
  if (ag !== undefined) {
    const ok = (v: unknown) => v === undefined || (isNum(v) && v >= 0);
    if (typeof ag !== 'object' || ag === null || !ok(ag.from) || !ok(ag.to) || (ag.from === undefined && ag.to === undefined)) bad('ages', 'ages', 'ages gives from, to or both, years 0 and over');
    else if (isNum(ag.from) && isNum(ag.to) && !(ag.from < ag.to)) bad('ages', 'ages', 'ages runs from a younger age to an older one');
  }
  const rc = m.recipe as { schema?: unknown; block?: unknown; params?: unknown } | undefined;
  if (rc !== undefined && (typeof rc !== 'object' || rc === null || !Number.isInteger(rc.schema) || !isStr(rc.block) || typeof rc.params !== 'object' || rc.params === null)) bad('recipe', 'recipe', 'a recipe has its schema, block and params');
  const opt = (m.options ?? {}) as GarmentManifest['options'];
  if (typeof opt !== 'object') bad('options', 'options', 'options is an object');
  else if (CATEGORIES.includes(category) && (opt.tuckable || opt.defaultTucked) && !categorySpec(category).tuckable) bad('options', 'options.tuckable', `a ${category} does not tuck`);
  else if (opt.defaultTucked && !opt.tuckable) bad('options', 'options.defaultTucked', 'defaultTucked needs tuckable');
  if (category === 'footwear') {
    const h = m.heel as GarmentManifest['heel'];
    if (!h || !isNum(h.heelHeight) || !isNum(h.ballSoleThickness) || !isNum(h.toeStiffness)) bad('heel', 'heel', 'footwear needs heel { heelHeight, ballSoleThickness, toeStiffness }');
    else if (h.heelHeight < 0 || h.heelHeight > 0.2 || h.ballSoleThickness < 0 || h.ballSoleThickness > h.heelHeight + 1e-9 || h.toeStiffness < 0 || h.toeStiffness > 1) bad('heel', 'heel', 'heel: 0 ≤ ball ≤ heel ≤ 0.2 m, toe stiffness 0..1');
  } else if (m.heel !== undefined) bad('heel', 'heel', 'only footwear has a heel');
  if (category === 'eyewear') {
    const e = m.eyewear as Record<string, unknown> | undefined;
    if (!e || !['bridgeAnchor', 'hingeL', 'hingeR', 'templeTipL', 'templeTipR'].every((k) => Number.isInteger(e[k]) && (e[k] as number) >= 0)) bad('eyewear', 'eyewear', 'eyewear needs its bridge, hinge and temple-tip vertex ids');
  } else if (m.eyewear !== undefined) bad('eyewear', 'eyewear', 'only eyewear has eyewear anchors');
  const rg = m.rigidGroups;
  if (!Array.isArray(rg)) bad('rigid', 'rigidGroups', 'rigidGroups is a list');
  else {
    const ids = new Set<number>();
    rg.forEach((g: { id: unknown; name: unknown; mode: unknown }, k) => {
      if (!Number.isInteger(g?.id) || (g.id as number) < 1 || (g.id as number) > 255 || ids.has(g.id as number)) bad('rigid', `rigidGroups[${k}].id`, 'a rigid group id is 1..255, once');
      else ids.add(g.id as number);
      if (!isStr(g?.name)) bad('rigid', `rigidGroups[${k}].name`, 'a rigid group has a name');
      if (g?.mode !== 'rigid' && g?.mode !== 'rigidScaled') bad('rigid', `rigidGroups[${k}].mode`, 'mode is rigid or rigidScaled');
    });
  }
  const op = m.openings;
  if (!Array.isArray(op)) bad('openings', 'openings', 'openings is a list');
  else op.forEach((o: { name: unknown; loopVertexIds: unknown; landmark: unknown }, k) => {
    if (!isStr(o?.name)) bad('openings', `openings[${k}].name`, 'an opening has a name');
    if (!Array.isArray(o?.loopVertexIds) || o.loopVertexIds.length < 3 || !o.loopVertexIds.every((x) => Number.isInteger(x) && x >= 0)) bad('openings', `openings[${k}].loopVertexIds`, 'an opening is a loop of 3 or more vertex ids');
    const names = CATEGORIES.includes(category) ? categorySpec(category).openings.map((s) => s.name) : [];
    if (!isStr(o?.landmark) || !(names.includes(o.landmark) || (LANDMARKS as readonly string[]).includes(o.landmark))) bad('openings', `openings[${k}].landmark`, `an opening matches one of ${names.join(', ') || 'the landmarks'}`);
  });
  const mats = m.materials;
  if (!Array.isArray(mats) || !mats.length) bad('materials', 'materials', 'a garment has at least one material');
  else mats.forEach((x: { name: unknown; baseColor: unknown; uvScale?: unknown }, k) => {
    if (!isStr(x?.name)) bad('materials', `materials[${k}].name`, 'a material has a name');
    if (!isRgb(x?.baseColor)) bad('materials', `materials[${k}].baseColor`, 'baseColor is three numbers 0..1');
    if (x?.uvScale !== undefined && !(isNum(x.uvScale) && x.uvScale > 0)) bad('materials', `materials[${k}].uvScale`, 'uvScale is metres a UV unit, over 0');
    const f = (x as { fabric?: { name?: unknown; tileM?: unknown; scale?: unknown; colours?: unknown } }).fabric;
    if (f !== undefined && !(isStr(f?.name) && /^[A-Za-z0-9_-]+(\.colour)?$/.test(f.name) && Array.isArray(f.tileM) && f.tileM.length === 2 && f.tileM.every((t) => isNum(t) && t > 0) && (f.scale === undefined || (isNum(f.scale) && f.scale > 0))
      && (f.colours === undefined || (Array.isArray(f.colours) && f.colours.length <= 4 && f.colours.every(isRgb))))) bad('materials', `materials[${k}].fabric`, 'a fabric is a library name, the metres a tile covers, its scale over 0 and at most four colours');
  });
  // Bespoke P3.3: the detail atlas names its file, its size, its islands' places and its regions (at most 9: A's codes)
  const dt = (m as { detail?: Record<string, unknown> }).detail;
  if (dt !== undefined) {
    const size = dt.size as unknown[];
    const okSize = Array.isArray(size) && size.length === 2 && size.every((n) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 4096);
    const okIslands = Array.isArray(dt.islands) && (dt.islands as { island?: unknown; uv?: unknown[]; at?: unknown[] }[]).every((i) => Number.isInteger(i?.island) && Array.isArray(i.uv) && i.uv.length === 2 && i.uv.every(isNum) && Array.isArray(i.at) && i.at.length === 2 && i.at.every((n) => isNum(n) && n >= 0));
    const okRegions = Array.isArray(dt.regions) && dt.regions.length <= 9 && (dt.regions as { name?: unknown; kind?: unknown; rings?: unknown }[]).every((g) => isStr(g?.name) && ['elbow', 'knee', 'crotch', 'waist', 'hem'].includes(g.kind as string) && Array.isArray(g.rings) && (g.rings as unknown[][]).every((r) => Array.isArray(r) && r.every((b) => Array.isArray(b) && b.length === 4 && b.every(isNum))));
    if (!isStr(dt.file) || !okSize || !(isNum(dt.pxPerM) && dt.pxPerM > 0) || !okIslands || !okRegions || (dt.thread !== undefined && !isRgb(dt.thread))) bad('materials', 'detail', 'a detail names its file, size (1..4096), pxPerM, islands and at most 9 regions');
  }
  const ts = m.tintSlots;
  if (!Array.isArray(ts)) bad('tint', 'tintSlots', 'tintSlots is a list');
  else {
    const names = new Set<string>();
    ts.forEach((s: { name: unknown; materialIndex: unknown; class: unknown; default: unknown }, k) => {
      if (!isStr(s?.name) || names.has(s.name)) bad('tint', `tintSlots[${k}].name`, 'a tint slot has a name of its own');
      else names.add(s.name);
      if (!Number.isInteger(s?.materialIndex) || (s.materialIndex as number) < 0 || !Array.isArray(mats) || (s.materialIndex as number) >= mats.length) bad('tint', `tintSlots[${k}].materialIndex`, 'materialIndex names one of the materials');
      if (!isStr(s?.class) || !(s.class in REGISTRY.tintClasses)) bad('tint', `tintSlots[${k}].class`, `a tint slot takes one of the street's colour classes: ${Object.keys(REGISTRY.tintClasses).join(', ')} (W15)`);
      if (!isRgb(s?.default)) bad('tint', `tintSlots[${k}].default`, 'a tint is three numbers 0..1');
    });
  }
  if (m.simulation !== 'none') bad('simulation', 'simulation', 'simulation is none in v1 (W8)');
  const lods = m.lods;
  if (!Array.isArray(lods) || !lods.length) bad('lods', 'lods', 'a garment has at least its editor level');
  else {
    let last = -1;
    lods.forEach((l: { level: unknown; file: unknown; vertexCount: unknown; triangleCount: unknown }, k) => {
      const at = GARMENT_LEVELS.indexOf(l?.level as never);
      if (at <= last) bad('lods', `lods[${k}].level`, 'levels are editor, close, near, middle, far, in that order, each once');
      else last = at;
      if (!isStr(l?.file)) bad('lods', `lods[${k}].file`, 'a level names its file');
      if (!Number.isInteger(l?.vertexCount) || (l.vertexCount as number) < 3 || !Number.isInteger(l?.triangleCount) || (l.triangleCount as number) < 1) bad('lods', `lods[${k}]`, 'a level has its vertex and triangle counts');
      const groups = (l as { groups?: unknown }).groups;
      if (groups !== undefined) {
        // the material ranges: in order, each a material's, together the level's triangles exactly
        let next = 0;
        const ok = Array.isArray(groups) && groups.every((g: { material: unknown; first: unknown; count: unknown }) => {
          const fine = Number.isInteger(g?.material) && (g.material as number) >= 0 && Array.isArray(mats) && (g.material as number) < mats.length
            && g.first === next && Number.isInteger(g.count) && (g.count as number) >= 1;
          if (fine) next += g.count as number;
          return fine;
        }) && next === l.triangleCount;
        if (!ok) bad('lods', `lods[${k}].groups`, 'a level\'s groups name its materials and cover its triangles in order, each once');
      }
      // (a coarser level's own openings: the manifest's by name, each a loop of 3 or more of the level's vertices)
      const lop = (l as { openings?: unknown }).openings;
      if (lop !== undefined) {
        const names = Array.isArray(op) ? op.map((o: { name?: unknown }) => o?.name) : [];
        const ok = k > 0 && Array.isArray(lop) && lop.every((o: { name: unknown; loopVertexIds: unknown; landmark: unknown }) =>
          names.includes(o?.name) && isStr(o?.landmark) && Array.isArray(o?.loopVertexIds) && o.loopVertexIds.length >= 3
          && o.loopVertexIds.every((x) => Number.isInteger(x) && x >= 0 && x < (l.vertexCount as number)));
        if (!ok) bad('openings', `lods[${k}].openings`, 'a coarser level\'s openings are the manifest\'s, each a loop of 3 or more of its own vertices');
      }
    });
    if (lods[0]?.level !== 'editor') bad('lods', 'lods[0].level', 'the first level is the editor\'s');
    const t0 = lods[0]?.triangleCount;
    if (CATEGORIES.includes(category) && Number.isInteger(t0) && t0 > categorySpec(category).budget) bad('budget', 'lods[0].triangleCount', `${t0} triangles is over a ${category}'s ${categorySpec(category).budget} (§13.1)`);
  }
  const lic = m.license as GarmentManifest['license'] | undefined;
  if (!lic || !isStr(lic.source) || !isStr(lic.licence) || !isStr(lic.author)) bad('license', 'license', 'every garment carries its source, licence and author (I8)');
  return out;
}
