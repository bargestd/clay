// The local lights in every lit material (the light system, 9-10 Dec 2026). Two pieces of GLSL laid into three's own
// light chunks for the main renderer only (src/render/lights/index.ts swaps them in around its calls), so every
// MeshStandard, Physical, Lambert, Toon and hair material lights itself by the lamps near the camera with its own colour,
// normal, roughness, clearcoat and sheen: a lamp's pool on the road, its highlight on a car's paint, its light on a
// person's face, each through the material's own BRDF (RE_Direct), as three's own point and spot lights would.
//
// The block (std140, binding 0) is written once a frame by wasm/accra-lights: a head (tile and depth-bin scales, world
// up in view space, how many lights), 64 depth bins (the first and last light whose depth range reaches each), 16 x 9
// screen tiles (a bit a light), and up to 128 lights in view space. A pixel finds its tile and bin, ANDs the two and
// walks the set bits: the lights that can reach it and no others, nearest first (the lights are sorted by depth). Each gives
// its plain light; the material's whole sums, the dear part, are run for about llHead[2].x of them, those that count there
// (Quality.lightsPerPixel, sent each frame; LL_SPLIT below).
// With none (by day, or the system off) the loop is a uniform branch and nothing else.
//
// Per light (4 vec4): position, range; the way it shines, its cone's scale; colour times intensity, its cone's offset;
// the source's radius squared, a head lamp's 1 / tan(vertical spread) (0: a plain point or spot light), its flags, and under
// nought how far above it a floor stops its light (a car's lamps: their half spacing).
// A head lamp is shaped as a low beam (src/npc/headlights.ts had the same profile in its screen-space pass): across, a
// hot middle inside a soft edge; up and down, brightest along the aim, cut off sharply above it, a dim floor below.

/** the block's declaration (after three's lights_pars_begin) */
export const LL_PARS = /* glsl */ `
#define ACCRA_LL 1
layout(std140) uniform AccraLights {
  vec4 llHead[4];
  uvec4 llZ[16];
  uvec4 llTile[144];
  vec4 llL[512];
  vec4 llR[12];          // the head lamps nearest the eye (llHead[2].z of them; src/render/retro.ts)
};`;

/** the block with the placed lights' shapes (LocalLights.install `shapes`: Rust's O_EXT), two vec4 a light: its long axis and
 *  half its length; the plane its light stops at */
export const LL_PARS_SHAPES = LL_PARS.replace('#define ACCRA_LL 1', '#define ACCRA_LL 1\n#define LL_SHAPES 1').replace(/\n};$/, '\n  vec4 llE[256];\n  vec4 llRooms;\n  vec4 llRoom[40];\n};');

/** the block alone, for a program of the system's own (the coronas: src/render/lights/coronas.ts) */
export const LL_BLOCK = LL_PARS;

