import { afterEach, describe, expect, it } from 'vitest';
import { hairCollisionSdf } from '../../src/head/headSdf';
import {
  applyBeardPreset, applyBrowPreset, applyMoustachePreset, applyPartStyle, isPartStyle, BEARD_PRESETS, beardPresetOf, browPresetOf, cloneFaceConfig, faceGroomAt, isFaceEdit, lashRoots, DEFAULT_FACE, editFaceLine, emptyFaceSample, FACE_LINES, faceHair,
  faceLineKnots, faceLineY, MOUSTACHE_PRESETS, moustachePresetOf, normalizeFaceConfig, setOutlineSymmetric,
} from '../../src/head/face';
import {
  cloneScalpConfig, DEFAULT_SCALP, earClearance, HAIRLINE_PRESETS, isSideburnStyle, SIDEBURN_PRESETS, sideburnPreset, sideburnPresetOf, sideburnsOwnHair, sideburnStyle, hairlineCurve, hairlineY, moveSideburnCorner, normalizeScalpConfig, scalpPoint, scalpRevision,
  setScalpConfig, sideburnCorners, type ScalpConfig,
} from '../../src/head/scalp';
import { atlasStrips } from '../../src/hair/atlas';
import { pickStrip } from '../../src/hair/cards';
import { buildHair, generateHair, growGuides, scalpCandidates } from '../../src/hair/generate';
import { applyGroom, cloneGuide, guideLines, mirrorOp, razorCuts, setGuideLength, type BrushOp, type GroomOp } from '../../src/hair/groom';
import type { Guide } from '../../src/hair/guides';
import { FADE_PRESETS, fadeLength, fadeLine, resolveStyle, SHELL_MAX } from '../../src/hair/settings';
import { STYLES, styleById } from '../../src/hair/styles';
import { Random } from '../../src/math/random';
import { emptyFieldSample, hairField } from '../../src/render/scalpMap';
import { compact, GroomStore } from '../../src/viewer/groomStore';
import { loadHead, loadScalp } from './helpers';

afterEach(() => setScalpConfig(DEFAULT_SCALP));

const polyLength = (g: Guide) => {
  let l = 0;
  for (let i = 3; i < g.points.length; i += 3) l += Math.hypot(g.points[i] - g.points[i - 3], g.points[i + 1] - g.points[i - 2], g.points[i + 2] - g.points[i - 1]);
  return l;
};

/** A point of the head's surface at an azimuth and a height (walking in along the horizontal). */
const onHead = (az: number, y: number): [number, number, number] => {
  loadHead();
  let r = 0.2;
  for (let i = 0; i < 200; i++) {
    const d = hairCollisionSdf(Math.sin(az) * r, y, Math.cos(az) * r);
    if (d < 1e-4) break;
    r -= Math.max(d * 0.9, 1e-4);
  }
  return [Math.sin(az) * r, y, Math.cos(az) * r];
};

describe('scalp configuration', () => {
  it('draws a smooth hairline through every control point', () => {
    const curve = hairlineCurve(DEFAULT_SCALP.hairline);
    for (const [a, y] of DEFAULT_SCALP.hairline.knots) {
      let best = Infinity;
      for (let i = 0; i < curve.length; i += 2) best = Math.min(best, Math.hypot((curve[i] - a) * 0.085, curve[i + 1] - y));
      expect(best).toBeLessThan(1e-4);
    }
    // No kinks: the curve never turns more than a few degrees between samples.
    for (let i = 2; i < curve.length - 2; i += 2) {
      const ax = (curve[i] - curve[i - 2]) * 0.085, ay = curve[i + 1] - curve[i - 1];
      const bx = (curve[i + 2] - curve[i]) * 0.085, by = curve[i + 3] - curve[i + 1];
      const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
      expect(cos).toBeGreaterThan(0.93);
    }
    expect(hairlineY(0)).toBeCloseTo(0.066, 2);
  });

  it('lets points go anywhere: a vertical edge and a sharp corner', () => {
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.hairline = { ...HAIRLINE_PRESETS.lineup.shape };
    setScalpConfig(cfg);
    // The temple edge of a lineup drops almost straight down just past its corner:
    // at the same height, bare forehead on one side of it and hair on the other.
    const inside = scalpPoint(...onHead(0.74, 0.05)), outside = scalpPoint(...onHead(0.56, 0.05));
    expect(inside.density).toBe(1);
    expect(outside.density).toBe(0);
    // A crisp edge: fully on within three millimetres.
    expect(scalpPoint(...onHead(0, hairlineY(0) + 0.003)).density).toBe(1);
    expect(scalpPoint(...onHead(0, hairlineY(0) - 0.002)).density).toBe(0);
  });

  it('has a hairline of every shape and height, and each is different', () => {
    const tops = new Map<string, number[]>();
    for (const [id, p] of Object.entries(HAIRLINE_PRESETS)) {
      setScalpConfig({ ...cloneScalpConfig(DEFAULT_SCALP), hairline: p.shape });
      tops.set(id, [0, 0.3, 0.55, 0.7].map(hairlineY));
    }
    for (const shape of ['round', 'rect', 'm', 'wave']) {
      expect(tops.get(`${shape}-low`)![0]).toBeLessThan(tops.get(`${shape}-mid`)![0] - 0.005);
      expect(tops.get(`${shape}-high`)![0]).toBeGreaterThan(tops.get(`${shape}-mid`)![0] + 0.008);
    }
    // M: the temples sit higher than the middle. Rectangular: level across.
    expect(tops.get('m-mid')![2]).toBeGreaterThan(tops.get('m-mid')![0] + 0.008);
    expect(Math.abs(tops.get('rect-mid')![1] - tops.get('rect-mid')![0])).toBeLessThan(0.002);
    // Every preset is its own shape ("Natural" is the round, middle one under another name).
    expect(new Set([...tops.values()].map((t) => t.map((v) => v.toFixed(4)).join())).size).toBe(tops.size - 1);
  });

  it('presets and sliders reshape the hairline where they should', () => {
    const base = [0, 0.72, Math.PI].map(hairlineY);
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.hairline = { ...HAIRLINE_PRESETS.receding.shape };
    const rev = scalpRevision();
    setScalpConfig(cfg);
    expect(scalpRevision()).toBeGreaterThan(rev);
    // Receding: higher at the middle and much higher at the temples; the nape is untouched.
    expect(hairlineY(0)).toBeGreaterThan(base[0] + 0.003);
    expect(hairlineY(0.72)).toBeGreaterThan(base[1] + 0.012);
    expect(hairlineY(Math.PI)).toBeCloseTo(base[2], 3);
    cfg.hairline = { ...DEFAULT_SCALP.hairline, nape: -0.015 };
    setScalpConfig(cfg);
    expect(hairlineY(Math.PI)).toBeCloseTo(base[2] - 0.015, 3);
  });

  it('edits each side on its own when the hairline is not symmetric', () => {
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.hairline.left = cfg.hairline.knots.map(([a, y]) => [a, a > 0.2 && a < 0.9 ? y + 0.012 : y]);
    setScalpConfig(cfg);
    expect(hairlineY(-0.55)).toBeGreaterThan(hairlineY(0.55) + 0.008);
    expect(hairlineY(0)).toBeCloseTo(0.066, 2);
  });

  it('edge softness widens the transition from skin to hair', () => {
    const at = (h: number) => scalpPoint(...onHead(0, hairlineY(0) + h)).density;
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.hairline.softness = 0.002;
    cfg.hairline.irregular = 0;
    setScalpConfig(cfg);
    expect(at(0.004)).toBe(1);
    cfg.hairline.softness = 0.02;
    setScalpConfig(cfg);
    expect(at(0.004)).toBeLessThan(0.6);
  });

  it('shapes the sideburns: length, width, fade and fullness', () => {
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    const e = cfg.ears, earTop = e.y + e.height;
    // A point in front of the ear, 3 cm below its top.
    const p = (drop: number, ahead: number): [number, number, number] => {
      const z = e.z + e.depth + ahead, y = earTop - drop;
      let x = 0.12;
      loadHead();
      for (let i = 0; i < 200; i++) {
        const d = hairCollisionSdf(x, y, z);
        if (d < 1e-4) break;
        x -= Math.max(d * 0.9, 1e-4);
      }
      return [x, y, z];
    };
    cfg.sideburns = { ...DEFAULT_SCALP.sideburns, length: 0.05, width: 0.02, taper: 0, angle: 0, fade: 0, fullness: 1 };
    setScalpConfig(cfg);
    expect(scalpPoint(...p(0.03, 0.01)).sideburn).toBeGreaterThan(0.9);
    expect(scalpPoint(...p(0.03, 0.01)).density).toBe(1);
    expect(scalpPoint(...p(0.06, 0.01)).density).toBe(0); // below its end
    expect(scalpPoint(...p(0.03, 0.03)).density).toBe(0); // in front of it
    cfg.sideburns = { ...cfg.sideburns, length: 0.02 };
    setScalpConfig(cfg);
    expect(scalpPoint(...p(0.03, 0.01)).density).toBe(0);
    cfg.sideburns = { ...cfg.sideburns, length: 0.05, fade: 0.03, fullness: 0.5 };
    setScalpConfig(cfg);
    const faded = scalpPoint(...p(0.04, 0.01));
    expect(faded.trim).toBeLessThan(0.7);
    expect(faded.density).toBeLessThan(0.5);
  });

  it('reads configurations saved before sideburns had their own shape', () => {
    const old = { hairline: { knots: [[0, 0.066], [0.76, 0.046], [1.24, -0.04], [Math.PI, -0.088]], forehead: 0, temples: 0, peak: 0, sideburns: 0.01, nape: 0, softness: 0.01 }, ears: DEFAULT_SCALP.ears };
    const cfg = normalizeScalpConfig(old as unknown as ScalpConfig);
    expect(cfg.sideburns.length).toBeCloseTo(DEFAULT_SCALP.sideburns.length + 0.01, 6);
    expect(cfg.hairline.sideburns).toBeUndefined();
    expect(() => setScalpConfig(cfg)).not.toThrow();
  });

  it('moves the ear zone with the ear placement', () => {
    const ear = [0.08, DEFAULT_SCALP.ears.y, DEFAULT_SCALP.ears.z] as const;
    expect(earClearance(...ear)).toBe(0);
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.ears.y += 0.05;
    setScalpConfig(cfg);
    expect(earClearance(...ear)).toBe(1);
    expect(earClearance(0.08, ear[1] + 0.05, ear[2])).toBe(0);
    expect(earClearance(-0.08, ear[1] + 0.05, ear[2])).toBe(0); // mirrored
  });

  it('regenerates hair for an edited hairline', () => {
    const style = styleById('crew-cut')!;
    const before = growGuides(style, loadScalp()).guides.length;
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.hairline = { ...HAIRLINE_PRESETS.receding.shape };
    setScalpConfig(cfg);
    // Root candidates come from the head mesh at the current configuration.
    const after = growGuides(style, scalpCandidates(loadHead().positions)).guides.length;
    expect(after).toBeLessThan(before);
  });
});

