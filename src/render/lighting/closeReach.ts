// The contact shading (N8AO, post.ts) feels three metres round every pixel. That is right for a street and wrong for what is close by: inside a car it reaches from
// door to door, so a cabin goes to soot, and its few samples spread over half the picture show as smoke on a smooth dash. Here its reach shrinks with nearness and is
// what it was from 3.5 m on: 0.25 m at one metre, 1 m at two. Nothing is added to a pixel's work but one length; less of the depth picture is read, not more.
// Turned on by the insides' playground (31 Dec 2026). The game keeps the old reach until Kobina has seen this one: docs/research/car-interiors/RULES.md
import type { N8AOPostPass } from 'n8ao';
import type * as THREE from 'three';

const REACH = 'min(R, max(0.12, 0.25 * dot(worldPos, worldPos)))';

type Quad = { material: THREE.Material };

/** both passes that use the reach: the one that looks round, and the one that smooths what it saw */
export function closeReach(pass: N8AOPostPass): void {
  const own = pass as unknown as { effectShaderQuad: Quad; poissonBlurQuad: Quad };
  for (const [quad, name] of [[own.effectShaderQuad, 'radius'], [own.poissonBlurQuad, 'worldRadius']] as const) {
    const m = quad.material;
    m.onBeforeCompile = (sh) => {
      const was = new RegExp(`\\) : ${name};`);
      if (!was.test(sh.fragmentShader)) throw new Error(`closeReach: N8AO's shader has changed (${name})`);
      sh.fragmentShader = sh.fragmentShader.replace(was, `) : ${REACH.replace('R', name)};`);
    };
    m.customProgramCacheKey = () => `close-reach-${name}`;
    m.needsUpdate = true;
  }
}
