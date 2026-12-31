// The beach bars' own materials (Kobina, 22 Dec 2026: "I don't like the quality of the beach bars ... they all look alike
// and lack character ... I'm not impressed with where they serve or the bar counters"): old boat boards, pallets,
// driftwood, teak, peeling and worn paint, bamboo, woven mats, cane weave, rope, net, rusted sheet, terrazzo and marble
// from scans, and painted pictures (menus, tin signs, posters, wax prints, cement tiles, canoe bands), on the hand-built
// models (src/gen/landmark.ts FIN boat ... art8 and mirror, drawn by src/render/heroMaterial.ts).
//
// One array of colours and one of slopes (pipeline/accra_pipeline/bartex.py), a layer a finish: BAR0 + the layer. The
// model cuts every board, cane and slab from its layer by itself (blender/lib/barkit.py): one plank's strip, at a place
// of its own along the grain, never longer than the scan. So the boards' own joints are the texture's seams and nothing
// in it stands beside itself again (CLAUDE.md "No texture is ever seen repeating"), as thatch does it with its bundles.
//
// A layer's alpha: how far the model's colour goes (stain, or the coat of paint alone over wood, primer and rust); on the
// weaves and pictures what is there, the rest cut out. The model's colour counts twice: #bcbcbc leaves the scan as it is.
// The wear byte is light given off (a back-lit sign, a lit shelf), a little by day and fully at night.
//
// Cost: one read of the colours where a face has one of these finishes, one of the slopes within FADE.bar on High and
// Ultra; nothing on any other finish but the test of its number. Landmarks only (BEACH_FIN: the double-sided program).

/** the finish of the arrays' first layer (thatch, 70, is the one before) */
export const BAR0 = 71;
/** the layers' names, in the arrays' order: the finishes' names in the models (blender/lib/barkit.py) */
export const BAR_LAYERS = ['boat', 'pale', 'grey', 'teak', 'peel', 'flake', 'bamb', 'mat', 'weave', 'odds', 'rust', 'slab', 'art0', 'art1', 'art2', 'art3', 'art4', 'art5', 'art6', 'art7', 'art8'] as const;
/** the layers with slopes (the scans); the painted pictures have none */
export const BAR_SCANS = 12;
/** a mirror behind the bottles, the finish after the arrays' layers. What it shows is worked out, not drawn a second time:
 *  the counter's back, the floor, the ceiling and its rafters, posts and lamps by rule, and the bright open front from the
 *  sky's or the probe's own reflection. Its texture coordinates are metres along the wall and over the floor */
export const BAR_MIRROR = BAR0 + BAR_LAYERS.length;
/** paving in the open: the slab layer with a joint drawn round each slab, which has a whole quarter of the layer (barkit.py
 *  Kit.paving). Its wear is its width in 2 m; with none it is the low model's, one face drawn as the tile finish, its uv
 *  in that finish's metres. At night it takes the city's painted light as the ground beside it does (heroMaterial.ts).
 *  (BAR_MIRROR + 1 is the pools' water, pool.ts) */
export const BAR_PAVER = BAR_MIRROR + 2;
/** stacked ledgestone (src/surface/ledge.ts): the last finish, and none of the bars' */
export const LEDGE = BAR_PAVER + 1;
/** a finish of the bars' scans (their arrays are wanted) */
export const isBar = (fin: number): boolean => fin >= BAR0 && fin !== LEDGE;
/** GLSL, first of all: a slab of paving is the slab layer from here on */
export const BAR_PAVE = /* glsl */ `bool hPave = hFin > ${BAR_PAVER - 0.5} && hFin < ${BAR_PAVER + 0.5};
        if (hPave) {
          hFin = vPbr.w > 0.002 ? ${BAR0 + BAR_LAYERS.indexOf('slab')}.0 : 4.0;
          if (vPbr.w <= 0.002) hWq = hFu;
        }`;
/** the files of the colours, each its layers in turn (bartex.py SPLIT) */
export const BAR_FILES = ['bar_a0', 'bar_a1', 'bar_a2'] as const;

/** GLSL, before main: the arrays. BAR_TEX is Quality.barTex: 1024 all of them, 768 the scans at half size and the pictures
 *  whole, in an array of their own, 512 all at half size, 0 none */
