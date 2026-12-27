// The local lights in every lit material (the light system, 9-10 Dec 2026). Two pieces of GLSL laid into three's own
// light chunks for the main renderer only (src/render/lights/index.ts swaps them in around its calls), so every
// MeshStandard, Physical, Lambert, Toon and hair material lights itself by the lamps near the camera with its own colour,
// normal, roughness, clearcoat and sheen: a lamp's pool on the road, its highlight on a car's paint, its light on a
// person's face, each through the material's own BRDF (RE_Direct), as three's own point and spot lights would.
//
// The block (std140, binding 0) is written once a frame by wasm/accra-lights: a head (tile and depth-bin scales, world
// up in view space, how many lights), 64 depth bins (the first and last light whose depth range reaches each), 16 x 9
// screen tiles (a bit a light), and up to 128 lights in view space. A pixel finds its tile and bin, ANDs the two and
// walks the set bits: the lights that can reach it and no others, nearest first (the lights are sorted by depth), and
// stops after llHead[2].x of them have lit it (Quality.lightsPerPixel, sent each frame: where the head lamps of a queue
// of cars and three street lamps all reach the same patch of road, the nearest carry it and the cost stays bounded).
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

/** the block alone, for a program of the system's own (the coronas: src/render/lights/coronas.ts) */
export const LL_BLOCK = LL_PARS;

/** the loop (before three's lights_fragment_end: after the material's own lights, before its ambient and environment) */
export const LL_LOOP = /* glsl */ `
#if defined( RE_Direct )
// (once, or more to measure the loop's cost above the frame's noise: ?llrep=N, src/render/lights/index.ts)
for ( int llrp = 0; llrp < LL_REP; llrp ++ )
if ( llHead[1].w > 0.5 ) {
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
    int lln = 0;
    #ifdef LL_FRONT
    float llRough = saturate( material.roughness * 4.0 - 1.8 );
    #endif
    for ( uint llw = llw0; llw <= llw1; llw ++ ) {
      uint llm = llw == 0u ? llm4.x : llw == 1u ? llm4.y : llw == 2u ? llm4.z : llm4.w;
      uint lla = llw == llw0 ? ( lllo & 31u ) : 0u;
      uint lle1 = llw == llw1 ? ( llhi & 31u ) : 31u;
      llm &= ( 0xFFFFFFFFu << lla ) & ( 0xFFFFFFFFu >> ( 31u - lle1 ) );
      while ( llm != 0u ) {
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
        vec4 llB = llL[lli * 4 + 1], llC = llL[lli * 4 + 2], llD = llL[lli * 4 + 3];
        float llc = 0.0;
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
        }
        if ( llc <= 0.0 ) continue;
        vec3 lll = llv * inversesqrt( max( lld2, 1e-8 ) );
        float llf = lld2 / ( llA.w * llA.w );
        llf = saturate( 1.0 - llf * llf );
        IncidentLight llI;
        llI.direction = lll;
        float llk = llf * llf * llc / ( lld2 + llD.x );
        // (what faces a head lamp a few metres off is held near the most it may get (llHead[2].y: 1 over that), not blown out
        // to white; the road, which the beam only grazes, stays under that and as it was)
        if ( llD.y > 0.0 ) {
          float llg = llk * llC.g * dot( lll, geometryNormal ) * llHead[2].y;
          llg *= llg;
          llk *= inversesqrt( sqrt( 1.0 + llg * llg ) );
        }
        llI.color = llC.rgb * llk;
        llI.visible = true;
        #ifdef LL_HAIR
        LL_HAIR = 0.5;        // (hair: its strands shade one another, and a lamp has no shadow of its own to show it)
        #endif
        #ifdef LL_FRONT
        vec3 llsp = reflectedLight.directSpecular;
        #endif
        RE_Direct( llI, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        #ifdef LL_FRONT
        // (a lamp behind a rough round thing: its shine runs along the edge, a line thinner than a pixel that broke into
        // bright dashes on the laths under a thatch at night. The rougher and the more from behind, the less of it)
        reflectedLight.directSpecular = mix( llsp, reflectedLight.directSpecular, 1.0 - llRough * saturate( - 1.667 * dot( lll, geometryViewDir ) - 0.5 ) );
        #endif
        // (enough: out of both loops)
        if ( float( ++ lln ) >= llHead[2].x ) { llw = llw1; break; }
      }
    }
  }
}
#endif
`;
