// The facade shader's doors and windows by kind (Quality.openings; src/gen/openings.ts plans them, src/render/openings.ts
// holds the records). Included in FACADE_GLSL (src/render/materials.ts) where OPENINGS > 0; facade() calls opLoad() for
// the wall's record, then opDoor() and opWindow() in place of its own door and window where the record has a kind.
// Sizes from docs/research/houses/parts-research.md §3 and §4. Everything band-limited by the pixel's footprint (px):
// a line thinner than a pixel becomes its share of the colour, then nothing.
//
// OPENINGS 2 (Ultra) sets the glass and the door back in their reveal (opPar: the view ray across the wall, per metre
// of depth) and stands the bars proud of the wall, within OP_DEPTH_R metres.
import { OPEN_PER_ROW, OPEN_W } from '../gen/openings';

/** the openings' reach (m): each building's between these, by its index */
export const OP_NEAR = 200, OP_FAR = 280;

export const OPENINGS_GLSL = /* glsl */ `
  uniform sampler2D uOpenRec;
  uniform sampler2D uOpenPage;
  // (the record's door, windows and where it is, looked up once a vertex: OPENINGS_VERT)
  flat varying vec4 vOpD;
  flat varying vec4 vOpW;
  flat varying vec4 vOpX;
  // the record of this pixel's building (opLoad), and the view across the wall for the depth (set before facade())
  ivec2 opAt = ivec2(0);
  float opEdge = 255.0, opBalcN = 0.0, opBarsF = 0.0;
  vec4 opD = vec4(0.0), opW = vec4(0.0);
  vec3 opPar = vec3(0.0);          // (x along the wall, y up) per metre into it; z its weight (0 beyond the range)
  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  vec4 opTex(int k) { return floor(texelFetch(uOpenRec, opAt + ivec2(k, 0), 0) * 255.0 + 0.5); }
  vec3 opCol(int k) { return pow(texelFetch(uOpenRec, opAt + ivec2(k, 0), 0).rgb, vec3(2.2)); }
  /** this pixel's building's record: its door (opD: kind, flags, edge, bay) and windows (opW: kind, tint, sill | hood
   *  << 4, bars pattern), as its vertices looked them up; false when they carry no tag or its chunk's rows are not in */
  bool opLoad() {
    if (vOpX.z < -0.5) return false;
    opAt = ivec2(vOpX.zw);
    opEdge = vOpX.x;
    opD = vOpD;
    opW = vOpW;
    opBalcN = mod(vOpX.y, 16.0);
    opBarsF = mod(floor(vOpX.y / 16.0), 256.0);
    return true;
  }
  /** a balcony's door in bay bi of this wall on floor fi (the balconies' spans, texels 8 to 11) */
  bool opBalcony(float bi, float fi) {
    for (int s = 0; s < 4; s++) {
      if (float(s) >= opBalcN) break;
      vec4 b = opTex(8 + s);
      if (abs(b.x - opEdge) < 0.5 && bi > b.y - 0.5 && bi < b.z + 0.5 && mod(floor(b.w / exp2(fi)), 2.0) > 0.5) return true;
    }
    return false;
  }
  /** a line of width w (m) at distance d, by the pixel's footprint: its coverage, the mean where it is under a pixel */
  float opLine(float d, float w, float aa) {
    float a = max(aa, 1e-4);
    return (1.0 - smoothstep(0.5 * w - 0.5 * a, 0.5 * w + 0.5 * a, d)) * min(1.0, w / a) + 0.0;
  }
  /** a raised panel's light and shade: inside rect (centre c, half size h) a bevel b wide, lit from the top left */
  float opPanel(vec2 p, vec2 c, vec2 h, float b, float aa) {
    vec2 q = p - c, e = h - abs(q);
    float inside = step(0.0, min(e.x, e.y));
    float m = min(e.x, e.y);
    float bev = inside * (1.0 - smoothstep(b - aa, b + aa, m));
    // (the bevel's face: up and left lighter, down and right darker)
    float side = e.x < e.y ? (q.x < 0.0 ? 0.14 : -0.16) : (q.y > 0.0 ? 0.16 : -0.2);
    float groove = (1.0 - smoothstep(0.0, 0.012 + aa, abs(m))) ;
    return bev * side - 0.25 * groove;
  }

  /** burglar bars over a w x h opening (p from its bottom left, m) in pattern pat: their coverage */
  float opBars(vec2 p, float w, float h, float pat, float aa) {
    float bw = 0.014, pitch = 0.11;
    // (the frame of flat bar round it)
    float fr = opLine(min(min(p.x, w - p.x), min(p.y, h - p.y)), 0.05, aa);
    float n = max(1.0, floor(w / pitch + 0.5)), ps = w / n;
    float vx = abs(fract(p.x / ps) - 0.5) * ps;
    float vert = opLine(0.5 * ps - vx, bw, aa);
    float b = 0.0;
    if (pat < 1.5) {                                     // verticals, a rail a third of the way up and down
      b = max(vert, opLine(abs(fract(p.y / (h / 3.0) + 0.5) - 0.5) * h / 3.0, 0.03, aa));
    } else if (pat < 2.5) {                              // a grid
      float m = max(1.0, floor(h / 0.15 + 0.5)), qs = h / m;
      b = max(vert, opLine(0.5 * qs - abs(fract(p.y / qs) - 0.5) * qs, bw, aa));
    } else if (pat < 3.5) {                              // a diamond lattice of flat bar
      float s = 0.22;
      float d1 = abs(fract((p.x + p.y) / s) - 0.5) * s * 0.7071, d2 = abs(fract((p.x - p.y) / s) - 0.5) * s * 0.7071;
      b = max(opLine(0.5 * s * 0.7071 - d1, 0.02, aa), opLine(0.5 * s * 0.7071 - d2, 0.02, aa));
    } else if (pat < 4.5) {                              // verticals with scrolls in a band at the top and the foot
      float band = 0.16;
      float inB = step(h - band, p.y) + step(p.y, band);
      vec2 c = vec2((floor(p.x / ps) + 0.5) * ps, p.y > 0.5 * h ? h - band * 0.5 : band * 0.5);
      float ring = abs(length(p - c) - 0.045);
      b = max(vert * (1.0 - inB), inB * opLine(ring, 0.012, aa));
      b = max(b, opLine(abs(p.y - (h - band)), 0.025, aa) + opLine(abs(p.y - band), 0.025, aa));
    } else if (pat < 5.5) {                              // verticals under a sunburst in the top third
      float top = h * 0.66;
      if (p.y > top) {
        vec2 q = p - vec2(0.5 * w, top);
        float a = atan(q.x, q.y), r = length(q);
        float st = 0.26;
        float ray = abs(fract(a / st) - 0.5) * st * r;
        b = opLine(ray, bw, aa) * step(0.06, r) + opLine(abs(r - 0.06), 0.02, aa) + opLine(abs(r - min(0.5 * w, h - top) * 0.92), 0.02, aa);
      } else b = vert;
      b = max(b, opLine(abs(p.y - top), 0.03, aa));
    } else if (pat < 6.5) {                              // "Union Jack": a cross and both diagonals in each half
      float hw = 0.5 * w;
      vec2 q = vec2(mod(p.x, hw), p.y);
      float dg1 = abs(q.x / hw - q.y / h) * min(hw, h) * 0.7, dg2 = abs(q.x / hw - (1.0 - q.y / h)) * min(hw, h) * 0.7;
      b = max(max(opLine(dg1, 0.02, aa), opLine(dg2, 0.02, aa)), max(opLine(abs(p.x - hw), 0.025, aa), opLine(abs(p.y - 0.5 * h), 0.025, aa)));
    } else {                                             // verticals with a band of diamonds across the middle
      float mid = 0.5 * h, inB = step(abs(p.y - mid), 0.1);
      float s = 0.2, d = abs(fract((p.x + abs(p.y - mid) * 1.0) / s) - 0.5) * s;
      b = max(vert * (1.0 - inB), inB * opLine(d, 0.016, aa));
      b = max(b, opLine(abs(abs(p.y - mid) - 0.1), 0.02, aa));
    }
    return clamp(max(b, fr), 0.0, 1.0) * step(0.0, p.x) * step(p.x, w) * step(0.0, p.y) * step(p.y, h);
  }

  /** the bars' paint, rusting where water stands (low on each bar, at the welds) */
  vec3 opBarCol(vec2 p, float hs) {
    vec4 bc = opTex(5);
    vec3 c = pow(bc.rgb / 255.0, vec3(2.2));
    float rust = bc.w / 255.0;
    float r = smoothstep(0.55, 0.85, vnoise(p * vec2(9.0, 3.0) + hs * 17.0) * 0.7 + (1.0 - smoothstep(0.0, 0.4, p.y)) * 0.5) * rust;
    return mix(c, vec3(0.19, 0.08, 0.035), r);
  }

  /** the front door (opD's kind) in an opening w x h at x from its centre line, y above the floor: albedo, roughness,
   *  how much of it is glass (glassK: the room behind shows), its coverage (win) */
  void opDoor(inout vec3 alb, inout float rough, inout float glassK, inout float win, float x, float y, float aa, float lod, float hs) {
    float kind = opD.x, flags = opD.y;
    float w = kind < 1.5 ? 1.4 : kind < 2.5 ? 0.95 : kind < 3.5 ? 0.91 : kind < 4.5 ? 1.25 : kind < 5.5 ? 1.6 : kind < 6.5 ? 1.8 : 0.86;
    float h = kind < 1.5 ? 2.3 : kind < 2.5 ? 2.1 : kind < 5.5 ? 2.13 : kind < 6.5 ? 2.25 : 2.05;
    float fan = mod(flags, 4.0) > 1.5 ? 0.45 : 0.0;
    float d = max(abs(x) - 0.5 * w, max(-y, y - h - fan));
    win = 1.0 - smoothstep(-aa, aa, d);
    if (win <= 0.0) {
      // (the step's shadow and a lintel's line just outside it)
      alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.12, d)) * step(0.0, d) * (1.0 - lod);
      return;
    }
    vec4 dc = opTex(1);
    vec3 col = pow(dc.rgb / 255.0, vec3(2.2));
    float age = dc.w / 255.0;
    vec2 p = vec2(x + 0.5 * w, y);                          // from the bottom left of the opening
    float fw = 0.055;                                        // the frame
    float frame = 1.0 - smoothstep(fw - aa, fw + aa, min(min(p.x, w - p.x), h + fan - p.y));
    vec3 c = col;
    float r = 0.55, gl = 0.0, shade = 0.0;
    bool timber = kind < 2.5, steel = kind > 2.5 && kind < 5.5;
    // the leaves: where they split, and each leaf's panels
    float lx = p.x - fw, lw = w - 2.0 * fw;
    float leaf0 = 0.0, leafW = lw;
    if (kind < 1.5 || kind > 4.5 && kind < 6.5) { leafW = 0.5 * lw; leaf0 = step(leafW, lx) * leafW; }
    else if (kind > 3.5 && kind < 4.5) { float side = 0.34; leafW = lx < lw - side ? lw - side : side; leaf0 = lx < lw - side ? 0.0 : lw - side; }
    vec2 q = vec2(lx - leaf0, p.y);                         // in its leaf
    float split = opLine(min(abs(lx - leaf0), abs(lx - leaf0 - leafW)), 0.012, aa) * step(0.0, p.y) * step(p.y, h);
    if (kind > 5.5 && kind < 6.5) {
      // aluminium and glass: a stile and rails round each leaf's glass, a rail at lock height
      float st = 0.07;
      float g = step(st, q.x) * step(q.x, leafW - st) * step(0.12, q.y) * step(q.y, h - st) * (1.0 - opLine(abs(q.y - 1.0), 0.08, aa));
      gl = g * (1.0 - smoothstep(-aa, aa, -0.0));
      c = col;
      r = 0.38;
    } else if (timber) {
      // hardwood: the grain up the stiles, across the rails; three raised panels a leaf (two on a narrow one)
      float n = leafW > 0.6 ? 3.0 : 2.0;
      float ph = (h - 0.3) / n;
      float k = clamp(floor((q.y - 0.12) / ph), 0.0, n - 1.0);
      vec2 pc = vec2(0.5 * leafW, 0.12 + (k + 0.5) * ph);
      shade = opPanel(q, pc, vec2(0.5 * leafW - 0.11, 0.5 * ph - 0.07), 0.045, aa);
      float grain = vnoise(vec2(q.x * 3.0 + hs * 9.0, q.y * 60.0)) * 0.5 + vnoise(vec2(q.x * 90.0, q.y * 2.0 + hs * 5.0)) * 0.5;
      c *= (0.82 + 0.3 * grain) * (1.0 - lod * 0.5) + lod * 0.5;
      // (sun and rain: the varnish goes, the wood greys and splits at the foot)
      c = mix(c, vec3(lum(c)) * vec3(1.15, 1.05, 0.95) + 0.03, age * 0.45);
      r = mix(0.45, 0.8, age);
    } else if (steel) {
      // pressed steel: a printed grain or a powder coat; two moulded panels a leaf, a smaller one over the lock
      float ph1 = h * 0.52, ph0 = 0.14;
      float k = q.y < ph0 + ph1 ? 0.0 : 1.0;
      vec2 pc = k < 0.5 ? vec2(0.5 * leafW, ph0 + 0.5 * ph1) : vec2(0.5 * leafW, 0.5 * (ph0 + ph1 + h - 0.12) + 0.04);
      vec2 hh = k < 0.5 ? vec2(0.5 * leafW - 0.1, 0.5 * ph1 - 0.04) : vec2(0.5 * leafW - 0.1, 0.5 * (h - 0.16 - ph0 - ph1) - 0.06);
      shade = opPanel(q, pc, max(hh, vec2(0.02)), 0.03, aa) * 0.9;
      float filmed = step(lum(col), 0.12) * step(col.g, col.r);     // (a wood-grain film on the browns)
      float grain = vnoise(vec2(q.x * 5.0 + hs * 9.0, q.y * 45.0));
      c *= mix(1.0, 0.86 + 0.26 * grain, filmed * (1.0 - lod));
      c = mix(c, c * 1.25 + vec3(0.05, 0.04, 0.03), age * 0.4);      // (the sun fades the film, milky)
      r = mix(0.35, 0.62, age);
    } else {
      // a flush door, painted: plain, the paint chalking with age
      c = mix(col, col * 1.2 + 0.05, age * 0.5 * vnoise(q * 3.0 + hs * 7.0));
      r = mix(0.45, 0.75, age);
    }
    // handles: a lever at 1 m on the lock stile; brass or chrome
    float hx = kind < 6.5 && (kind < 0.5 || leafW == lw || leaf0 < 0.001) ? leafW - 0.09 : 0.09;
    float hnd = (1.0 - smoothstep(0.0, aa, max(abs(q.x - hx) - (hx > 0.2 ? 0.07 : 0.015), abs(q.y - 1.02) - 0.014))) * (1.0 - lod);
    vec3 hc = mod(flags, 8.0) > 3.5 ? vec3(0.72, 0.55, 0.25) : vec3(0.7);
    // the fanlight over a timber door: glass in a radial frame
    float fl = fan > 0.0 ? step(h, p.y) * step(p.y, h + fan - fw) * step(fw, p.x) * step(p.x, w - fw) : 0.0;
    float flBar = fl * opLine(abs(fract(p.x / 0.3) - 0.5) * 0.3, 0.025, aa);
    float transom = fan > 0.0 ? opLine(abs(p.y - h), 0.06, aa) : 0.0;
    gl = max(gl, fl * (1.0 - flBar));
    c = c * (1.0 + shade * (1.0 - lod));
    c = mix(c, col * 0.75, max(max(frame, split), transom));
    c = mix(c, hc, hnd);
    // dirt and splash at its foot
    c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.35, p.y)) * (0.3 + age);
    // the grille gate hung outside it (flat bar verticals and a scroll band), in the bars' colour
    float bars = 0.0;
    if (mod(flags, 2.0) > 0.5) {
      bars = opBars(p - vec2(0.02, 0.02), w - 0.04, h + fan - 0.04, 4.0, aa) * (1.0 - smoothstep(0.03, 0.08, lod * 0.1));
      c = mix(c, opBarCol(p, hs), bars);
    }
    alb = mix(alb, c, win);
    rough = mix(rough, mix(r, 0.12, gl), win);
    glassK = gl * win * (1.0 - bars) * (1.0 - max(frame, flBar));
  }

  /** a window of kind kind in its opening (p from its bottom left, w x h, m), in its frame's colour: albedo, roughness,
   *  the frame's coverage and the glass's (glassK); louvres say so (lv) */
  void opWindow(inout vec3 alb, inout float rough, inout float glassK, inout float frame, inout float lv, float kind, vec2 p, float w, float h,
    float aa, float lod, float hs, float bi) {
    vec3 fc = opCol(3);
    float age = opTex(3).w / 255.0;
    float fw = 0.05;
    float edge = min(min(p.x, w - p.x), min(p.y, h - p.y));
    float fr = 1.0 - smoothstep(fw - aa, fw + aa, edge);
    float g = 1.0 - fr;
    vec3 gc = alb;
    if (kind < 1.5) {
      // an aluminium slider: two sashes meeting at the middle (one in front: its stile wider), each with its rails;
      // the mosquito net's sash behind one of them, a grey veil
      float ms = opLine(abs(p.x - 0.5 * w), 0.075, aa);
      float rails = opLine(abs(p.y - fw - 0.02), 0.03, aa) + opLine(abs(p.y - h + fw + 0.02), 0.03, aa);
      fr = max(fr, max(ms, rails));
      float net = step(fract(hs * 7.0 + bi * 0.37), 0.5) == step(p.x, 0.5 * w) ? 0.35 : 0.0;
      gc = mix(gc, vec3(0.22), net * (1.0 - fr));
      g = (1.0 - fr) * (1.0 - net * 0.6);
    } else if (kind < 2.5) {
      // louvre ("naco") carriers 0.6 to 0.9 m wide with mullions between, the blades 152 mm at 135 mm pitch, tipped
      // open: each blade's lower edge a dark line, its clip at each end
      float nb = max(1.0, floor(w / 0.8 + 0.5)), cw = w / nb;
      float mull = opLine(abs(fract(p.x / cw + 0.5) - 0.5) * cw, 0.035, aa) * step(0.3, p.x) * step(p.x, w - 0.3);
      fr = max(fr, mull);
      lv = 1.0;
      float bl = fract((p.y - fw) / 0.135);
      float clip = opLine(min(fract(p.x / cw), 1.0 - fract(p.x / cw)) * cw, 0.05, aa) * step(bl, 0.25);
      fr = max(fr, clip * (1.0 - lod));
      g = 1.0 - fr;
    } else if (kind < 3.5) {
      // casements: two or three side-hung leaves, each its own frame, a top-hung light over them
      float n = w < 1.0 ? 1.0 : w > 1.7 ? 3.0 : 2.0, lw = w / n;
      float lx = fract(p.x / lw) * lw;
      float tr = h * 0.72;
      float leafF = opLine(min(lx, lw - lx), 0.09, aa) * step(p.y, tr);
      float tf = opLine(abs(p.y - tr), 0.07, aa);
      float topF = step(tr, p.y) * opLine(min(min(lx, lw - lx), h - p.y), 0.08, aa);
      fr = max(fr, max(max(leafF, tf), topF));
      g = 1.0 - fr;
    } else if (kind < 4.5) {
      // fixed picture glass: a slim frame, a transom on a tall one
      fr = 1.0 - smoothstep(0.035 - aa, 0.035 + aa, edge);
      if (h > 1.5) fr = max(fr, opLine(abs(p.y - h * 0.78), 0.04, aa));
      g = 1.0 - fr;
    } else {
      // timber shutters: louvred leaves, shut on most windows (the glass behind them), open on some
      bool shut = fract(hs * 13.0 + bi * 0.618) < 0.65;
      if (shut) {
        float n = w < 1.0 ? 1.0 : 2.0, lw = w / n, lx = fract(p.x / lw) * lw;
        float stile = opLine(min(lx, lw - lx), 0.12, aa);
        float rail = opLine(abs(fract(p.y / (h / 2.0) + 0.5) - 0.5) * h / 2.0, 0.07, aa);
        float slat = fract(p.y / 0.055);
        vec3 sc = fc * (0.75 + 0.5 * smoothstep(0.1, 0.8, slat) * (1.0 - lod)) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.15, slat)) * (1.0 - lod));
        sc = mix(sc, fc, max(stile, rail));
        sc = mix(sc, vec3(lum(sc)) * 1.1 + 0.03, age * 0.4);
        alb = sc;
        rough = 0.75;
        frame = 1.0;
        glassK = 0.0;
        return;
      }
      float lw = w * 0.5, lx = fract(p.x / lw) * lw;
      fr = max(fr, opLine(min(lx, lw - lx), 0.09, aa));
      g = 1.0 - fr;
    }
    // the frame: anodised or powder-coated aluminium (silver chalks grey with age), painted timber or steel
    vec3 fcol = mix(fc, vec3(lum(fc)) * 0.9 + 0.04, age * 0.35);
    alb = mix(gc, fcol, fr);
    rough = mix(rough, mix(0.4, 0.7, age), fr);
    frame = fr;
    glassK = g;
  }

  /** the glass's tint (TINT: clear, bronze, grey, blue reflective, green, silver reflective, obscure) as seen
   *  through it (c) and its reflectance at normal incidence (f0) */
  void opTint(float k, out vec3 c, out float f0) {
    c = k < 0.5 ? vec3(0.93, 0.97, 0.96) : k < 1.5 ? vec3(0.45, 0.36, 0.26) : k < 2.5 ? vec3(0.4, 0.42, 0.44)
      : k < 3.5 ? vec3(0.42, 0.58, 0.8) : k < 4.5 ? vec3(0.34, 0.48, 0.38) : k < 5.5 ? vec3(0.7, 0.72, 0.74) : vec3(0.86, 0.88, 0.87);
    f0 = k < 0.5 ? 0.045 : k < 2.5 ? 0.065 : k < 3.5 ? 0.24 : k < 4.5 ? 0.07 : k < 5.5 ? 0.3 : 0.05;
  }

  /** a sill (SILL: 1 rendered concrete, 2 tile or granite) under an opening w wide at x (from its centre), y from its
   *  sill line: its colour mixed in; and its shadow on the wall below */
  void opSill(inout vec3 alb, inout float rough, float kind, float x, float y, float w, float aa, float lod) {
    float ext = 0.06, hgt = kind < 1.5 ? 0.075 : 0.035;
    float on = (1.0 - smoothstep(-aa, aa, abs(x) - 0.5 * w - ext)) * step(-hgt, y) * step(y, 0.0);
    float under = (1.0 - smoothstep(-aa, aa, abs(x) - 0.5 * w - ext)) * step(y, -hgt) * (1.0 - smoothstep(0.0, 0.05, -hgt - y));
    vec3 c = kind < 1.5 ? alb * 1.12 + 0.03 : vec3(0.12, 0.11, 0.105);
    alb = mix(alb, c, on * (1.0 - lod * 0.5));
    rough = mix(rough, kind < 1.5 ? 0.85 : 0.3, on);
    alb *= 1.0 - 0.35 * under * (1.0 - lod);
  }

  /** over the window (HOOD: 1 a concrete sunshade, 2 a raised render surround, 3 a keystone arch head): x from its
   *  centre, y from its head, w and h its opening */
  void opHood(inout vec3 alb, float kind, float x, float y, float yb, float w, float aa, float lod) {
    vec3 trim = mix(alb, vec3(0.84, 0.81, 0.74), 0.75);
    if (kind < 1.5) {
      // the hood's face 0.12 m over the head, 0.15 m wider each side, and its shadow on the wall under it
      float ax = 1.0 - smoothstep(-aa, aa, abs(x) - 0.5 * w - 0.15);
      float face = ax * step(0.0, y) * step(y, 0.12);
      float sh = ax * step(y, 0.0) * (1.0 - smoothstep(0.0, 0.45, -y));
      alb = mix(alb * (1.0 - 0.45 * sh * (1.0 - lod)), trim * 0.92, face);
    } else if (kind < 2.5) {
      // a band 0.1 m wide round the opening, its outer edge a fine shadow
      float d = max(abs(x) - 0.5 * w, max(-yb, y));
      float band = step(0.0, d) * (1.0 - smoothstep(0.1 - aa, 0.1 + aa, d));
      float edge = step(0.1, d) * (1.0 - smoothstep(0.1, 0.13, d)) * (1.0 - lod);
      alb = mix(alb, trim, band);
      alb *= 1.0 - 0.25 * edge;
    } else {
      // a segmental arch in render over the head, a keystone at its crown
      float r = 0.5 * w + 0.12, cy = -r * 0.55;
      float dr = length(vec2(x, y - cy)) - r;
      float arch = step(0.0, y) * step(-0.14, dr) * step(dr, 0.0);
      float key = step(abs(x), 0.09 + 0.04 * (y - (cy + r - 0.14)) / 0.25) * step(cy + r - 0.16, y) * step(y, cy + r + 0.1);
      alb = mix(alb, trim, max(arch, key));
      alb *= 1.0 - 0.2 * step(0.0, y) * step(0.0, dr) * (1.0 - smoothstep(0.0, 0.03, dr)) * (1.0 - lod);
    }
  }
`;