export const BAR_GLSL = /* glsl */ `
  #if BAR_TEX > 0
  uniform sampler2DArray uBarA;                 // colour; how far the model's colour goes, or what is there
  #endif
  #if BAR_TEX > 768
  uniform sampler2DArray uBarN;                 // slope across in r, up the grain in a
  #elif BAR_TEX > 512
  uniform sampler2DArray uBarP;                 // the pictures
  #endif
  uniform float uBarOn;                         // 1 once the scans are in
  float barLit, barDay;                         // light given off; how much of it by day too (0 to 1: a chiller's inside)
`;

/** GLSL for the colour step: `hBase` is the model's colour (linear), changed to the surface's; the holes cut out */
export const BAR_COLOUR = /* glsl */ `if (hFin > ${BAR_MIRROR - 0.5}) {
          vec3 mN = normalize(vWN), mR = reflect(normalize(vHazeW - cameraPosition), mN);
          vec2 mD = vec2(dot(mR, normalize(vec3(mN.z, 0.0, -mN.x))), mR.y) / max(dot(mR, mN), 0.06);   // along and up, for a metre out
          float mA = max(hPx * 8.0, 0.012);                              // (an edge's softness)
          vec2 mF = hFu + mD * 4.6;                                       // where it meets the open front
          float mOpen = (1.0 - smoothstep(2.3 - mA, 2.3 + mA, mF.y)) * smoothstep(-mA, mA, mF.y - 0.12);
          mOpen *= smoothstep(0.07 - mA, 0.07 + mA, abs(fract(mF.x / 2.9) - 0.5) * 2.9);                    // (its posts)
          // people and chairs against the light, no two alike
          mOpen *= smoothstep(-0.06, 0.06, mF.y - 0.55 - 1.05 * smoothstep(0.42, 0.62, vn(vec2(mF.x * 1.7, 7.0))));
          float mUp = (2.75 - hFu.y) / max(mD.y, 1e-3), mDn = hFu.y / max(-mD.y, 1e-3);   // metres out to the ceiling, to the floor
          vec3 mC = vec3(0.10, 0.075, 0.055);
          if (mD.y > 0.0 && mUp < 4.6) { mOpen = 0.0; mC = mix(vec3(0.13, 0.095, 0.065), vec3(0.30, 0.25, 0.19), mUp / 4.6) * mix(0.45, 1.0, smoothstep(0.1, 0.1 + mA, abs(fract(mUp / 0.9) - 0.5))); }
          else if (mD.y < 0.0 && mDn < 4.6) { mOpen = 0.0; mC = mix(vec3(0.12, 0.09, 0.07), vec3(0.38, 0.31, 0.25), mDn / 4.6); }
          float mCt = hFu.y + mD.y * 1.3;                                 // the counter's own back, and its top's edge
          if (mCt < 1.08) { mOpen = 0.0; mC = mix(vec3(0.085, 0.055, 0.036), vec3(0.30, 0.21, 0.14), smoothstep(1.03 - mA, 1.03 + mA, mCt)); }
          vec2 mL = hFu + mD * 1.7;                                       // the lamps over it
          mL = vec2((fract(mL.x / 1.35) - 0.5) * 1.35, mL.y - 2.1);
          float mB = 1.0 - smoothstep(0.075 - mA, 0.075 + mA, length(mL));
          hBase = mix(mix(mC, vec3(0.82, 0.83, 0.80), mOpen), vec3(1.0, 0.72, 0.4), mB) * (0.9 + 0.1 * vn(hFu * 7.0));
          barLit = 0.6 * mB;
          hMetK = mOpen * (1.0 - mB);
          hRufA = 0.85 * (1.0 - hMetK);
        } else {
          float bL = hFin - ${BAR0}.0;
          vec4 bA = vec4(0.22, 0.21, 0.19, 1.0);
          #if BAR_TEX == 768
          if (uBarOn > 0.5) bA = bL > ${BAR_SCANS - 0.5} ? textureGrad(uBarP, vec3(hFu.x, 1.0 - hFu.y, bL - ${BAR_SCANS}.0), vec2(hFuX.x, -hFuX.y), vec2(hFuY.x, -hFuY.y))
            : textureGrad(uBarA, vec3(hFu.x, 1.0 - hFu.y, bL), vec2(hFuX.x, -hFuX.y), vec2(hFuY.x, -hFuY.y));
          #elif BAR_TEX > 0
          if (uBarOn > 0.5) bA = textureGrad(uBarA, vec3(hFu.x, 1.0 - hFu.y, bL), vec2(hFuX.x, -hFuX.y), vec2(hFuY.x, -hFuY.y));
          #endif
          if (bL > ${BAR_SCANS - 0.5} || abs(bL - 9.0) < 0.5) {
            // (a net or a weave farther off than its holes: as many pixels of it as it has threads)
            float bFar = smoothstep(2.0, 8.0, hPx * float(BAR_TEX));
            float bIgn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 5.0, vec2(0.06711056, 0.00583715))));
            if (bA.a < mix(0.5, bIgn, bFar)) discard;
            hBase *= 2.0 * bA.rgb;
          } else {
            if (hPave) bA.rgb = mix(vec3(0.24), bA.rgb, 0.55);               // (cast slabs: evener than a scanned floor)
            // (the weathered wood keeps its light and dark and half its own colours: the texture's coarse colour steps came out
            // as green and pink blocks on a post an arm's length away)
            if (abs(bL - 2.0) < 0.5) bA.rgb = mix(vec3(1.2821, 0.9502, 0.6623) * dot(bA.rgb, vec3(0.2126, 0.7152, 0.0722)), bA.rgb, 0.4);
            hBase = bA.rgb * mix(vec3(1.0), 2.0 * hBase, bA.a);
          }
          barLit = hPave ? 0.0 : vPbr.w;
          if (barLit > 0.0) { barDay = vPbr.y; hMetK = 0.0; }              // (a lamp is no metal: that number is its day's share)
          if (hPave) {
            // metres in from the slab's edges, and a pixel's width; the joint's half is a few millimetres, uneven, and spread
            // over the pixel where it is narrower than one
            float bWd = 2.0 * vPbr.w, bPx = max(2.0 * hPx * bWd, 0.003);
            vec2 bIn = (0.5 - abs(fract(hFu * 2.0) - 0.5)) * bWd;
            float bEg = min(bIn.x, bIn.y), bHf = 0.0035 + 0.004 * vn(vHazeW.xz * 5.3);
            float bJt = (1.0 - smoothstep(bHf - 0.5 * bPx, bHf + 0.5 * bPx, bEg)) * min(1.0, 3.0 * bHf / bPx);
            hBase *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.022, bEg)) * hNear;   // (its worn arris)
            // sand blown over it, lying in the joints first
            float bSd = smoothstep(0.42, 0.74, vn(vHazeW.xz * 0.31 + 3.1) * 0.4 + vn(mat2(0.8, -0.6, 0.6, 0.8) * vHazeW.xz * 0.47) * 0.35 + vn(vHazeW.zx * 1.7) * 0.25);
            hBase = mix(hBase, mix(vec3(0.075, 0.062, 0.048), vec3(0.36, 0.285, 0.2), 0.25 + 0.55 * bSd), bJt * 0.9);
            hBase = mix(hBase, vec3(0.4, 0.32, 0.23), 0.24 * bSd * (1.0 - bJt));
          }
          hRufA = 0.35 * (0.2 - dot(bA.rgb, vec3(0.2126, 0.7152, 0.0722))) * step(bL, ${BAR_SCANS - 0.5});   // (grooves and dirt are duller)
        }`;