describe('grooming', () => {
  const style = styleById('messy-medium')!;
  const fresh = () => growGuides(style, loadScalp());
  const base = fresh();
  const brush = (o: Partial<BrushOp>): BrushOp => ({
    kind: 'brush', id: 1, stroke: 1, tool: 'comb', c: [0.03, 0.1, 0.03], a: [0, -1, 0], r: 0.025, depth: 0.05, s: 1, ...o,
  });

  it('combs strands along the stroke, keeps roots planted, lengths and the head clear', () => {
    const guides = base.guides.map(cloneGuide);
    const ops: GroomOp[] = [];
    for (let i = 0; i < 12; i++) ops.push(brush({ id: i, c: [0.03 - i * 0.002, 0.1, 0.03], d: [-0.003, 0, 0] }));
    applyGroom(guides, ops);
    let moved = 0;
    guides.forEach((g, i) => {
      const o = base.guides[i];
      for (let a = 0; a < 3; a++) expect(g.points[a]).toBeCloseTo(o.points[a], 6);
      const n = g.points.length / 3 - 1;
      const dx = g.points[n * 3] - o.points[n * 3];
      if (Math.abs(dx) > 0.003) {
        moved++;
        expect(dx).toBeLessThan(0); // towards −x, as combed
        expect(polyLength(g)).toBeCloseTo(o.length, 2);
        for (let k = 3; k < g.points.length; k += 3) expect(hairCollisionSdf(g.points[k], g.points[k + 1], g.points[k + 2])).toBeGreaterThan(-5e-4);
      }
    });
    expect(moved).toBeGreaterThan(10);
  });

  it('trims and lengthens strands under the brush', () => {
    const guides = base.guides.map(cloneGuide);
    applyGroom(guides, [brush({ tool: 'length', s: -1 })]);
    const shorter = guides.filter((g, i) => g.length < base.guides[i].length - 1e-4).length;
    expect(shorter).toBeGreaterThan(5);
    const g = cloneGuide(base.guides[0]);
    setGuideLength(g, g.length * 1.5);
    expect(polyLength(g)).toBeCloseTo(base.guides[0].length * 1.5, 2);
  });

  it('erases and restores cards', () => {
    const set = { ...base, guides: base.guides.map(cloneGuide) };
    const full = buildHair(style, set)[0].cards;
    applyGroom(set.guides, [brush({ tool: 'erase', r: 0.03 })]);
    const erased = buildHair(style, set)[0].cards;
    expect(erased).toBeLessThan(full);
    applyGroom(set.guides, [brush({ tool: 'erase', r: 0.03, s: -1 })]);
    expect(buildHair(style, set)[0].cards).toBe(full);
  });

  it('edits a single card found by its root, even after regrowing', () => {
    const lines = guideLines(base.guides);
    const i = 40;
    const root: [number, number, number] = [lines.roots[i * 3], lines.roots[i * 3 + 1], lines.roots[i * 3 + 2]];
    const guides = fresh().guides;
    applyGroom(guides, [{ kind: 'card', id: 1, stroke: 1, root, layer: lines.layers[i], width: 2.5, length: 0.5, roll: 0.4 }]);
    expect(guides[i].widthScale).toBe(2.5);
    expect(guides[i].roll).toBe(0.4);
    expect(guides[i].length).toBeCloseTo(base.guides[i].baseLength * 0.5, 3);
    expect(guides.filter((g) => g.widthScale !== undefined)).toHaveLength(1);
  });

  it('replays edits deterministically, and mirrors them', () => {
    const ops: GroomOp[] = [brush({ d: [0, -0.004, 0.002] }), brush({ id: 2, tool: 'lift', s: 0.8 }), brush({ id: 3, tool: 'clump' })];
    const a = generateHair(style, loadScalp(), ops), b = generateHair(style, loadScalp(), ops);
    expect(Array.from(a.lods[0].position.slice(0, 300))).toEqual(Array.from(b.lods[0].position.slice(0, 300)));
    const m = mirrorOp(ops[0] as BrushOp, 9);
    expect(m.c[0]).toBe(-0.03);
    expect(m.d![2]).toBe(0.002);
    expect(m.id).toBe(9);
  });

  it('keeps only the last of repeated card edits in a stroke when saving', () => {
    const root: [number, number, number] = [0.01, 0.08, 0.02];
    const ops: GroomOp[] = [1, 2, 3].map((w, i) => ({ kind: 'card', id: i, stroke: 7, root, layer: 1, width: w }));
    ops.push({ kind: 'card', id: 4, stroke: 7, root, layer: 1, roll: 0.2 });
    const c = compact(ops);
    expect(c).toHaveLength(2);
    expect((c[0] as { width: number }).width).toBe(3);
  });
});