/** The vertex shader's part (M5, OPENINGS > 0): the building's tag (aOpen: [outer edge, index low, index high | ci << 4,
 *  cj | 128]) to its record through the page table, and the record's door, windows, bars' floors and balconies' count
 *  passed on flat: a few fetches a vertex instead of five a wall pixel. uOpenOn 0 draws every building as without. */
export const OPENINGS_VERT_PARS = /* glsl */ `
  attribute vec4 aOpen;
  uniform sampler2D uOpenRec;
  uniform sampler2D uOpenPage;
  uniform float uOpenOn;
  #if CONC > 0
  uniform vec2 uConcO;
  #endif
  flat varying vec4 vOpD;
  flat varying vec4 vOpW;
  flat varying vec4 vOpX;
`;
export const OPENINGS_VERT = /* glsl */ `
  vOpD = vec4(0.0); vOpW = vec4(0.0); vOpX = vec4(255.0, 0.0, -1.0, -1.0);
  float oIdx = aOpen.y + mod(aOpen.z, 16.0) * 256.0;
  // (within OP_NEAR to OP_FAR metres, each building at its own distance between, so no ring shows where they stop:
  // beyond, a window is a few pixels and the facade's own painted ones stand in, for nothing)
  float oReach = ${OP_NEAR}.0 + ${OP_FAR - OP_NEAR}.0 * fract(oIdx * 0.6180339 + aOpen.w * 0.37);
  if (aOpen.w > 127.5 && uOpenOn > 0.5 && length(vHazeW - cameraPosition) < oReach) {
    vec4 oPg = floor(texelFetch(uOpenPage, ivec2(int(floor(aOpen.z / 16.0)), int(mod(aOpen.w, 16.0))), 0) * 255.0 + 0.5);
    if (oPg.w > 127.5 && oIdx < oPg.z + (oPg.w - 128.0) * 256.0) {
      ivec2 oAt = ivec2(int(mod(oIdx, ${OPEN_PER_ROW}.0)) * ${OPEN_W}, int(oPg.x + oPg.y * 256.0 + floor(oIdx / ${OPEN_PER_ROW}.0)));
      vOpD = floor(texelFetch(uOpenRec, oAt, 0) * 255.0 + 0.5);
      vOpW = floor(texelFetch(uOpenRec, oAt + ivec2(2, 0), 0) * 255.0 + 0.5);
      vec4 oT4 = floor(texelFetch(uOpenRec, oAt + ivec2(4, 0), 0) * 255.0 + 0.5);
      // (x 4096: what of it is concrete with a look of its own, src/gen/buildingConcrete.ts)
      vOpX = vec4(aOpen.x, oT4.y + 16.0 * oT4.x + 4096.0 * mod(oT4.z, 4.0), vec2(oAt));
      #if CONC > 0
      // (a concrete flat roof's metres from the floating origin: the scan needs finer steps than the city's)
      if (oT4.z > 0.5 && aStyle.x > 7.5 && aStyle.x < 8.5) vUv -= uConcO;
      #endif
    }
  }
`;
