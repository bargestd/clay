import * as THREE from 'three';

/**
 * The two materials the whole road network is drawn with.
 *
 * Shared because both apps draw the same geometry and a second copy of this
 * recipe is a second look: the editor's viewport is supposed to be a preview of
 * the game, and a road that reads as tarmac in one and plastic in the other
 * makes it a worse than useless one.
 *
 * There are exactly two, for the whole network, on purpose. `buildRoadMeshes`
 * merges every carriageway into one `BufferGeometry` and every painted line into
 * another, so a town's worth of roads is two draw calls. Anything that varies
 * per road — its colour, and how glossy its surface is — travels as a vertex
 * attribute rather than as another material.
 */

/**
 * Tarmac, concrete, gravel and dirt, in one material.
 *
 * `roughness` arrives per vertex as `aRoughness` and multiplies the base, which
 * is what lets concrete read as a harder surface than tarmac without a second
 * draw call. Colour rides in `color`, which three already supports.
 *
 * The polygon offset matters as much as either: the ribbon sits a fraction above
 * a terrain mesh that re-tessellates with the camera, and without it the road
 * flickers at grazing angles — which is most of the time in a flight sim.
 */
export const createRoadSurfaceMaterial = (): THREE.MeshStandardMaterial => {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float aRoughness;\nvarying float vRoughnessScale;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vRoughnessScale = aRoughness;',
    );
    shader.fragmentShader = `varying float vRoughnessScale;\n${shader.fragmentShader}`.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n  roughnessFactor *= vRoughnessScale;',
    );
  };

  // Without this three may hand a *matching unpatched* program back from its
  // shader cache and the injection above silently does nothing — the failure
  // mode CLAUDE.md documents for every patched stock material. It is invisible:
  // no error, no warning, just a network where concrete and tarmac shine alike.
  material.customProgramCacheKey = () => 'aerostrake-road-surface-v1';
  return material;
};

/**
 * Paint: lane lines, edge lines, slab joints, crossings, bay markings.
 *
 * A second, deeper polygon offset than the surface, because paint sits on top of
 * a ribbon that is itself offset — two coplanar quads at the same depth is a
 * z-fight, and a dashed line that flickers reads as a broken road.
 */
export const createRoadMarkingMaterial = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