describe('long hair and cuts', () => {
  it('ends blunt cuts on their cut line', () => {
    const style = styleById('blunt-bob')!;
    const { guides } = growGuides(style, loadScalp());
    const cut = style.growth.cuts![0];
    for (const g of guides) {
      for (let k = 0; k < g.points.length; k += 3) {
        expect(g.points[k + 1]).toBeGreaterThan(cut.y + (cut.tilt ?? 0) * g.points[k + 2] - 0.012);
      }
    }
  });

  it('keeps long hair out of the face', () => {
    for (const id of ['long-straight-centre', 'long-wavy-side-part', 'lob-side-part', 'messy-waves']) {
      const { guides } = growGuides(styleById(id)!, loadScalp());
      let inFace = 0;
      for (const g of guides) {
        for (let k = 0; k < g.points.length; k += 3) {
          const x = g.points[k], y = g.points[k + 1], z = g.points[k + 2];
          if (y < -0.01 && y > -0.1 && z > 0.06 && Math.abs(x) < 0.035) inFace++;
        }
      }
      expect(inFace, id).toBe(0);
    }
  });

  it('builds a bun from wrapped cards', () => {
    const style = styleById('high-bun-bangs')!;
    const { guides } = growGuides(style, loadScalp());
    const bun = guides.filter((g) => g.rootHeight === 0);
    expect(bun).toHaveLength(style.bun!.cards);
    const [cx, cy, cz] = style.bun!.centre;
    for (const g of bun) expect(Math.hypot(g.points[0] - cx, g.points[1] - cy, g.points[2] - cz)).toBeLessThan(0.05);
  });
});

describe('fades', () => {
  const fade = FADE_PRESETS.skinMid.fade!;
  const earTop = DEFAULT_SCALP.ears.y + DEFAULT_SCALP.ears.height;

  it('is a gradient: length only ever grows going up the head, from skin to the full length', () => {
    for (const az of [1.25, 2.4, Math.PI]) {
      let last = -1;
      const seen: number[] = [];
      for (let y = -0.08; y <= 0.09; y += 0.002) {
        const l = fadeLength(fade, scalpPoint(...onHead(az, y)), 0.04);
        expect(l).toBeGreaterThanOrEqual(last - 1e-9);
        last = l;
        seen.push(l);
      }
      expect(seen[0]).toBe(0);
      expect(last).toBeCloseTo(0.04, 6);
      // No step anywhere: at most a couple of millimetres of length per 2 mm of height below the blend's top.
      for (let i = 1; i < seen.length; i++) if (seen[i] <= fade.top) expect(seen[i] - seen[i - 1]).toBeLessThan(0.0025);
    }
  });

  it('follows its controls: height, blend, bottom length, drop and burst', () => {
    const side = (f: typeof fade, y: number) => fadeLength(f, scalpPoint(...onHead(1.25, y)), 0.04);
    const y = earTop + 0.02;
    expect(side({ ...fade, height: 0.06 }, y)).toBeLessThan(side({ ...fade, height: 0.02 }, y));
    expect(side({ ...fade, bottom: 0.003 }, earTop - 0.03)).toBeCloseTo(0.003, 6);
    expect(side({ ...fade, blend: 0.06 }, earTop + fade.height - 0.02)).toBeGreaterThan(side({ ...fade, blend: 0.022 }, earTop + fade.height - 0.02));
    // Drop: the same height at the back of the head is longer once the line dips behind the ear.
    const back = (f: typeof fade) => fadeLength(f, scalpPoint(...onHead(Math.PI, 0.0)), 0.04);
    expect(back({ ...fade, drop: 1 })).toBeGreaterThan(back({ ...fade, drop: 0 }) + 0.005);
    // Burst: only the hair round the ear is clipped.
    expect(back({ ...FADE_PRESETS.burst.fade! })).toBeCloseTo(0.04, 6);
    expect(fadeLength(FADE_PRESETS.burst.fade!, scalpPoint(...onHead(1.6, earTop + 0.004)), 0.04)).toBeLessThan(0.002);
  });

  it('hands very short hair to the shells and longer hair to cards, with nothing missing between', () => {
    const style = resolveStyle(styleById('curly-top-fade')!);
    for (let y = -0.07; y <= 0.09; y += 0.002) {
      const sp = scalpPoint(...onHead(1.25, y));
      if (sp.density < 1) continue;
      const cards = style.length(sp), shells = style.scalp.shellLength(sp);
      if (cards > 0) expect(cards).toBeGreaterThan(0.004);
      // Wherever there are no cards yet, the shells carry the hair, up to their limit.
      if (cards === 0 && y > earTop) expect(shells).toBeGreaterThan(0);
      // A coily mass carries longer strands on its surface than a plain coat does.
      expect(shells).toBeLessThanOrEqual(Math.max(SHELL_MAX, style.mass?.shell ?? 0) + 1e-9);
      expect(style.scalp.shellDensity!(sp)).toBeLessThanOrEqual(1);
    }
  });

  it('applies to any style, including shell-only cuts, and can be removed', () => {
    const buzz = styleById('buzz-cut')!;
    const low = scalpPoint(...onHead(1.25, earTop - 0.025)), high = scalpPoint(...onHead(1.25, 0.08));
    const faded = resolveStyle(buzz, { fade: FADE_PRESETS.skinMid.fade! });
    expect(resolveStyle(buzz).scalp.shellLength(low)).toBeGreaterThan(0.001);
    expect(faded.scalp.shellLength(low)).toBe(0);
    expect(faded.scalp.shellLength(high)).toBeGreaterThan(0.003);
    const crew = styleById('crew-cut')!;
    expect(resolveStyle(crew, { fade: null }).fade).toBeUndefined();
    expect(resolveStyle(crew, { fade: null }).length(low)).toBeGreaterThan(0.02);
  });
});