/** GLSL for the normal step: the scans' slopes, in the face's own frame */
export const BAR_BODY = /* glsl */ `
  #if BAR_TEX > 768
  {
    vec3 bP0 = dFdx(-vViewPosition), bP1 = dFdy(-vViewPosition);
    if (hFin > ${BAR0 - 0.5} && hFin < ${BAR0 + BAR_SCANS - 0.5} && uBarOn > 0.5) {
      float bK = fadeK(uFade[FADE_BAR], length(vViewPosition), 0.5);
      if (bK > 0.0) {
        vec4 bN = textureGrad(uBarN, vec3(hFu.x, 1.0 - hFu.y, hFin - ${BAR0}.0), vec2(hFuX.x, -hFuX.y), vec2(hFuY.x, -hFuY.y));
        vec2 bS = (bN.ra * 2.0 - 1.0) * bK * 1.15;
        vec3 c1 = cross(bP1, normal), c0 = cross(normal, bP0);
        vec3 bT = c1 * hFuX.x + c0 * hFuY.x, bB = c1 * hFuX.y + c0 * hFuY.y;
        bT *= inversesqrt(max(dot(bT, bT), 1e-24));
        bB *= inversesqrt(max(dot(bB, bB), 1e-24));
        normal = normalize(bT * bS.x + bB * bS.y + normal * sqrt(max(1.0 - dot(bS, bS), 0.06)));
      }
    }
  }
  #endif`;
