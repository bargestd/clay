// ACCRA: the SPEC table of gpuocean's src/ui.js (lines 21-230 of the working tree on 15 Oct 2026), cut out of the
// panel code it sits in there and exported; nothing in it is changed but three controls added, the wind speed (waves), the inland water's edge offset (a group of its own, edge) and the god rays (underwater). The editor's Sea and Inland water rows
// (src/editor/panels/sea.tsx, waterBodies.tsx) make their fields from its water groups (its groups tagged (s) act on the view from
// above the water, (uw) from under it, (b) on both).
const SPEC = [
  {
  group: 'scene',
  open: true,
  items: [{ id: 'preset', type: 'select', options: ['sea', 'river', 'lake', 'lagoon'], value: 'sea' }, {
    id: 'quality',
    type: 'select',
    options: ['low', 'medium', 'high', 'ultra'],
    value: 'high'
  },],
}, {
  group: 'sky / time',
  open: true,
  items: [{ id: 'timeOfDay', min: 0, max: 24, step: 0.05, value: 17.4 }, {
    id: 'latitude',
    min: -66,
    max: 66,
    step: 1,
    value: 20
  }, { id: 'azimuth', min: 0, max: 360, step: 1, value: 180 }, {
    id: 'skyTurbidity',
    min: 2,
    max: 10,
    step: 0.1,
    value: 2.6
  }, { id: 'rayleigh', min: 0, max: 2, step: 0.05, value: 1.1 }, {
    id: 'intensity',
    min: 0,
    max: 3,
    step: 0.05,
    value: 1
  },],
}, {
  group: 'clouds',
  open: true,
  items: [
    // Sky fraction is not linear in this: it is a threshold on a field with
    // sigma ~0.167 about 0.5, so 0.45 covers roughly a third and 0.75 most of it
    { id: 'cloudCover', min: 0, max: 1, step: 0.01, value: 0.45 },
    { id: 'cloudAltitude', min: 300, max: 6000, step: 50, value: 1800 },
    { id: 'cloudThickness', min: 100, max: 2500, step: 50, value: 700 },
    // extinction [1/m]; density * thickness is the vertical optical depth, and
    // 0.04 * 700 = 28 is a properly opaque cumulus (real ones run 10-50)
    { id: 'cloudDensity', min: 0, max: 0.12, step: 0.002, value: 0.04 },
    { id: 'cloudScale', min: 300, max: 4000, step: 50, value: 1400 },
    { id: 'cloudSoftness', min: 0.02, max: 0.6, step: 0.01, value: 0.2 },
    { id: 'cloudDetail', min: 0, max: 1, step: 0.05, value: 0.6 },
    { id: 'cloudAnvil', min: 0, max: 1, step: 0.05, value: 0.2 },
    { id: 'cloudAbsorption', min: 0, max: 1, step: 0.05, value: 0.15 },
    { id: 'cloudAmbient', min: 0, max: 2, step: 0.05, value: 1 },
    { id: 'cloudWindSpeed', min: 0, max: 30, step: 0.5, value: 7 },
    { id: 'cloudWindDir', min: -180, max: 180, step: 1, value: 0 },
    { id: 'cloudShear', min: 0, max: 1, step: 0.05, value: 0.25 },
    { id: 'cloudShadow', min: 0, max: 1, step: 0.05, value: 0.7 },
  ],
}, {
  // ACCRA: the inland water's edge (vendor ocean.wgsl fsMain, accra.shore.z): how far inside the game's own water edge
  // it is drawn. `inland`: the sea's Properties leave it out (its edge is the beach's swash)
  group: 'edge',
  items: [{ id: 'edgeOffset', label: 'edge offset', min: 0, max: 20, step: 0.25, value: 0, inland: true,
    hint: 'How far (m) inside the water body\'s own edge its water is drawn: 0 to the edge, more to draw it back from the bank, the bank showing between.' }],
}, {
  group: 'waves',
  // ACCRA: the wind speed, how fast the waves and ripples travel (ocean.js update); `hint` is the editor's tooltip
  items: [{ id: 'windSpeed', label: 'wind speed', min: 0, max: 4, step: 0.05, value: 1,
    hint: 'How fast the waves and the ripples travel and form: 1 as their size makes them, 0 stills them, 2 twice as fast. Their size is wavelength and amplitude (waves), ripple and ripple scale (ripples).' },
  { id: 'wavelength', min: 1, max: 60, step: 0.5, value: 10 }, {
    id: 'amplitude',
    min: 0,
    max: 2,
    step: 0.01,
    value: 0.2
  }, { id: 'choppiness', min: 0, max: 3, step: 0.05, value: 1.5 }, {
    id: 'layers',
    min: 1,
    max: 8,
    step: 1,
    value: 5
  }, { id: 'spread', min: 0, max: 90, step: 1, value: 40 }, {
    id: 'waveDir',
    min: -180,
    max: 180,
    step: 1,
    value: 0
  }, { id: 'dispersion', min: 0, max: 2, step: 0.05, value: 1 }, {
    id: 'lean',
    min: 0,
    max: 3,
    step: 0.05,
    value: 0.5
  },],
}, {
  group: 'ripples',
  items: [{ id: 'ripple', min: 0, max: 0.6, step: 0.01, value: 0.2 }, {
    id: 'rippleScale',
    min: 0.05,
    max: 2.5,
    step: 0.01,
    value: 0.5
  }, { id: 'rippleAniso', min: 0, max: 1, step: 0.05, value: 0.8 }, {
    id: 'rippleBias',
    min: 0,
    max: 1,
    step: 0.05,
    value: 0.8
  },],
}, {
  group: 'surface (s)',
  items: [{ id: 'sCaustics', label: 'caustics', min: 0, max: 2, step: 0.05, value: 1 }, {
    id: 'sChlorophyll',
    label: 'chlorophyll',
    min: 0,
    max: 2,
    step: 0.05,
    value: 1
  }, { id: 'sTurbidity', label: 'turbidity', min: 0, max: 1, step: 0.01, value: 0.12 }, {
    id: 'sss',
    min: 0,
    max: 1.5,
    step: 0.05,
    value: 1.5
  }, { id: 'depth', min: 0.5, max: 40, step: 0.5, value: 8 },],
}, {
  group: 'underwater (uw)',
  items: [{ id: 'uwTurbidity', label: 'turbidity', min: 0, max: 1, step: 0.01, value: 0.35 }, {
    id: 'uwFog',
    label: 'fog',
    min: 0,
    max: 3,
    step: 0.05,
    value: 1
  }, {
    id: 'uwCaustics',
    label: 'caustics',
    min: 0,
    max: 3,
    step: 0.05,
    value: 1.2
  }, // ACCRA: the god rays, shafts of sunlight from the surface seen from under the water (the game draws them: ../composite.ts godRays)
    { id: 'godRays', label: 'god rays', min: 0, max: 3, step: 0.05, value: 1,
      hint: 'Shafts of sunlight from the surface, seen from under the water: how strong, 0 none. They come in where the waves focus the sun, lean with its direction in the water, glow towards it, and are gone by 40 m down; none at night.' },
    // 1.0 is the true refracted parallax; below that under-refracts
    { id: 'distortionStrength', min: 0, max: 2, step: 0.02, value: 1 }, {
      id: 'distortionScale',
      min: 0.1,
      max: 4,
      step: 0.05,
      value: 1
    }, { id: 'particleDensity', min: 0, max: 2, step: 0.02, value: 0.35 }, {
      id: 'rippleStrength',
      min: 0,
      max: 2,
      step: 0.02,
      value: 0.6
    }, { id: 'waterlineThickness', min: 0, max: 1, step: 0.01, value: 0.3 },],
}, {
  group: 'both (b)', items: [{ id: 'chlorophyll', min: 0, max: 2, step: 0.02, value: 0.4 },],
}, {
  group: 'foam',
  open: true,
  items: [{
    id: 'plate',
    type: 'select',
    options: ['blend', 'sparse', 'mid', 'dense', 'procedural'],
    value: 'sparse'
  }, { id: 'foam', min: 0, max: 1, step: 0.02, value: 0.6 }, {
    id: 'foamLife',
    min: 0.5,
    max: 12,
    step: 0.5,
    value: 4
  }, { id: 'shoreWidth', min: 0.2, max: 4, step: 0.05, value: 1 }, {
    id: 'lapOvershoot',
    min: 0,
    max: 2,
    step: 0.05,
    value: 0.6
  }, { id: 'noiseScale', min: 0.2, max: 4, step: 0.05, value: 1 }, {
    id: 'noiseSpeed',
    min: 0,
    max: 3,
    step: 0.05,
    value: 1
  }, { id: 'laceLow', min: 0, max: 1, step: 0.01, value: 0.12 }, {
    id: 'laceHigh',
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.35
  }, { id: 'crestStart', min: 0, max: 1, step: 0.01, value: 0.72 }, {
    id: 'crestFull',
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.97
  }, { id: 'opacity', min: 0, max: 1, step: 0.02, value: 1 }, {
    id: 'crestScale',
    min: 0.2,
    max: 4,
    step: 0.05,
    value: 1
  }, { id: 'surgeRate', min: 0, max: 3, step: 0.05, value: 1 }, {
    id: 'contactWidth',
    min: 0,
    max: 2,
    step: 0.02,
    value: 0.5
  }, { id: 'streaks', min: 0, max: 1, step: 0.02, value: 0.5 }, {
    id: 'persistence',
    min: 0,
    max: 2,
    step: 0.02,
    value: 1
  },],
}, {
  group: 'debug',
  items: [{ id: 'pause', type: 'check' }, { id: 'wireframe', type: 'check' }, {
    id: 'noiseView',
    type: 'check',
    skipParam: true
  },],
},]

// ACCRA: (the panel used it in place)
export { SPEC }