describe('texture', () => {
  it('only gives a card a wavy, coiled or spiky strip when its layer asks for one', () => {
    const rng = new Random(3);
    for (const style of STYLES) {
      for (const layer of style.cards.layers) {
        const wanted = new Set(layer.strips.flat());
        for (let i = 0; i < 40; i++) {
          const strip = pickStrip(layer, i % 2 ? 0.03 : 0.12, rng);
          for (const t of ['wavy', 'curly', 'spiky'] as const) if (strip.tags.includes(t)) expect(wanted.has(t), `${style.id}/${layer.name} got ${strip.name}`).toBe(true);
        }
      }
    }
    expect(atlasStrips().some((s) => s.tags.includes('curly') && s.tags.includes('mid'))).toBe(true); // the trap this guards against
  });

  it('curls straight hair and relaxes coily hair', () => {
    const strips = (id: string, s: Parameters<typeof resolveStyle>[1]) => resolveStyle(styleById(id)!, s).cards.layers.flatMap((l) => l.strips.flat());
    expect(strips('crew-cut', {})).not.toContain('curly');
    expect(strips('crew-cut', { texture: { curl: 0.9 } })).toContain('curly');
    expect(strips('crew-cut', { texture: { curl: 0.35 } })).toContain('wavy');
    expect(strips('curly-top-fade', {})).toContain('curly');
    expect(strips('curly-top-fade', { texture: { relax: 1 } })).not.toContain('curly');
    // Relaxed hair hangs longer, lies flatter and shines more.
    const natural = resolveStyle(styleById('afro')!), relaxed = resolveStyle(styleById('afro')!, { texture: { relax: 1 } });
    const top = scalpPoint(...onHead(0, 0.09));
    expect(relaxed.length(top)).toBeGreaterThan(natural.length(top) * 1.3);
    expect(relaxed.growth.volume).toBeLessThan(natural.growth.volume * 0.6);
    expect(relaxed.roughness).toBeLessThan(natural.roughness);
    expect(relaxed.shell!.curl!).toBeLessThan(natural.shell!.curl!);
    // Curl on the strands themselves, when asked for.
    expect(resolveStyle(styleById('long-straight-centre')!, { texture: { curl: 0.7, curlSize: 0.02 } }).guideCurl!.radius).toBeGreaterThan(0.005);
    expect(resolveStyle(styleById('long-straight-centre')!).guideCurl).toBeUndefined();
  });

  it('length, volume and density settings scale the style', () => {
    const base = styleById('messy-medium')!;
    const s = resolveStyle(base, { shape: { length: 1.5, volume: 0.5, density: 0.5 } });
    const top = scalpPoint(...onHead(0, 0.09));
    expect(s.length(top)).toBeCloseTo(base.length(top) * 1.5, 6);
    expect(s.growth.volume).toBeCloseTo(base.growth.volume * 0.5, 6);
    expect(generateHair(s, loadScalp()).lods[0].cards).toBeLessThan(generateHair(resolveStyle(base), loadScalp()).lods[0].cards * 0.7);
  });
});

describe('parts and razor lines', () => {
  it('shaves a hard part: nothing grows in the line, and the scalp shows through', () => {
    const base = styleById('crew-cut')!;
    const style = resolveStyle(base, { fade: null, part: { x: 0.03, angle: 0, length: 0.1, width: 0.003, comb: 0 } });
    expect(style.cutEdge).toBeDefined();
    const before = growGuides(resolveStyle(base, { fade: null }), loadScalp()).guides;
    const after = growGuides(style, loadScalp()).guides;
    expect(after.length).toBeLessThan(before.length);
    for (const g of after) expect(style.cutEdge!(g.root.x, g.root.y, g.root.z)).toBeGreaterThanOrEqual(0.3);
    // On the line itself the edge is fully cut; a centimetre away it is untouched.
    const top = (x: number): [number, number, number] => {
      let y = 0.17;
      for (let i = 0; i < 200; i++) {
        const d = hairCollisionSdf(x, y, 0.02);
        if (d < 1e-4) break;
        y -= Math.max(d * 0.9, 1e-4);
      }
      return [x, y, 0.02];
    };
    expect(style.cutEdge!(...top(0.03))).toBeLessThan(-0.2);
    expect(style.cutEdge!(...top(0.045))).toBeGreaterThan(0.8);
  });

  it('combs hair away from a part on both sides', () => {
    const base = styleById('messy-medium')!;
    const style = resolveStyle(base, { part: { x: 0, angle: 0, length: 0.12, width: 0, comb: 1 } });
    const out: [number, number, number] = [0, 0, 0];
    style.direction(scalpPoint(0.02, 0.09, 0.02), out);
    expect(out[0]).toBeGreaterThan(0.2);
    style.direction(scalpPoint(-0.02, 0.09, 0.02), out);
    expect(out[0]).toBeLessThan(-0.2);
  });

  it('treats razor edits as lines that hair does not grow in, mirrored and undoable as data', () => {
    const line: GroomOp = { kind: 'razor', id: 1, stroke: 1, points: [0.06, 0.05, 0.0, 0.06, 0.05, -0.04], width: 0.003 };
    const mirrored = mirrorOp(line, 2);
    expect(mirrored.points![0]).toBe(-0.06);
    const cuts = razorCuts([line, mirrored, { kind: 'brush', id: 3, stroke: 2, tool: 'comb', c: [0, 0, 0], a: [0, 0, 1], r: 0.01, depth: 0.01, s: 1 }]);
    expect(cuts).toHaveLength(2);
    const style = resolveStyle(styleById('buzz-cut')!, { cuts });
    expect(style.cutEdge!(0.06, 0.05, -0.02)).toBeLessThan(-0.2);
    expect(style.cutEdge!(-0.06, 0.05, -0.02)).toBeLessThan(-0.2);
    expect(style.cutEdge!(0.06, 0.07, -0.02)).toBeGreaterThan(0.8);
    expect(compact([line])).toHaveLength(1);
  });
});