/** the loop (before three's lights_fragment_end: after the material's own lights, before its ambient and environment) */
export const LL_LOOP = /* glsl */ `
#if defined( RE_Direct )
#ifdef LL_SHAPES
float lllux = 0.0;
#endif
// (once, or more to measure the loop's cost above the frame's noise: ?llrep=N, src/render/lights/index.ts)
#ifndef LL_ASK
#define LL_ASK
#endif
// (LL_ASK: a surface with its own baked light may say when it has nothing to ask the lights for)
for ( int llrp = 0; llrp < LL_REP; llrp ++ )
if ( llHead[1].w > 0.5 LL_ASK ) {
  float llz = -geometryPosition.z;
  int llb = int( clamp( floor( log2( max( llz, 1e-3 ) ) * llHead[0].z + llHead[0].w ), 0.0, 63.0 ) );
  uvec4 llzq = llZ[llb >> 2];
  int llbk = llb & 3;
  uint llzr = llbk == 0 ? llzq.x : llbk == 1 ? llzq.y : llbk == 2 ? llzq.z : llzq.w;
  uint lllo = llzr & 0xFFFFu, llhi = llzr >> 16u;
  if ( lllo <= llhi ) {
    ivec2 llt = min( ivec2( gl_FragCoord.xy * llHead[0].xy ), ivec2( 15, 8 ) );
    uvec4 llm4 = llTile[llt.y * 16 + llt.x];
    vec3 llUp = llHead[1].xyz;
    uint llw0 = lllo >> 5u, llw1 = llhi >> 5u;
    // (a material whose light comes through it, or that gathers more than three's sums do, says LL_WHOLE and gets every light whole: hair,
    // bottles, ice)
    #if defined( STANDARD ) && ! defined( LL_WHOLE ) && ! defined( LL_HAIR )
    #define LL_SPLIT 1
    // (what is gathered so far, from a little over nought: a light too weak to see is not run whole for being the first; and the share from
    // which one is. A glossy surface shows a lamp that gives it little: from half that share)
    float lltot = 0.03;
    #ifdef USE_CLEARCOAT
    float llthr = 0.5 / llHead[2].x;
    #else
    float llthr = mix( 0.5, 1.0, smoothstep( 0.2, 0.6, material.roughness ) ) / llHead[2].x;
    #endif
    #endif
    #ifdef LL_FRONT
    float llRough = saturate( material.roughness * 4.0 - 1.8 );
    #endif
    // (both loops with a fixed last step: one without, or a while, made every shader with it slower whether or not a lamp was lit, 2.75 of
    // Medium's 5.6 ms a picture by day: tools/core/loops.mjs, 30 Dec 2026)
    for ( int llwi = 0; llwi < 4; llwi ++ ) {
      uint llw = uint( llwi );
      if ( llw < llw0 ) continue;
      if ( llw > llw1 ) break;
      uint llm = llw == 0u ? llm4.x : llw == 1u ? llm4.y : llw == 2u ? llm4.z : llm4.w;
      uint lla = llw == llw0 ? ( lllo & 31u ) : 0u;
      uint lle1 = llw == llw1 ? ( llhi & 31u ) : 31u;
      llm &= ( 0xFFFFFFFFu << lla ) & ( 0xFFFFFFFFu >> ( 31u - lle1 ) );
      for ( int llbi = 0; llbi < 32; llbi ++ ) {
        if ( llm == 0u ) break;
        // (the lowest set bit: GLSL ES 3.00 has no findLSB; a power of two's log2 is exact, rounded for safety)
        uint llone = llm & ( ~llm + 1u );
        int llbit = int( log2( float( llone ) ) + 0.5 );
        llm ^= llone;
        int lli = ( int( llw ) << 5 ) + llbit;
        vec4 llA = llL[lli * 4];
        vec3 llv = llA.xyz - geometryPosition;
        float lld2 = dot( llv, llv );
        if ( lld2 >= llA.w * llA.w ) continue;
        #ifdef LL_FRONT
        // (a surface no light comes through says so: a lamp behind it is no lamp of its own, and takes none of the few a
        // pixel may have. A bar's bulbs had pushed the lamp over its name board out of it on Medium: a hard line down it)
        if ( dot( llv, geometryNormal ) <= 0.0 ) continue;
        #endif
        vec4 llD = llL[lli * 4 + 3];
        #ifdef LL_BAKED
        // (F_BAKED: this surface has that lamp in its own baked light)
        if ( ( int( llD.z ) & 131072 ) != 0 ) continue;
        #endif
        #ifdef LL_SPLIT
        // (a surface turned away from it, before the rest of it is read; a tube or panel may still show an end: its own sums say)
        #ifdef LL_SHAPES
        if ( ( int( llD.z ) & 384 ) == 0 )
        #endif
        if ( dot( llv, geometryNormal ) <= 0.0 ) continue;
        #endif
        vec4 llB = llL[lli * 4 + 1], llC = llL[lli * 4 + 2];
        float llc = 0.0;
        #ifdef LL_SHAPES
        // (a placed light: nothing past its stop plane, and its shape: 1 a tube, 2 a panel, 3 a disc)
        int llx = int( llD.z ), llsh = 0;
        if ( ( llx & 64 ) != 0 ) {
          if ( ( llx & 65536 ) != 0 ) {
            vec4 llpl = llE[lli * 2 + 1];
            if ( dot( geometryPosition, llpl.xyz ) < llpl.w ) continue;
          }
          llsh = ( llx >> 7 ) & 3;
        }
        if ( llsh > 0 ) llc = 1.0; else
        #endif
        if ( llD.y > 0.0 ) {
          // a head lamp: the beam's shape round the way it points (B), aim below level (C.w). Most of the pixels in its
          // reach are outside the beam (beside it, behind the lamp, or above its sharp top): each of those leaves as soon
          // as that is known, before the rest of the shape and the material's light (10 Dec 2026: above the top the
          // shape is exp(-40 e^2), under 5e-5 of the peak past e = 0.5, and every such pixel ran the whole BRDF)
          float llal = -dot( llv, llB.xyz );
          if ( llal <= 0.02 ) continue;
          float llia = 1.0 / llal;
          float llu = -dot( llv, llUp ) * llia;
          float lle = ( llu + llC.w ) * llD.y;
          if ( lle > 0.5 ) continue;
          // (across, the beam widens as it goes steeply down: the foreground a lamp lights spreads to about 50 degrees
          // either side; with the beam's own width there a dark wedge lay between a car's two lamps by its bumper)
          float lls = sqrt( max( lld2 * llia * llia - 1.0 - llu * llu, 0.0 ) ) * llB.w / ( 1.0 + 2.0 * smoothstep( 0.15, 0.7, -llu ) );
          if ( lls >= 1.0 ) continue;
          float llwh = ( 1.0 - smoothstep( 0.55, 1.0, lls ) ) * ( 0.45 + 0.55 * exp( -4.0 * lls * lls ) );
          // (below the aim the foreground a low beam lights, as a halogen low beam's table has it: about a third of its
          // peak 6 degrees down, a twelfth from 10 down; then a spill of about 500 cd at 20 degrees down falling as the
          // cube of the angle's tangent, so the road under it stays about as bright as a street lamp's pool all the
          // way in, to where the housing and the bumper cut it, faded from 30 to 55 degrees below level: the half
          // metre in front of the bumper. A quarter there with the fade over 12 to 17 degrees lit the road 2 to 5 m
          // ahead of a car white with a hard edge, 237 of 255 on screen; nothing past 20 degrees down left the road
          // between a van's bumper and someone 4 m in front of it dark where the beams in the air do not show
          // (Medium); a flat 3 % there made two white cones by the bumper, 10 Dec 2026)
          float lldn = max( -llu, 1e-3 ), llq = min( 1.0, 0.36 / lldn );
          float llwv = lle > 0.0 ? exp( -40.0 * lle * lle )
            : ( mix( 0.08, 0.025 * llq * llq * llq, smoothstep( 0.8, 1.7, -lle ) ) + 0.92 * exp( -10.0 * lle * lle ) ) * ( 1.0 - smoothstep( 0.55, 1.5, lldn ) );
          llc = llwh * llwv;
        } else {
          // (a lamp under a floor lights nothing over it: it throws no shadow)
          if ( llD.w < 0.0 && dot( llv, llUp ) < llD.w ) continue;
          llc = saturate( dot( -llv, llB.xyz ) * inversesqrt( max( lld2, 1e-8 ) ) * llB.w + llC.w );
          llc *= llc;
          #ifdef LL_SHAPES
          if ( ( llx & 32768 ) != 0 && llc > 0.0 ) {
            // a road lamp: the same light all over its patch of road (placed.rs road)
            vec3 llra = llE[lli * 2].xyz;
            float llrz = - dot( llv, llB.xyz );
            vec2 llrs = vec2( dot( llv, llra ), dot( llv, cross( llra, llB.xyz ) ) ) / max( llrz, 1e-3 );
            float llrl = 1.0 + dot( llrs, llrs );
            llc = llrl * sqrt( llrl ) * ( 1.0 - smoothstep( 1.6, 2.4, abs( llrs.x ) ) ) * ( 1.0 - smoothstep( 0.7, 1.4, abs( llrs.y ) ) );
          }
          #endif
        }
        if ( llc <= 0.0 ) continue;
        vec3 lll = llv * inversesqrt( max( lld2, 1e-8 ) );
        float llf = lld2 / ( llA.w * llA.w );
        llf = saturate( 1.0 - llf * llf );
        IncidentLight llI;
        llI.direction = lll;
        float llk = llf * llf * llc / ( lld2 + llD.x );
        #ifdef LL_SHAPES
        vec3 llrep = lll;
        float llnorm = 1.0;
        #if ! defined( LL_SHINE ) || defined( LL_SPLIT ) || ! defined( STANDARD )
        // (from eight times its size a tube or a panel lights a place as a point does, within 2 hundredths: no sums over its form)
        if ( llsh > 0 && lld2 > llC.w ) {
          if ( llsh > 1 ) {
            float llcs = - dot( lll, llB.xyz );
            if ( llcs <= 0.0 ) continue;
            llk *= llcs;
          }
          llk *= 1.0 + llD.x / lld2;
        } else
        #endif
        if ( llsh > 0 ) {
          vec4 llax = llE[lli * 2];
          if ( llsh > 1 && dot( llv, llB.xyz ) >= 0.0 ) continue;
          vec3 llb2 = cross( llax.xyz, llB.xyz );
          vec3 llsum = llsh == 1 ? llTube( llv, llax.xyz, llax.w, llD.x ) : llPanel( llv, llax.xyz, llb2, llax.w, llD.x, llsh == 3 );
          float llm1 = length( llsum );
          if ( llm1 <= 0.0 ) continue;
          lll = llsum / llm1;
          llI.direction = lll;
          llk = llf * llf * llm1;
          #if defined( LL_SHINE ) && defined( STANDARD ) && ! defined( LL_SPLIT )
          llnorm = llShine( llv, llax, llb2, llB.xyz, llD.x, llsh, reflect( - geometryViewDir, geometryNormal ), pow2( material.roughness ), llrep );
          #endif
        }
        #endif
        #ifdef LL_SPLIT
        // (nothing for a surface turned away)
        float llnl = saturate( dot( lll, geometryNormal ) );
        if ( llnl <= 0.0 ) continue;
        #endif
        // (what faces a head lamp a few metres off is held near the most it may get (llHead[2].y: 1 over that), not blown out
        // to white; the road, which the beam only grazes, stays under that and as it was)
        if ( llD.y > 0.0 ) {
          float llg = llk * llC.g * dot( lll, geometryNormal ) * llHead[2].y;
          llg *= llg;
          llk *= inversesqrt( sqrt( 1.0 + llg * llg ) );
        }
        #ifdef LL_SPLIT
        // (its share of what the pixel has so far)
        float llgot = llnl * llk * dot( llC.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        lltot += llgot;
        float llpart = llgot / lltot;
        #endif
        #if defined( LL_SHAPES ) && defined( LL_SHADOWS )
        int lltl = ( llx >> 9 ) & 31;
        if ( lltl > 0 && ( llx & 64 ) != 0 ) {
          // (no look for the shadow of a light that gives under a fiftieth of it, faded in to a twelfth: a look is a third of what a light costs)
          #ifdef LL_SPLIT
          float llsw = smoothstep( 0.02, 0.08, llpart );
          if ( llsw > 0.0 ) {
            float llsa = mix( 1.0, llShadowAt( lltl - 1, - llv, geometryNormal, llA.w, llB, llC.w, llE[lli * 2].xyz, llsh, llz ), llsw );
            llk *= llsa;
            lltot -= llgot * ( 1.0 - llsa );
          }
          #else
          llk *= llShadowAt( lltl - 1, - llv, geometryNormal, llA.w, llB, llC.w, llE[lli * 2].xyz, llsh, llz );
          #endif
          if ( llk <= 0.0 ) continue;
        }
        #endif
        llI.color = llC.rgb * llk;
        llI.visible = true;
        #ifdef LL_SHAPES
        if ( llHead[3].w > 0.5 ) { lllux += dot( llI.color, vec3( 0.2126, 0.7152, 0.0722 ) ) * saturate( dot( lll, geometryNormal ) ); continue; }
        #endif
        #ifdef LL_HAIR
        LL_HAIR = 0.5;        // (hair: its strands shade one another, and a lamp has no shadow of its own to show it)
        #endif
        #ifdef LL_FRONT
        vec3 llsp = reflectedLight.directSpecular;
        #endif
        #ifdef LL_SPLIT
        // Every light that reaches the pixel gives it its plain light (one product); the material's whole sums, its shine with them, are run for
        // those that count there: a light's share of what has been gathered so far, faded in from 1 / lightsPerPixel to twice that. Every part of
        // it changes smoothly over a surface, so no line shows where one more light begins (27 Dec 2026: the lights past a fixed count were left
        // out whole, a hard edge wherever more than that overlapped, and each of the count paid for the whole sums, about 0.5 ms a light on High)
        float llw1st = smoothstep( llthr, 2.0 * llthr, llpart );
        #ifdef LL_SHINE
        float llplain = llsh > 0 ? 1.0 : 1.0 - llw1st;     // (a shape's plain light comes from the whole of it, its shine from one place on it)
        #else
        float llplain = 1.0 - llw1st;
        #endif
        reflectedLight.directDiffuse += ( llnl * llplain ) * llI.color * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - material.specularColor );
        if ( llw1st <= 0.0 ) continue;
        llI.color *= llw1st;
        #ifdef LL_SHINE
        if ( llsh > 0 ) {
          vec3 lldf0 = reflectedLight.directDiffuse;
          vec4 llax = llE[lli * 2];
          llnorm = llShine( llv, llax, cross( llax.xyz, llB.xyz ), llB.xyz, llD.x, llsh, reflect( - geometryViewDir, geometryNormal ), pow2( material.roughness ), llrep );
          llI.direction = llrep;
          llI.color *= llnorm;
          RE_Direct( llI, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          reflectedLight.directDiffuse = lldf0;
        } else
        #endif
        #elif defined( LL_SHINE ) && defined( STANDARD )
        if ( llsh > 0 ) {
          // (a shape: its light for what is matt comes from the whole of it, its shine from its place nearest the mirrored
          // line of sight: the material's sums twice, each half kept once)
          vec3 llsp0 = reflectedLight.directSpecular;
          #ifdef USE_CLEARCOAT
          vec3 llcc0 = clearcoatSpecularDirect;
          #endif
          RE_Direct( llI, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          reflectedLight.directSpecular = llsp0;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect = llcc0;
          #endif
          #ifdef USE_SHEEN
          vec3 llsn0 = sheenSpecularDirect;
          #endif
          vec3 lldf0 = reflectedLight.directDiffuse;
          llI.direction = llrep;
          llI.color *= llnorm;
          RE_Direct( llI, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          reflectedLight.directDiffuse = lldf0;
          #ifdef USE_SHEEN
          sheenSpecularDirect = llsn0;
          #endif
        } else
        #endif
        RE_Direct( llI, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        #ifdef LL_FRONT
        // (a lamp behind a rough round thing: its shine runs along the edge, a line thinner than a pixel that broke into
        // bright dashes on the laths under a thatch at night. The rougher and the more from behind, the less of it)
        reflectedLight.directSpecular = mix( llsp, reflectedLight.directSpecular, 1.0 - llRough * saturate( - 1.667 * dot( lll, geometryViewDir ) - 0.5 ) );
        #endif
      }
    }
  }
}
#endif
`;

