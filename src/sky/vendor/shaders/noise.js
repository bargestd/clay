/* Procedural noise bakery — tileable gradient/worley GLSL plus the bake
   passes that fill the base volume, erosion detail and weather map atlases. */

/* ------------------------------------------------------------ noise bake -- */
/* Tileable gradient + worley noise, rendered once into 2D atlases that stand
   in for 3D textures (portable across WebGL1/2 without 3D texture support). */
export const noiseCommon = `
float gradNoise(vec3 x, float period) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n = 0.0;
  for (int cx = 0; cx < 2; cx++) {
    for (int cy = 0; cy < 2; cy++) {
      for (int cz = 0; cz < 2; cz++) {
        vec3 o = vec3(float(cx), float(cy), float(cz));
        vec3 g = normalize(hash33(mod(i + o, vec3(period))) * 2.0 - 1.0);
        float w = (cx == 0 ? 1.0 - u.x : u.x)
                * (cy == 0 ? 1.0 - u.y : u.y)
                * (cz == 0 ? 1.0 - u.z : u.z);
        n += dot(g, f - o) * w;
      }
    }
  }
  return n;
}

float gradFbm(vec3 p, float freq, int octaves, float seed) {
  float sum = 0.0, amp = 0.5, norm = 0.0, f = freq;
  vec3 q = p + vec3(seed * 17.13, seed * 9.71, seed * 4.37);
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    sum += gradNoise(q * f, f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.0;
  }
  return sum / max(norm, 1e-4);
}

float worley(vec3 p, float freq) {
  vec3 q = p * freq;
  vec3 i = floor(q);
  vec3 f = fract(q);
  float d = 1.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(float(x), float(y), float(z));
        vec3 c = hash33(mod(i + o, vec3(freq)));
        d = min(d, length(o + c - f));
      }
    }
  }
  return saturate1(d);
}

// Inverted, so 1.0 sits at cell centres — the classic billow look.
float worleyFbm(vec3 p, float freq) {
  return (1.0 - worley(p, freq)) * 0.625
       + (1.0 - worley(p, freq * 2.0)) * 0.25
       + (1.0 - worley(p, freq * 4.0)) * 0.125;
}

// Decode atlas pixel -> position inside the virtual volume.
vec3 atlasVoxel(vec2 uv, vec2 tiles, float res) {
  vec2 px = uv * tiles;
  vec2 tile = floor(px);
  vec2 f = fract(px);
  float slice = tile.y * tiles.x + tile.x;
  return vec3(f, (slice + 0.5) / res);
}
`;

export const bakeBase = `
uniform vec2 uTiles;
uniform float uRes;
uniform float uSeed;
varying vec2 vUv;
void main() {
  vec3 p = atlasVoxel(vUv, uTiles, uRes);
  float perlin = gradFbm(p, 4.0, 6, uSeed) * 0.5 + 0.5;
  perlin = saturate1(perlin);
  float w0 = worleyFbm(p, 4.0);
  float pw = saturate1(remap(perlin, w0 - 1.0, 1.0, 0.0, 1.0));
  gl_FragColor = vec4(
    pw,
    worleyFbm(p, 6.0),
    worleyFbm(p, 12.0),
    worleyFbm(p, 24.0)
  );
}`;

export const bakeDetail = `
uniform vec2 uTiles;
uniform float uRes;
uniform float uSeed;
varying vec2 vUv;
void main() {
  vec3 p = atlasVoxel(vUv, uTiles, uRes);
  gl_FragColor = vec4(
    worleyFbm(p, 4.0),
    worleyFbm(p, 8.0),
    worleyFbm(p, 16.0),
    1.0
  );
}`;

/* Weather map: R main mass, G erosion modifier, B cloud type, A precipitation.
   Frequencies/octaves/seeds mirror the source bundle's noise.weather.profile. */
export const bakeWeather = `
uniform float uSeed;
uniform float uMainFreq;
uniform float uMainAmp;
uniform float uDetailFreq;
uniform float uDetailStrength;
uniform float uCoverageBias;
varying vec2 vUv;

float fbm2(vec2 p, float freq, int octaves, float seed) {
  return gradFbm(vec3(p, seed * 0.37), freq, octaves, seed) * 0.5 + 0.5;
}

void main() {
  vec2 p = vUv;
  float main0 = fbm2(p, uMainFreq, 5, uSeed + 0.0);
  main0 = saturate1(main0 * uMainAmp + uCoverageBias - 0.26);
  float detail = fbm2(p, uDetailFreq, 6, uSeed + 1.0);
  float type   = fbm2(p, 2.0, 3, uSeed + 2.0);
  float precip = fbm2(p, 1.0, 1, uSeed + 3.0);
  gl_FragColor = vec4(
    main0,
    mix(0.5, detail, uDetailStrength * 4.0),
    saturate1(type * 1.2 - 0.1),
    precip
  );
}`;