describe('facial hair', () => {
  const at = (f: Parameters<typeof faceHair>[0], x: number, y: number, z: number) => ({ ...faceHair(f, x, y, z, emptyFaceSample()) });
  /** A face with a beard style and a moustache style (a beard that is worn with a moustache brings its own). */
  const face = (beard: string, moustache = 'none') => {
    const f = cloneFaceConfig(DEFAULT_FACE);
    applyMoustachePreset(f, moustache);
    applyBeardPreset(f, beard);
    return f;
  };
  // Points on the face: chin, cheek, upper lip, lips, brow.
  const chin: [number, number, number] = [0, -0.108, 0.077], cheek: [number, number, number] = [0.055, -0.085, 0.03];
  const lip: [number, number, number] = [0.008, -0.06, 0.086], mouth: [number, number, number] = [0.006, -0.076, 0.082];

  it('is clean shaven by default, with eyebrows', () => {
    expect(at(DEFAULT_FACE, ...chin).edge).toBeLessThanOrEqual(-0.2);
    expect(at(DEFAULT_FACE, ...lip).edge).toBeLessThanOrEqual(-0.2);
    const brow = at(DEFAULT_FACE, 0.03, 0.019, 0.08);
    expect(brow.edge).toBeGreaterThan(0.8);
    expect(brow.stretch).toBeGreaterThan(1);
    expect(at(DEFAULT_FACE, 0, 0.019, 0.085).edge).toBeLessThan(0); // the gap between them
  });

  it('places each style where it belongs', () => {
    expect(at(face('full', 'connected'), ...chin).edge).toBeGreaterThan(0.8);
    expect(at(face('full', 'connected'), ...cheek).edge).toBeGreaterThan(0.8);
    expect(at(face('full', 'connected'), ...lip).edge).toBeGreaterThan(0.8);
    expect(at(face('goatee'), ...chin).edge).toBeGreaterThan(0.8);
    expect(at(face('goatee'), ...cheek).edge).toBeLessThan(0);
    expect(at(face('goatee'), ...lip).edge).toBeLessThan(0);
    expect(at(face('none', 'chevron'), ...lip).edge).toBeGreaterThan(0.8);
    expect(at(face('none', 'chevron'), ...chin).edge).toBeLessThan(0);
    expect(at(face('muttonChops'), ...cheek).edge).toBeGreaterThan(0.8);
    expect(at(face('muttonChops'), ...chin).edge).toBeLessThan(0);
    // Never on the lips.
    for (const f of [face('full', 'connected'), face('circle'), face('none', 'horseshoe')]) expect(at(f, ...mouth).edge).toBeLessThan(0);
  });

  it('follows the beard controls: length, a fade up the sides, the cheek line', () => {
    const f = face('full');
    expect(at(f, ...chin).length).toBeCloseTo(f.beard.length, 6);
    const fadedSides = { ...f, beard: { ...f.beard, sides: 0.2 } };
    expect(at(fadedSides, 0.066, -0.06, 0.005).length).toBeLessThan(at(fadedSides, ...chin).length * 0.5);
    const high: [number, number, number] = [0.05, -0.06, 0.045];
    expect(at({ ...f, beard: { ...f.beard, cheekLine: 1 } }, ...high).edge).toBeGreaterThan(0.8);
    expect(at({ ...f, beard: { ...f.beard, cheekLine: 0 } }, ...high).edge).toBeLessThan(0);
  });

  it('says which hair a point carries, and gives beard and moustache their own settings', () => {
    const f = face('full', 'chevron');
    expect(at(f, ...chin).part).toBe(1);
    expect(at(f, ...lip).part).toBe(2);
    expect(at(DEFAULT_FACE, 0.03, 0.019, 0.08).part).toBe(3);
    expect(at(DEFAULT_FACE, 0.03, 0.019, 0.08).length).toBeCloseTo(DEFAULT_FACE.brows.hairLength, 6);
    // Straight hair to start with; coiling, density and fullness are each part's own.
    expect(f.beard.coil).toBe(false);
    expect(f.moustache.coil).toBe(false);
    expect(f.beard.fullness).toBeCloseTo(0.5);
    f.beard.coil = true;
    f.beard.density = 0.4;
    expect(at(f, ...chin).density).toBeCloseTo(0.4, 5);
    expect(at(f, ...lip).density).toBeCloseTo(f.moustache.density, 5);
    // A file saved before these settings existed gets them filled in.
    const old = normalizeFaceConfig({ beard: { length: 0.01 } as never });
    expect(old.beard).toMatchObject({ length: 0.01, coil: false, relax: 0, fullness: 0.5, patchy: 0, reach: 1 });
    expect(old.moustache).toMatchObject({ coil: false, relax: 0, curl: 0, lift: 0 });
    expect(old.brows.relax).toBe(0);
  });

  it('keeps every style recognisable, brings a beard its moustache, and leaves coiling alone', () => {
    for (const id of Object.keys(BEARD_PRESETS)) {
      const f = face(id);
      expect(beardPresetOf(f.beard), id).toBe(id);
      const worn = BEARD_PRESETS[id].moustache;
      if (worn) expect(moustachePresetOf(f.moustache), id).toBe(worn);
    }
    for (const id of Object.keys(MOUSTACHE_PRESETS)) expect(moustachePresetOf(face('none', id).moustache), id).toBe(id);
    expect(Object.keys(BEARD_PRESETS).length).toBeGreaterThanOrEqual(30);
    expect(Object.keys(MOUSTACHE_PRESETS).length).toBeGreaterThanOrEqual(18);
    // Coiled hair stays coiled through a change of style, and the style is still recognised.
    const f = face('full');
    f.beard.coil = true;
    f.beard.coilSize = 0.004;
    applyBeardPreset(f, 'goatee');
    expect(f.beard.coil).toBe(true);
    expect(f.beard.coilSize).toBe(0.004);
    expect(beardPresetOf(f.beard)).toBe('goatee');
    // Relaxing is the hair's too: it stays through a change of style, for beard, moustache and brows alike.
    f.beard.relax = 0.6;
    f.moustache.relax = 0.4;
    f.brows.relax = 0.8;
    applyBeardPreset(f, 'circle');
    applyBrowPreset(f, 'thick');
    expect(f.beard.relax).toBe(0.6);
    expect(f.moustache.relax).toBe(0.4);
    expect(f.brows.relax).toBe(0.8);
    expect(beardPresetOf(f.beard)).toBe('circle');
    expect(moustachePresetOf(f.moustache)).toBe('connected');
    expect(browPresetOf(f.brows)).toBe('thick');
    // A beard without a moustache of its own leaves the one that is there.
    applyMoustachePreset(f, 'handlebar');
    applyBeardPreset(f, 'full');
    expect(moustachePresetOf(f.moustache)).toBe('handlebar');
  });

  it('shapes the styles the new settings are for', () => {
    // A Balbo's jaw hair stops a third of the way back; a chin curtain's runs to the ear.
    const jawBack: [number, number, number] = [0.062, -0.1, 0.012], jawFront: [number, number, number] = [0.03, -0.112, 0.062];
    expect(at(face('chinCurtain'), ...jawBack).edge).toBeGreaterThan(0.8);
    expect(at(face('balbo'), ...jawBack).edge).toBeLessThan(0);
    expect(at(face('balbo'), ...jawFront).edge).toBeGreaterThan(0.5);
    // A handlebar's ends turn up: hair grows above the corner of the mouth, out past it.
    const beyond: [number, number, number] = [0.03, -0.066, 0.07];
    expect(at(face('none', 'handlebar'), ...beyond).edge).toBeGreaterThan(0.5);
    expect(at(face('none', 'chevron'), ...beyond).edge).toBeLessThan(0);
    expect(at(face('none', 'handlebar'), ...beyond).dy).toBeGreaterThan(0);
    // A lampshade is trimmed clear of the lip.
    const onLip: [number, number, number] = [0.004, -0.0646, 0.088];
    expect(at(face('none', 'chevron'), ...onLip).edge).toBeGreaterThan(0.5);
    expect(at(face('none', 'lampshade'), ...onLip).edge).toBeLessThan(0.2);
    // A patchy beard is thinner than a full one somewhere on the cheek, never thicker.
    const full = face('full'), patchy = { ...full, beard: { ...full.beard, patchy: 1 } };
    let thinner = 0;
    for (let i = 0; i < 40; i++) {
      const pt: [number, number, number] = [0.04 + 0.0006 * i, -0.08 - 0.0004 * i, 0.055 - 0.0006 * i];
      const a = at(full, ...pt), b = at(patchy, ...pt);
      expect(b.density).toBeLessThanOrEqual(a.density + 1e-9);
      if (b.density < a.density * 0.6) thinner++;
    }
    expect(thinner).toBeGreaterThan(3);
  });

  it('moves an outline line by its points, with the sliders still working', () => {
    const f = face('full', 'chevron');
    const cheek = FACE_LINES.beard[0], neck = FACE_LINES.beard[1];
    expect(faceLineKnots(f, 'beard', 'cheek')).toHaveLength(cheek.knots.length);
    const mid = cheek.knots[2];
    const before = faceLineY(f, 'beard', 'cheek', mid), end = faceLineY(f, 'beard', 'cheek', cheek.knots[4]);
    // Lower the middle of the cheek line by 8 mm.
    const g = cloneFaceConfig(f);
    editFaceLine(g, 'beard', 'cheek', 1, (knots) => (knots[2] = [mid, -0.008]));
    expect(faceLineY(g, 'beard', 'cheek', mid)).toBeCloseTo(before - 0.008, 4);
    expect(faceLineY(g, 'beard', 'cheek', cheek.knots[4])).toBeCloseTo(end, 4);
    expect(faceLineY(g, 'beard', 'cheek', mid, -1)).toBeCloseTo(before - 0.008, 4); // mirrored
    // The hair follows: a point just under the old line is now bare.
    const x = Math.sin(mid) * 0.07, z = Math.cos(mid) * 0.07;
    expect(at(f, x, before - 0.004, z).edge).toBeGreaterThan(0.5);
    expect(at(g, x, before - 0.004, z).edge).toBeLessThan(0);
    expect(at(g, x, before - 0.012, z).edge).toBeGreaterThan(0.5);
    // The slider still raises and lowers the whole line, the moved point with it.
    const h = cloneFaceConfig(g);
    h.beard.cheekLine = 1;
    expect(faceLineY(h, 'beard', 'cheek', mid)).toBeGreaterThan(faceLineY(g, 'beard', 'cheek', mid) + 0.003);
    expect(beardPresetOf(g.beard)).toBeNull();

    // Each side on its own: only the side that is edited moves.
    setOutlineSymmetric(g, 'beard', false);
    editFaceLine(g, 'beard', 'cheek', -1, (knots) => (knots[2] = [mid, 0.004]));
    const own = cloneFaceConfig(g);
    expect(faceLineY(own, 'beard', 'cheek', mid, -1)).toBeCloseTo(before + 0.004, 4);
    expect(faceLineY(own, 'beard', 'cheek', mid, 1)).toBeCloseTo(before - 0.008, 4);
    // A point on the middle of the face belongs to both sides.
    editFaceLine(own, 'beard', 'neck', 1, (knots, mine) => (knots[0] = [neck.knots[0], mine ? -0.006 : -0.006]), true);
    const both = cloneFaceConfig(own);
    expect(faceLineY(both, 'beard', 'neck', 0, 1)).toBeCloseTo(faceLineY(both, 'beard', 'neck', 0, -1), 6);
    setOutlineSymmetric(both, 'beard', true);
    expect(both.beard.outline!.other).toBeUndefined();

    // A moustache's upper edge, with a sharp corner added.
    const m = cloneFaceConfig(f);
    const top = faceLineY(m, 'moustache', 'top', 0.6);
    editFaceLine(m, 'moustache', 'top', 1, (knots) => knots.push([0.45, -0.002, 1]));
    expect(faceLineKnots(m, 'moustache', 'top').map((k) => k[0])).toEqual([0, 0.3, 0.45, 0.6, 0.85, 1]);
    expect(faceLineY(m, 'moustache', 'top', 0.45)).toBeCloseTo(faceLineY(f, 'moustache', 'top', 0.45) - 0.002, 3);
    expect(faceLineY(m, 'moustache', 'top', 0.6)).toBeCloseTo(top, 4);
    // Outlines survive a copy and a save, and a reset removes them.
    expect(normalizeFaceConfig(JSON.parse(JSON.stringify(m))).moustache.outline).toEqual(m.moustache.outline);
    delete m.moustache.outline;
    expect(cloneFaceConfig(m).moustache).not.toHaveProperty('outline');
  });

  it('fades a beard in from the cheek line and tapers it at the neck', () => {
    const f = face('full');
    const x = Math.sin(0.85) * 0.07, z = Math.cos(0.85) * 0.07, line = faceLineY(f, 'beard', 'cheek', 0.85);
    const faded = { ...f, beard: { ...f.beard, fade: 0.03, fadeTo: 0.0005 } };
    const top = at(faded, x, line - 0.003, z), mid = at(faded, x, line - 0.015, z), low = at(faded, x, line - 0.034, z);
    expect(top.length).toBeLessThan(mid.length);
    expect(mid.length).toBeLessThan(low.length);
    expect(top.length).toBeLessThan(0.002);
    expect(low.length).toBeCloseTo(at(f, x, line - 0.034, z).length, 5);
    expect(top.density).toBeLessThan(low.density); // nearly skin: thin as well as short
    // Neck taper: shorter just above the neckline than well above it.
    const neck = faceLineY(f, 'beard', 'neck', 0.85), nx = Math.sin(0.85) * 0.062, nz = Math.cos(0.85) * 0.062;
    const tapered = { ...f, beard: { ...f.beard, neckFade: 0.012 } };
    expect(at(tapered, nx, neck + 0.002, nz).length).toBeLessThan(at(f, nx, neck + 0.002, nz).length * 0.5);
  });

  it('takes the brushes and the razor on the hair of the face', () => {
    const f = face('full');
    const brush = (tool: BrushOp['tool'], c: [number, number, number], s: number, d?: [number, number, number]): BrushOp => ({ kind: 'brush', id: 1, stroke: 1, tool, c, a: [0, 0, -1], r: 0.012, depth: 0.03, s, d });
    // What is drawn on the beard belongs to the face; what is drawn on the head, or with a tool that has no use there, to the hairstyle.
    expect(isFaceEdit(f, brush('length', chin, -1))).toBe(true);
    expect(isFaceEdit(f, brush('length', [0, 0.1, 0.03], -1))).toBe(false);
    expect(isFaceEdit(f, brush('clump', chin, 1))).toBe(false);
    expect(isFaceEdit(DEFAULT_FACE, brush('length', chin, -1))).toBe(false); // clean shaven: nothing to brush
    const line: GroomOp = { kind: 'razor', id: 2, stroke: 2, points: [0.03, -0.1, 0.066, 0.045, -0.092, 0.05], width: 0.003 };
    expect(isFaceEdit(f, line)).toBe(true);

    // A razor line shaves a line; the erase brush a patch; both leave the rest alone.
    const cut = { ...f, groom: [line] };
    expect(at(cut, 0.0375, -0.096, 0.058).edge).toBeLessThan(-0.2);
    expect(at(cut, ...chin).edge).toBeGreaterThan(0.8);
    const patch = { ...f, groom: [brush('erase', cheek, 1)] };
    expect(at(patch, ...cheek).edge).toBeLessThan(-0.2);
    expect(at(patch, ...chin).edge).toBeGreaterThan(0.8);
    expect(isFaceEdit(patch, brush('erase', cheek, -1))).toBe(true); // it can be put back

    // Length, lift and comb act hair by hair, strongest at the brush's middle, not at all outside it.
    const out = { length: 1, lift: 0, dx: 0, dy: 0, dz: 0 };
    const ops = [brush('length', chin, -1), brush('length', chin, -1), brush('lift', chin, 1), brush('comb', chin, 1, [0.004, 0, 0])];
    faceGroomAt(ops, ...chin, out);
    expect(out.length).toBeLessThan(0.65);
    expect(out.lift).toBeGreaterThan(0.2);
    expect(out.dx).toBeGreaterThan(0.5);
    faceGroomAt(ops, chin[0] + 0.02, chin[1], chin[2], out);
    expect(out).toEqual({ length: 1, lift: 0, dx: 0, dy: 0, dz: 0 });
    // The edits travel with the face: copied, saved and loaded.
    expect(cloneFaceConfig(cut).groom).toEqual([line]);
    expect(normalizeFaceConfig(JSON.parse(JSON.stringify(cut))).groom).toEqual([line]);
    expect(cloneFaceConfig(f)).not.toHaveProperty('groom');
  });

  it('grows eyelashes along both lids of both eyes', () => {
    const lashes = lashRoots(DEFAULT_FACE.lashes);
    const upper = lashes.filter((l) => !l.lower), lower = lashes.filter((l) => l.lower);
    expect(upper.length).toBeGreaterThan(120);
    expect(lower.length).toBeGreaterThan(50);
    expect(upper.filter((l) => l.x > 0).length).toBe(upper.filter((l) => l.x < 0).length);
    for (const l of lashes) {
      expect(Math.abs(l.x)).toBeGreaterThan(0.015);
      expect(Math.abs(l.x)).toBeLessThan(0.045);
      expect(l.dz).toBeGreaterThan(0.5); // out from the face
      expect(Math.hypot(l.dx, l.dy, l.dz)).toBeCloseTo(1, 5);
    }
    // Longest in the middle of the lid; none when their length is 0.
    const byX = upper.filter((l) => l.x > 0).sort((a, b) => a.x - b.x);
    expect(byX[Math.floor(byX.length / 2)].length).toBeGreaterThan(byX[0].length);
    expect(lashRoots({ ...DEFAULT_FACE.lashes, length: 0, lower: 0 })).toHaveLength(0);
    expect(lashRoots(DEFAULT_FACE.lashes)).toEqual(lashes); // the same lashes every time
  });

  it('shows the face\'s hair without the head\'s', () => {
    const style = resolveStyle(styleById('buzz-cut')!, {});
    const f = face('full');
    const out = emptyFieldSample();
    expect(hairField(style, f, 0, 0.1, 0.02, out).edge).toBeGreaterThan(0.8);
    expect(hairField(style, f, 0, 0.1, 0.02, out, false, false).edge).toBeLessThanOrEqual(-0.2);
    hairField(style, f, ...chin, out, false, false);
    expect(out.edge).toBeGreaterThan(0.8);
    expect(out.part).toBe(1);
    expect(out.shell).toBeCloseTo(f.beard.length, 6);
    // A beard far longer than the head's short hair keeps its own length.
    hairField(style, { ...f, beard: { ...f.beard, length: 0.05 } }, ...chin, out);
    expect(out.shell).toBeCloseTo(0.05, 6);
  });

  it('cuts slits into an eyebrow', () => {
    const plain = at(DEFAULT_FACE, 0.012 + 0.046 * 0.78, 0.0165, 0.07);
    const slit = at({ ...DEFAULT_FACE, brows: { ...DEFAULT_FACE.brows, slits: 1 } }, 0.012 + 0.046 * 0.78, 0.0165, 0.07);
    expect(plain.edge).toBeGreaterThan(0.5);
    expect(slit.edge).toBeLessThan(0);
  });
});