/** a placed light's shape (the sums are placed.rs `tube` and `panel`, tested there against plain sums over their points): the
 *  light of the whole of it gathered at the pixel as one vector, and where its shine comes from */
export const LL_SHAPE_GLSL = /* glsl */ `
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
vec3 llTube( vec3 c, vec3 a, float h, float r2 ) {
  float s = dot( c, a );
  vec3 nr = c - a * s;
  float h2 = dot( nr, nr ) + r2, u0 = s - h, u1 = s + h;
  float i0 = inversesqrt( h2 + u0 * u0 ), i1 = inversesqrt( h2 + u1 * u1 );
  return ( nr * ( ( u1 * i1 - u0 * i0 ) / h2 ) + a * ( i0 - i1 ) ) / ( 2.0 * h );
}
// (an edge's angle over its sine, over 2 pi: the fit of Heitz and Hill's linearly transformed cosines)
vec3 llEdge( vec3 p, vec3 q ) {
  float x = dot( p, q ), y = abs( x );
  float v = ( 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y ) / ( 3.4175940 + ( 4.1616724 + y ) * y );
  return cross( p, q ) * ( x > 0.0 ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v );
}
vec3 llPanel( vec3 c, vec3 a, vec3 b, float hw, float hh, bool disc ) {
  if ( disc ) { hw *= 0.886227; hh *= 0.886227; }
  vec3 x = a * hw, y = b * hh;
  vec3 p0 = normalize( c - x - y ), p1 = normalize( c + x - y ), p2 = normalize( c + x + y ), p3 = normalize( c - x + y );
  vec3 s = ( llEdge( p0, p1 ) + llEdge( p1, p2 ) + llEdge( p2, p3 ) + llEdge( p3, p0 ) ) * ( 3.14159265 / ( 4.0 * hw * hh ) );
  return dot( s, c ) < 0.0 ? - s : s;
}
// the place on it the shine comes from (rep), and how much weaker for its size (alpha: the surface's; a mirror shows it as
// bright as the lamp's own face, a matt one as a small light's shine)
float llShine( vec3 c, vec4 ax, vec3 b, vec3 f, float h2, int sh, vec3 r, float alpha, out vec3 rep ) {
  float d = length( c );
  if ( sh == 1 ) {
    vec3 l0 = c - ax.xyz * ax.w, ld = ax.xyz * ( 2.0 * ax.w );
    float rd = dot( r, ld );
    float t = saturate( ( dot( r, l0 ) * rd - dot( l0, ld ) ) / max( dot( ld, ld ) - rd * rd, 1e-6 ) );
    vec3 p = l0 + ld * t;
    float q = length( p );
    rep = p / q;
    return alpha * alpha / ( ( alpha + 0.5642 * ax.w / d ) * ( alpha + 0.5642 * sqrt( h2 ) / q ) );
  }
  float rf = dot( r, f );
  vec3 at = ( rf < -1e-3 ? r * min( dot( c, f ) / rf, 50.0 ) : r * d ) - c;
  vec2 u = vec2( dot( at, ax.xyz ), dot( at, b ) );
  if ( sh == 3 ) u *= min( 1.0, ax.w * inversesqrt( max( dot( u, u ), 1e-8 ) ) );
  else u = clamp( u, vec2( - ax.w, - h2 ), vec2( ax.w, h2 ) );
  rep = normalize( c + ax.xyz * u.x + b * u.y );
  float k = sh == 3 ? 0.5 : 0.5642;
  return alpha * alpha / ( ( alpha + k * ax.w / d ) * ( alpha + k * h2 / d ) );
}
`;

