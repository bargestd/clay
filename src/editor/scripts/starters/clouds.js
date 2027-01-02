import { clouds, prop } from 'clay/script';

/** Round heaps of cloud, flat at the foot, that drift with the wind */
export const puffs = clouds({
  name: 'Puffs',
  about: 'Round heaps of cloud, flat at the foot',
  props: {
    amount: prop.number(0.5, { min: 0, max: 1, label: 'How much sky they cover' }),
    size: prop.number(900, { min: 200, max: 4000, step: 10, unit: 'm' }),
    base: prop.number(1100, { min: 200, max: 5000, step: 10, unit: 'm', label: 'How high they are' }),
    thick: prop.number(700, { min: 50, max: 3000, step: 10, unit: 'm', label: 'How tall they are' }),
    tint: prop.color('#ffffff', { label: 'Their colour' }),
  },
  // a number for each of Low, Medium, High and Ultra, known to the shader by its name
  quality: { steps: [9, 13, 20, 28] },

  shader: `
    // how thick the cloud is at a place: 0 is clear air
    float cloudAt(vec3 p, float up) {
      vec3 q = vec3(p.x - drift.x, p.y * 1.4, p.z - drift.y) / size;
      float heap = puff(q) * 0.7 + noise(q * 0.45) * 0.5;
      float edge = heap - (1.0 - amount * 0.9) - up * up * 0.35;
      if (edge < -0.12) return 0.0;
      return clamp((edge - fbm(q * 4.0) * 0.16 + 0.06) * 5.0, 0.0, 1.0) * smoothstep(0.0, 0.08, up);
    }

    // what is seen from a place, looking one way: its colour, and how much it hides of what is behind it
    vec4 clouds(vec3 from, vec3 way) {
      float a = reach(from, way, base), b = reach(from, way, base + thick);
      if (from.y < base) { if (way.y <= 0.0) return vec4(0.0); }
      else if (from.y < base + thick) { a = 0.0; b = max(a, b); }
      else if (a < 0.0 && b < 0.0) return vec4(0.0);
      float near = max(min(a, b), 0.0), far = max(a, b);
      if (near > 45000.0) return vec4(0.0);
      far = min(far, near + thick * 6.0);

      float stride = (far - near) / float(steps), clear = 1.0, start = grain(), toSun = dot(way, sun);
      vec3 light = vec3(0.0);
      for (int i = 0; i < steps; i++) {
        vec3 p = from + way * (near + (float(i) + start) * stride);
        float up = clamp((p.y + dot(p.xz - from.xz, p.xz - from.xz) / 12720000.0 - base) / thick, 0.0, 1.0);
        float d = cloudAt(p, up);
        if (d <= 0.0) continue;
        // less sun the more cloud there is between here and it
        float shaded = cloudAt(p + sun * thick * 0.22, min(up + sun.y * 0.22, 1.0));
        vec3 here = sunLight * (exp(-shaded * 2.2) * 0.85 + 0.1) * (0.8 + 0.9 * pow(max(toSun, 0.0), 8.0)) + skyLight * (0.55 + 0.45 * up);
        float through = exp(-d * stride * 9.0 / thick);
        light += here * clear * (1.0 - through);
        clear *= through;
        if (clear < 0.02) break;
      }
      float hidden = 1.0 - clear;
      if (hidden < 0.004) return vec4(0.0);
      return vec4(light / hidden * tint, hidden * (1.0 - smoothstep(25000.0, 45000.0, near)));
    }
  `,
});
