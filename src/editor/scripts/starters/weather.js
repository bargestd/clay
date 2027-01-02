import { prop, weather } from 'clay/script';

/** Snow that comes, lies on the ground, and goes again */
export const snow = weather({
  name: 'Snow',
  about: 'It comes, lies on the ground, and goes again',
  props: {
    hard: prop.number(0.8, { min: 0, max: 1, label: 'How hard it snows' }),
    lasts: prop.number(60, { min: 5, max: 600, step: 1, unit: 's', label: 'How long a fall lasts' }),
    clear: prop.number(30, { min: 0, max: 600, step: 1, unit: 's', label: 'And the time between' }),
    wind: prop.number(2, { min: 0, max: 20, step: 0.1, unit: 'm/s' }),
  },

  // what falls: how many at the most on Low, Medium, High and Ultra, how large (m) and how fast (m/s)
  falls: {
    many: [6000, 12000, 22000, 36000],
    size: 0.016,
    speed: 1.3,
    box: 22, // how far round you they are (m)
    shader: `
      // one flake, -1 to 1 across; which is another number for each
      vec4 fall(vec2 at, float which) {
        float round = length(at) * (1.0 + 0.25 * sin(atan(at.y, at.x) * 6.0 + which * 40.0));
        return vec4(vec3(1.0), smoothstep(1.0, 0.3, round) * 0.9);
      }
      // how far it swings from its way down (m)
      vec3 sway(float which) {
        return vec3(sin(time * 1.3 + which * 50.0), 0.0, cos(time * 1.1 + which * 90.0)) * 0.25;
      }
    `,
  },

  // what the air is like now, asked before every picture. What is left out is none of it
  frame(now) {
    const { hard, lasts, clear, wind } = now.props, at = now.time % (lasts + clear);
    const falling = Math.min(1, at / 4, Math.max(0, lasts - at) / 4);
    // it gathers while it falls, and melts in the time between
    const lying = at < lasts ? Math.min(1, at / (lasts * 0.6)) : 1 - (at - lasts) / clear;
    return { falls: falling * hard, ground: lying * hard, cover: 0.4 + 0.5 * falling, haze: falling * hard * 0.6, hazeColor: '#dfe6ee', wind };
  },
});