/** a placed light's shadow from the few kept in the atlas (src/render/lights/shadowPool.ts; the views as shadows.rs lays them) */
export const LL_SHADOW_GLSL = /* glsl */ `
// (a program with no texture unit to spare says LL_NO_SHADOW, the terrain: the stop planes still hold there)
#ifndef LL_NO_SHADOW
#define LL_SHADOWS 1
uniform highp sampler2DShadow llShadow;
float llShadowAt( int t, vec3 p, vec3 n, float range, vec4 B, float cw, vec3 ax, int sh, float away ) {
  float tn = 1.0;
  bool six = sh == 1 || ( sh == 0 && B.w == 0.0 );
  if ( ! six ) tn = sh > 0 ? 2.75 : 0.0;
  if ( tn == 0.0 ) { float co = max( - cw / B.w, 0.17 ); tn = sqrt( 1.0 - co * co ) / co * 1.05; }
  // (off the surface by its texel there: no light's own surface shades itself)
  p += n * ( length( p ) * tn * 5.0 / LL_TILE + 0.004 );
  vec3 q;
  if ( six ) {
    vec3 e = llHead[3].xyz, u = llHead[1].xyz;
    vec3 w = vec3( dot( p, e ), dot( p, u ), dot( p, cross( e, u ) ) ), m = abs( w );
    if ( m.x >= m.y && m.x >= m.z ) { q = vec3( sign( w.x ) * w.z, w.y, m.x ); t += w.x > 0.0 ? 0 : 1; }
    else if ( m.y >= m.z ) { q = vec3( sign( w.y ) * w.x, w.z, m.y ); t += w.y > 0.0 ? 2 : 3; }
    else { q = vec3( - sign( w.z ) * w.x, w.y, m.z ); t += w.z > 0.0 ? 4 : 5; }
  } else {
    q = vec3( dot( p, ax ), dot( p, cross( ax, B.xyz ) ), dot( p, B.xyz ) );
    if ( q.z <= LL_NEAR ) return 1.0;
  }
  vec2 s = vec2( - q.x, q.y ) / ( q.z * tn );         // (mirrored: shadowPool.ts updateMatrices)
  if ( ! six && max( abs( s.x ), abs( s.y ) ) > 0.995 ) return 1.0;
  s = clamp( s * 0.5 + 0.5, 1.6 / LL_TILE, 1.0 - 1.6 / LL_TILE );
  s = ( s + vec2( float( t % LL_COLS ), float( t / LL_COLS ) ) ) / vec2( float( LL_COLS ), float( LL_ROWS ) );
  float z = LL_DEPTH( max( q.z, LL_NEAR * 1.001 ), range );
  // (far from the eye the four are under a pixel apart)
  if ( away > 14.0 ) return texture( llShadow, vec3( s, z ) );
  vec2 o = vec2( 0.75 / LL_TILE ) / vec2( float( LL_COLS ), float( LL_ROWS ) );
  return 0.25 * ( texture( llShadow, vec3( s + o * vec2( -1.0, -0.4 ), z ) ) + texture( llShadow, vec3( s + o * vec2( 0.4, -1.0 ), z ) )
    + texture( llShadow, vec3( s + o * vec2( 1.0, 0.4 ), z ) ) + texture( llShadow, vec3( s + o * vec2( -0.4, 1.0 ), z ) ) );
}
#endif
`;