describe('coily hair', () => {
  it('lets each corner of the sideburn be moved on its own', () => {
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    const before = sideburnCorners(cfg);
    // The front corner of the foot: down and forwards (a point).
    moveSideburnCorner(cfg, 'front', before.front[0] + 0.006, before.front[1] - 0.012);
    let after = sideburnCorners(cfg);
    expect(after.front[0]).toBeCloseTo(before.front[0] + 0.006, 4);
    expect(after.front[1]).toBeCloseTo(before.front[1] - 0.012, 4);
    expect(after.top[0]).toBeCloseTo(before.top[0], 4);
    expect(after.back[1]).toBeCloseTo(before.back[1], 4);
    // The front edge at the temple: forwards, the foot staying where it is.
    moveSideburnCorner(cfg, 'top', after.top[0] + 0.005, after.top[1]);
    const moved = sideburnCorners(cfg);
    expect(moved.top[0]).toBeCloseTo(after.top[0] + 0.005, 4);
    expect(moved.front[0]).toBeCloseTo(after.front[0], 4);
    expect(moved.front[1]).toBeCloseTo(after.front[1], 4);
    // The shape is what the scalp grows hair in: there is hair just inside the moved corner.
    setScalpConfig(cfg);
    after = sideburnCorners(cfg);
    loadHead();
    let x = 0.2;
    const [z, y] = [after.front[0] - 0.004, after.front[1] + 0.006];
    for (let i = 0; i < 200; i++) {
      const d = hairCollisionSdf(x, y, z);
      if (d < 1e-4) break;
      x -= Math.max(d * 0.9, 1e-4);
    }
    expect(scalpPoint(x, y, z).sideburn).toBeGreaterThan(0.5);
  });

  it('stands on the scalp above a fade: no further out than a wall rising from the fade line', () => {
    loadHead();
    for (const id of ['high-top-fade', 'afro-fade', 'curly-high-top']) {
      const style = resolveStyle(styleById(id)!);
      let checked = 0;
      for (let az = 0.9; az <= 2.6; az += 0.17) {
        for (let y = 0.02; y <= 0.085; y += 0.008) {
          const [x, yy, z] = onHead(az, y);
          const sp = scalpPoint(x, yy, z);
          const line = fadeLine(style.fade!, sp);
          const h = style.massHeight!(sp);
          if (h < 0.006 || y < line) continue;
          // The head's outline at the fade line, in this point's direction.
          const [lx, , lz] = onHead(Math.atan2(x, z + 0.008), line);
          const e = 0.003;
          const n = [hairCollisionSdf(x + e, yy, z) - hairCollisionSdf(x - e, yy, z), hairCollisionSdf(x, yy + e, z) - hairCollisionSdf(x, yy - e, z), hairCollisionSdf(x, yy, z + e) - hairCollisionSdf(x, yy, z - e)];
          const nl = Math.hypot(n[0], n[1], n[2]);
          const out = Math.hypot(x + (n[0] / nl) * h, z + 0.008 + (n[2] / nl) * h);
          // A few millimetres of margin, a gentle lean out with height, and the slice's own sampling.
          expect(out).toBeLessThan(Math.hypot(lx, lz + 0.008) + 0.012 + 0.2 * Math.max(0, yy + (n[1] / nl) * h - line));
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(10);
    }
  });
});

describe('parts with settings of their own', () => {
  it('gives the sideburns hair of their own, shown alone or with the rest', () => {
    const style = resolveStyle(styleById('buzz-cut')!, {});
    const out = emptyFieldSample();
    // A point in the sideburn, in front of the ear; one on top of the head.
    const sb: [number, number, number] = [0.068, -0.012, 0.012], top: [number, number, number] = [0, 0.1, 0.02];
    expect(scalpPoint(...sb).sideburn).toBeGreaterThan(0.9);
    expect(sideburnsOwnHair()).toBe(false);
    expect(hairField(style, null, ...sb, out).part).toBe(0); // as the haircut cuts it
    const asCut = out.shell;
    // Alone: the sideburn stays, the rest of the head's hair goes.
    expect(hairField(style, null, ...sb, out, false, 'sideburns').edge).toBeGreaterThan(0.5);
    expect(hairField(style, null, ...top, out, false, 'sideburns').edge).toBeLessThanOrEqual(-0.2);
    // With a length, a curl or a colour of its own it is a part of its own, at its own length.
    const cfg = cloneScalpConfig(DEFAULT_SCALP);
    cfg.sideburns = { ...cfg.sideburns, hairLength: 0.012, coil: true };
    setScalpConfig(cfg);
    expect(sideburnsOwnHair()).toBe(true);
    hairField(style, null, ...sb, out);
    expect(out.part).toBe(4);
    expect(out.shell).toBeCloseTo(0.012, 6);
    expect(out.shell).not.toBeCloseTo(asCut, 4);
    expect(hairField(style, null, ...top, out).part).toBe(0);
    // A style changes its shape and leaves its hair's nature; the style is still recognised.
    const pointed = sideburnPreset('pointed', cfg.sideburns);
    expect(pointed).toMatchObject({ angle: SIDEBURN_PRESETS.pointed.shape.angle, hairLength: 0.012, coil: true });
    expect(sideburnPresetOf(pointed)).toBe('pointed');
    expect(sideburnPresetOf(DEFAULT_SCALP.sideburns)).toBe('classic');
    // A style of one's own comes back as saved, the hair's nature apart.
    const saved = JSON.parse(JSON.stringify({ ...pointed, width: 0.031 })) as object;
    const again = sideburnStyle(saved, { ...DEFAULT_SCALP.sideburns, relax: 1 });
    expect(again).toMatchObject({ width: 0.031, relax: 1, coil: false, hairLength: 0 });
    expect(isSideburnStyle(saved, again)).toBe(true);
    expect(isSideburnStyle(saved, DEFAULT_SCALP.sideburns)).toBe(false);
  });

  it('keeps a colour of its own, and saved styles, apart from the style in use', () => {
    const f = cloneFaceConfig(DEFAULT_FACE);
    applyBeardPreset(f, 'full');
    f.beard.color = { melanin: 0.5, redness: 0.6, grey: 0.3 };
    f.beard.relax = 1.8;
    // The colour is the hair's: it survives a change of style and a copy, and the style is still recognised.
    applyBeardPreset(f, 'goatee');
    expect(f.beard.color).toEqual({ melanin: 0.5, redness: 0.6, grey: 0.3 });
    expect(beardPresetOf(f.beard)).toBe('goatee');
    expect(cloneFaceConfig(f).beard.color).toEqual(f.beard.color);
    expect(cloneFaceConfig(f).beard.color).not.toBe(f.beard.color);
    delete f.beard.color;
    expect(cloneFaceConfig(f).beard).not.toHaveProperty('color');
    // A style of one's own: the shape as saved (outline and all), the hair's nature as it is now.
    editFaceLine(f, 'beard', 'neck', 1, (knots) => (knots[0] = [0, 0.004]));
    const saved = JSON.parse(JSON.stringify(f.beard)) as object;
    const g = cloneFaceConfig(DEFAULT_FACE);
    g.beard.coil = true;
    expect(isPartStyle(g, 'beard', saved)).toBe(false);
    applyPartStyle(g, 'beard', saved);
    expect(g.beard.outline).toEqual(f.beard.outline);
    expect(g.beard.length).toBe(f.beard.length);
    expect(g.beard.coil).toBe(true);
    expect(g.beard.relax).toBe(0);
    expect(isPartStyle(g, 'beard', saved)).toBe(true);
    // The store keeps them by tab, apart from the history, and they travel in the file.
    const store = new GroomStore(false);
    const mine = store.saveStyle('beard', 'Mine', saved, 'data:image/png;base64,AAAA');
    expect(store.userStyles('beard')).toHaveLength(1);
    expect(store.canUndo).toBe(false);
    const other = new GroomStore(false);
    other.load(JSON.parse(JSON.stringify(store.toFile())));
    expect(other.userStyles('beard')[0]).toMatchObject({ id: mine.id, name: 'Mine' });
    store.deleteStyle('beard', mine.id);
    expect(store.userStyles('beard')).toHaveLength(0);
    // The skin tone is the character's: saved, loaded, and a step of the history.
    store.setSkin('#614437');
    store.commit();
    expect(store.toFile().skin).toBe('#614437');
    expect(store.undo()).toMatchObject({ skin: true });
    expect(store.skin).toBeNull();
  });
});

describe('history', () => {
  const dab = (id: number, stroke: number): GroomOp => ({ kind: 'brush', id, stroke, tool: 'comb', c: [0, 0.1, 0], a: [0, 0, 1], r: 0.01, depth: 0.01, s: 1 });

  it('takes back and puts back every kind of change, one step each', () => {
    const store = new GroomStore(false);
    expect(store.canUndo).toBe(false);
    expect(store.undo()).toBeNull();

    // A beard style.
    let f = cloneFaceConfig(store.face);
    applyBeardPreset(f, 'full');
    store.setFace(f);
    expect(store.commit()).toBe(true);
    expect(store.commit()).toBe(false); // nothing new: no step
    // A slider on its way is not a step; letting it go is one, whatever it passed through.
    for (const length of [0.02, 0.025, 0.03]) {
      f = cloneFaceConfig(store.face);
      f.beard.length = length;
      store.setFace(f);
    }
    store.commit();
    // A style's settings, a brush stroke of two dabs (one step), a hairline preset.
    store.setSettings('buzz-cut', { texture: { relax: 1.5 } });
    store.commit();
    store.push('buzz-cut', dab(1, 7));
    store.push('buzz-cut', dab(2, 7));
    store.setScalp({ ...store.scalp, hairline: HAIRLINE_PRESETS.receding.shape });
    store.commit();
    expect(store.canUndo).toBe(true);
    expect(store.canRedo).toBe(false);

    // Back, one step at a time, each saying what it changed.
    let c = store.undo()!;
    expect(c).toMatchObject({ scalp: true, face: false });
    expect(store.scalp.hairline.forehead).toBe(DEFAULT_SCALP.hairline.forehead);
    c = store.undo()!;
    expect([...c.styles]).toEqual(['buzz-cut']);
    expect(store.editsFor('buzz-cut')).toHaveLength(0); // both dabs of the stroke
    c = store.undo()!;
    expect([...c.styles]).toEqual(['buzz-cut']);
    expect(store.hasSettings('buzz-cut')).toBe(false);
    c = store.undo()!;
    expect(c).toMatchObject({ scalp: false, face: true });
    expect(store.face.beard.length).toBeCloseTo(0.011, 6); // the style's own, not a value the slider passed through
    store.undo();
    expect(store.face.beard.length).toBe(0);
    expect(store.canUndo).toBe(false);

    // And forward again.
    for (let i = 0; i < 5; i++) expect(store.redo()).not.toBeNull();
    expect(store.redo()).toBeNull();
    expect(store.face.beard.length).toBeCloseTo(0.03, 6);
    expect(store.settingsFor('buzz-cut').texture!.relax).toBe(1.5);
    expect(store.editsFor('buzz-cut')).toHaveLength(2);
    expect(store.scalp.hairline.forehead).toBe(HAIRLINE_PRESETS.receding.shape.forehead);

    // A new change after going back drops what could have been redone; a reset of a style's edits is a step too.
    store.undo();
    store.reset('buzz-cut');
    expect(store.canRedo).toBe(false);
    expect(store.hasEdits('buzz-cut')).toBe(false);
    store.undo();
    expect(store.editsFor('buzz-cut')).toHaveLength(2);
    // A change still in progress is not lost by an undo: it becomes a step, then is taken back.
    f = cloneFaceConfig(store.face);
    f.moustache.length = 0.006;
    store.setFace(f);
    store.undo();
    expect(store.face.moustache.length).toBe(0);
    store.redo();
    expect(store.face.moustache.length).toBe(0.006);
  });
});
