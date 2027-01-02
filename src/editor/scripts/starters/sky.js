import { prop, sky } from 'clay/script';

/** A painted evening: three bands of colour, a large sun, and stars once it is night */
export const dusk = sky({
  name: 'Painted',
  about: 'Three bands of colour, a large sun, and stars by night',
  props: {
    top: prop.color('#2b3f8c', { label: 'Overhead' }),
    middle: prop.color('#d9708a', { label: 'Half way down' }),
    low: prop.color('#ffc27a', { label: 'At the horizon' }),
    disc: prop.number(4, { min: 0, max: 30, step: 0.1, unit: '°', label: 'How large the sun is' }),
    stars: prop.number(0.6, { min: 0, max: 1, label: 'How many stars' }),
  },

  shader: `
    // the light that comes from one way: 1 is white in the sun, and a lamp or a sun is more
    vec3 sky(vec3 from, vec3 way) {
      float up = clamp(way.y, 0.0, 1.0);
      vec3 day = mix(mix(low, middle, smoothstep(0.0, 0.22, up)), top, smoothstep(0.12, 0.75, up));

      // the sun's disc, and the air lit round it
      float near = dot(way, sun), edge = cos(radians(disc * 0.5));
      day += low * 0.35 * pow(max(near, 0.0), 6.0);
      day += vec3(4.0, 3.0, 1.8) * smoothstep(edge - 0.0004, edge + 0.0002, near) * step(0.01, disc);

      // the weather's cloud over it: grey, and no sun
      float grey = smoothstep(0.5, 1.0, cover);
      day = mix(day, mix(low, top, up) * 0.35 + vec3(0.28), grey);

      // a star in some of the places of a grid laid round the sky
      vec3 dark = mix(vec3(0.020, 0.026, 0.060), vec3(0.003, 0.005, 0.016), up), p = way * 110.0, cell = floor(p);
      float luck = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float star = step(1.0 - stars * 0.02, luck) * smoothstep(0.45, 0.05, length(fract(p) - 0.5));
      dark += star * (0.6 + 0.4 * sin(time * 2.0 + luck * 900.0)) * smoothstep(0.0, 0.2, up) * (1.0 - grey);
      return mix(day, dark, night);
    }
  `,
});