/** after the ambient light: the light on the surface as colours (LocalLights.lux: what is measured, no material) */
export const LL_LUX_TAIL = /* glsl */ `
#if defined( RE_Direct ) && defined( LL_SHAPES )
if ( llHead[3].w > 0.5 ) {
  reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
  // (0.1 to 1,000 lux, a colour each ten times: violet, blue, green, yellow, red, white)
  float llq = log2( max( lllux * llHead[3].w, 1e-4 ) ) * 0.30103 + 1.0;
  vec3 llfc = mix( vec3( 0.02, 0.0, 0.05 ), vec3( 0.12, 0.08, 0.6 ), saturate( llq ) );
  llfc = mix( llfc, vec3( 0.0, 0.6, 0.35 ), saturate( llq - 1.0 ) );
  llfc = mix( llfc, vec3( 1.0, 0.85, 0.05 ), saturate( llq - 2.0 ) );
  llfc = mix( llfc, vec3( 0.95, 0.1, 0.02 ), saturate( llq - 3.0 ) );
  totalEmissiveRadiance = llfc * ( 0.55 + 0.45 * abs( geometryNormal.z ) );
}
#endif
`;

/** The rooms (bounce.ts, wasm/accra-bounce): what comes back off a room's walls, kept at points. Five vec4 a room: its three axes and its
 *  middle, in view space (metres); half its size and how strong it is; its points each way and where its blocks begin in the texture; or, on
 *  Medium, its one colour and how much sky is seen */
export const LL_ROOM_GLSL = /* glsl */ `
#ifndef LL_ROOM_FLAT
uniform highp sampler3D llRoomTex;
#endif
/** what a surface facing n, and one facing r, gets back off the room's walls; how much of the sky each sees (w) */
float llRoomAt( vec3 p, vec3 n, vec3 r, out vec4 en, out vec4 er ) {
  en = er = vec4( 0.0 );
  float all = 0.0;
  // (a little out from the surface, so each side of a wall is in its own room)
  vec3 q0 = p + n * 0.1;
  for ( int i = 0; i < 8; i ++ ) {
    if ( float( i ) >= llRooms.x ) break;
    vec4 a = llRoom[i * 5], b = llRoom[i * 5 + 1], c = llRoom[i * 5 + 2], h = llRoom[i * 5 + 3], g = llRoom[i * 5 + 4];
    #ifndef LL_ROOM_FLAT
    // (points far apart: read further out, or a wall takes the light of the room behind it)
    float gap = 2.0 * h.x / max( g.x - 1.0, 1.0 );
    if ( gap > 0.8 ) q0 = p + n * gap * 0.62;
    #endif
    vec3 q = vec3( dot( a.xyz, q0 ) + a.w, dot( b.xyz, q0 ) + b.w, dot( c.xyz, q0 ) + c.w ), o = abs( q ) - h.xyz;
    float w = 1.0 - smoothstep( 0.0, 0.16, max( o.x, max( o.y, o.z ) ) );
    if ( w <= 0.0 ) continue;
    w *= w;
    #ifdef LL_ROOM_FLAT
    vec4 e = vec4( g.rgb * h.w, g.w );
    en += e * w; er += e * w;
    #else
    vec3 size = vec3( textureSize( llRoomTex, 0 ) ), t = 0.5 + ( clamp( q / max( h.xyz - LL_ROOM_INSET, vec3( 0.01 ) ), - 1.0, 1.0 ) * 0.5 + 0.5 ) * ( g.xyz - 1.0 );
    t.z += g.w;
    vec4 nn = vec4( 1.0, dot( a.xyz, n ), dot( b.xyz, n ), dot( c.xyz, n ) ), rr = vec4( 1.0, dot( a.xyz, r ), dot( b.xyz, r ), dot( c.xyz, r ) );
    for ( int k = 0; k < 4; k ++ ) {
      vec4 s = textureLod( llRoomTex, vec3( t.xy, t.z + float( k ) * g.z ) / size, 0.0 );
      float m = k < 3 ? h.w * w : w;
      en[k] += max( dot( s, nn ), 0.0 ) * m; er[k] += max( dot( s, rr ), 0.0 ) * m;
    }
    #endif
    all += w;
    if ( llRooms.z > 0.5 && all > 0.995 ) break;
  }
  if ( all > 1.0 ) { en /= all; er /= all; }
  return min( all, 1.0 );
}
`;
/** before three's ambient light: indoors the open air's light is only what comes in, and the room's own is added */
export const LL_ROOM_LIGHT = /* glsl */ `
#if defined( LL_ROOMS ) && defined( RE_IndirectDiffuse )
if ( llRooms.x > 0.5 ) {
  vec4 llen, ller;
  float llrk = llRoomAt( geometryPosition, geometryNormal, reflect( - geometryViewDir, geometryNormal ), llen, ller );
  if ( llrk > 0.0 ) {
    float llsky = 1.0 - llrk + min( llen.w, llrk );
    irradiance = irradiance * llsky + llen.rgb;
    #if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
    iblIrradiance *= llsky;
    #endif
    #if defined( RE_IndirectSpecular )
    float llskr = 1.0 - llrk + min( ller.w, llrk );
    radiance = radiance * llskr + ller.rgb * RECIPROCAL_PI;
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = clearcoatRadiance * llskr + ller.rgb * RECIPROCAL_PI;
    #endif
    #endif
    #if defined( RE_Direct ) && defined( LL_SHAPES )
    lllux += dot( llen.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
    #endif
    if ( llRooms.y > 0.5 ) { reflectedLight.directDiffuse = vec3( 0.0 ); reflectedLight.directSpecular = vec3( 0.0 ); }
  }
}
#endif
`;
