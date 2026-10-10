/* ============================================================================
   PRESETS — atmosphere / sun / time / cloud / noise / god ray / night sky
   parameter sets, carried across from the reference bundle so each entry
   reproduces its original look.
   cloud.shape.coverage is authored 0..1 — exactly what the Coverage slider
   shows — and SkySystem maps it onto the raw shader ceiling
   (COVERAGE_RAW_MAX) at uniform-push time, so a state tweaked in the browser
   pastes straight back into this file.
   time.time is authoritative (0..1 of the day, what the Time slider shows):
   loading a preset derives sun.elevation/azimuth from it via the sun model,
   rotated by time.azimuth so each preset keeps its authored compass bearing.
   The stored sun angles are those derived values — edit time.time, not them.
   ========================================================================== */

export const PRESETS = {
  "partlyCloudy": {
    "atmosphere": {
      "rayleigh": 0.41,
      "turbidity": 1,
      "mieDirectionalG": 0.8,
      "mieScatteringStrength": 0.19,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 0.66,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        0.23,
        0.23,
        0.23
      ],
      "fogDensity": 1.25,
      "fogFarFadeStart": 9100,
      "fogFarFadeEnd": 12600
    },
    "sun": {
      "elevation": 43.99999999999999,
      "azimuth": -125.38523334693292,
      "intensity": 7.8100000000000005,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.4700919026821453,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 45,
      "azimuth": -110.33284571279205,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 4000,
        "thickness": 4000,
        "density": 0.02,
        "coverage": 0.30,
        "horizonCoverageStart": 6000,
        "horizonCoverageRamp": 53000,
        "horizonCoverageAmount": 0.63, // build up
        "edgeSoftness": 0.095,
        "edgeSoftnessFalloff": 1,
        "weatherScale": 8000,
        "spacing": 0,
        "baseScale": 7000,
        "baseStrength": 0.69,
        "erosionScaleBaseMultiplier": 0.13,
        "erosionStrengthBase": 0.24,
        "erosionStrengthPeak": 2.15,
        "erosionShape": 1,
        "baseWeatherStrength": 0.54,
        "baseWeatherHeightStart": 0,
        "baseWeatherHeightEnd": 0.13
      },
      "lighting": {
        "scatteringAlbedo": 1,
        "sunTintStrength": 1,
        "powderStrength": 0.7,
        "ambientIntensity": 0.7,
        "groundBounceAlbedo": [
          0.009134058699157796,
          0.015208514418949472,
          0.018500220124016652
        ],
        "baseShadowStrength": 0.88,
        "baseShadowHeight": 0.13,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 89,
        "evolutionSpeed": 60.8,
        "skew": 1750
      },
      "cirrus": {
        "scale": 35000,
        "strength": 0
      },
      "haze": {
        "scale": 40000,
        "density": 0
      },
      "fade": {
        "hazeDensityScale": 0.62,
        "horizonMeltStart": 25000,
        "horizonMeltEnd": 45000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0,
      "maxDistance": 1500
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": -2.1884,
      "pitch": 0.7179,
      "fov": 62
    }
  },
  "stunningSunset": {
    "atmosphere": {
      "rayleigh": 3.45,
      "turbidity": 12,
      "mieDirectionalG": 0.72,
      "mieScatteringStrength": 0.03,
      "multipleScattering": 0.05,
      "skyMultipleScattering": 0.7,
      "exposure": 1.15,
      "huePreservation": 0.85,
      "groundAlbedo": [
        0.13,
        0.14,
        0.12
      ],
      "fogDensity": 3,
      "fogFarFadeStart": 1000,
      "fogFarFadeEnd": 6000
    },
    "sun": {
      "elevation": 4.072830097093567,
      "azimuth": 242.8745820464518,
      "intensity": 15.6,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.735,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 40.99999999999999,
      "azimuth": 156.4232830415982,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 1450,
        "thickness": 300,
        "density": 0.002,
        "coverage": 0.36,
        "horizonCoverageStart": 10000,
        "horizonCoverageRamp": 45000,
        "horizonCoverageAmount": 0.38,
        "edgeSoftness": 0.145,
        "edgeSoftnessFalloff": 1,
        "weatherScale": 32000,
        "spacing": 0,
        "baseScale": 7500,
        "erosionScaleBaseMultiplier": 0.22,
        "baseStrength": 0.64,
        "erosionStrengthBase": 2.99,
        "erosionStrengthPeak": 2.4,
        "erosionShape": 1,
        "baseWeatherStrength": 0,
        "baseWeatherHeightStart": 0.05,
        "baseWeatherHeightEnd": 0.1
      },
      "lighting": {
        "scatteringAlbedo": 0.8,
        "sunTintStrength": 1,
        "powderStrength": 0.1,
        "ambientIntensity": 0.33,
        "groundBounceAlbedo": [
          0.18,
          0.17,
          0.15
        ],
        "baseShadowStrength": 0.35,
        "baseShadowHeight": 0.3,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 360,
        "speed": 0,
        "evolutionSpeed": 52,
        "skew": 1700
      },
      "cirrus": {
        "scale": 70000,
        "strength": 0.42
      },
      "haze": {
        "scale": 130000,
        "density": 3.65
      },
      "fade": {
        "hazeDensityScale": 0.56,
        "horizonMeltStart": 67000,
        "horizonMeltEnd": 124000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": false,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0.00005,
      "maxDistance": 9600
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": -1.9126,
      "pitch": 0.1162,
      "fov": 62
    }
  },
  "thunderstorm": {
    "atmosphere": {
      "rayleigh": 1.9,
      "turbidity": 5.2,
      "mieDirectionalG": 0.72,
      "mieScatteringStrength": 0.12,
      "multipleScattering": 0.45,
      "skyMultipleScattering": 0.55,
      "exposure": 0.62,
      "huePreservation": 0,
      "groundAlbedo": [
        0.16,
        0.19,
        0.12
      ],
      "fogDensity": 1.15,
      "fogFarFadeStart": 26000,
      "fogFarFadeEnd": 62000
    },
    "sun": {
      "elevation": 42.4775350743713,
      "azimuth": -38,
      "intensity": 12,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.45208333333333334,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 45,
      "azimuth": -14.292522039455974,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 2400,
        "thickness": 5000,
        "density": 0.024,
        "coverage": 0.88,
        "horizonCoverageStart": 12000,
        "horizonCoverageRamp": 40000,
        "horizonCoverageAmount": 0.2,
        "edgeSoftness": 0.13,
        "edgeSoftnessFalloff": 1.5,
        "weatherScale": 20000,
        "spacing": 0,
        "baseScale": 7000,
        "erosionScaleBaseMultiplier": 0.13,
        "baseStrength": 0.75,
        "erosionStrengthBase": 0.3,
        "erosionStrengthPeak": 2.2,
        "erosionShape": 1,
        "baseWeatherStrength": 0.28,
        "baseWeatherHeightStart": 0,
        "baseWeatherHeightEnd": 0.45
      },
      "lighting": {
        "scatteringAlbedo": 0.75,
        "sunTintStrength": 1,
        "powderStrength": 0.3,
        "ambientIntensity": 0.26,
        "groundBounceAlbedo": [
          0.062,
          0.063,
          0.058
        ],
        "baseShadowStrength": 0.86,
        "baseShadowHeight": 0.35,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 60,
        "evolutionSpeed": 40,
        "skew": 1750
      },
      "cirrus": {
        "scale": 35000,
        "strength": 0
      },
      "haze": {
        "scale": 60000,
        "density": 0.7
      },
      "fade": {
        "hazeDensityScale": 0.55,
        "horizonMeltStart": 30000,
        "horizonMeltEnd": 75000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": false,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0,
      "maxDistance": 1500
    },
    "nightSky": {
      "intensity": 0
    },
    "camera": {
      "x": 0,
      "y": 500,
      "z": 0,
      "yaw": -0.6632,
      "pitch": 0.12,
      "fov": 62
    }
  },
  "stormyEvening": {
    "atmosphere": {
      "rayleigh": 0.16,
      "turbidity": 1,
      "mieDirectionalG": 0.8,
      "mieScatteringStrength": 0.19,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 1.02,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        0.23,
        0.23,
        0.23
      ],
      "fogDensity": 1.25,
      "fogFarFadeStart": 9100,
      "fogFarFadeEnd": 12600
    },
    "sun": {
      "elevation": -10.54529058949954,
      "azimuth": -125.38523334693292,
      "intensity": 0.5,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.7916666666666666,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 45,
      "azimuth": 133.88618353145802,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 1200,
        "thickness": 4000,
        "density": 0.06,
        "coverage": 0.46,
        "horizonCoverageStart": 10000,
        "horizonCoverageRamp": 39100,
        "horizonCoverageAmount": 0,
        "edgeSoftness": 0.165,
        "edgeSoftnessFalloff": 2.1,
        "weatherScale": 37000,
        "spacing": 0,
        "baseScale": 15000,
        "erosionScaleBaseMultiplier": 0.15,
        "baseStrength": 1.72,
        "erosionStrengthBase": 4.91,
        "erosionStrengthPeak": 1.95,
        "erosionShape": 0,
        "baseWeatherStrength": 0.8,
        "baseWeatherHeightStart": 0,
        "baseWeatherHeightEnd": 0.5
      },
      "lighting": {
        "scatteringAlbedo": 1,
        "sunTintStrength": 1,
        "powderStrength": 0.52,
        "ambientIntensity": 0.01,
        "groundBounceAlbedo": [
          0.04817182422013895,
          0.061246054224174035,
          0.09305896283800832
        ],
        "baseShadowStrength": 1,
        "baseShadowHeight": 0.38,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 89,
        "evolutionSpeed": 16,
        "skew": 0
      },
      "cirrus": {
        "scale": 35000,
        "strength": 0
      },
      "haze": {
        "scale": 40000,
        "density": 0.05
      },
      "fade": {
        "hazeDensityScale": 0.62,
        "horizonMeltStart": 30000,
        "horizonMeltEnd": 60000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0,
      "maxDistance": 1500
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": 1.215,
      "pitch": 0.4237,
      "fov": 62
    }
  },
  "moonlitNight": {
    "atmosphere": {
      "rayleigh": 0.1,
      "turbidity": 2.8,
      "mieDirectionalG": 0.8,
      "mieScatteringStrength": 0.22,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 1,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        0.28,
        0.28,
        0.28
      ],
      "fogDensity": 1.75,
      "fogFarFadeStart": 23500,
      "fogFarFadeEnd": 66500
    },
    "sun": {
      "elevation": -20.280802489637423,
      "azimuth": 68.31334296674532,
      "intensity": 0.5,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0005
    },
    "time": {
      "time": 0.8315375232342008,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 45,
      "azimuth": -43.37331406650935,
      "moon": {
        "nightGain": 6,
        "phase": 0.22,
        "intensity": 1,
        "angularSize": 0.0002193165251545004,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0,
        "discBrightness": 9
      }
    },
    "cloud": {
      "shape": {
        "altitude": 3000,
        "thickness": 3300,
        "density": 0.019,
        "coverage": 0.42,
        "horizonCoverageStart": 30000,
        "horizonCoverageRamp": 28000,
        "horizonCoverageAmount": 0,
        "edgeSoftness": 0.165,
        "edgeSoftnessFalloff": 1,
        "weatherScale": 30000,
        "spacing": 0,
        "baseScale": 13250,
        "erosionScaleBaseMultiplier": 0.13,
        "baseStrength": 0.71,
        "erosionStrengthBase": 0.02,
        "erosionStrengthPeak": 2.94,
        "erosionShape": 1,
        "baseWeatherStrength": 1,
        "baseWeatherHeightStart": 0.03,
        "baseWeatherHeightEnd": 0.215
      },
      "lighting": {
        "scatteringAlbedo": 0.81,
        "sunTintStrength": 1,
        "powderStrength": 0,
        "ambientIntensity": 0,
        "groundBounceAlbedo": [
          0.002428215868235294,
          0.002428215868235294,
          0.002428215868235294
        ],
        "baseShadowStrength": 0,
        "baseShadowHeight": 0.05,
        "moonGain": 0.35
      },
      "wind": {
        "heading": 181,
        "speed": 89,
        "evolutionSpeed": 16,
        "skew": 1700
      },
      "cirrus": {
        "scale": 71000,
        "strength": 0.01
      },
      "haze": {
        "scale": 40000,
        "density": 0
      },
      "fade": {
        "hazeDensityScale": 1,
        "horizonMeltStart": 136000,
        "horizonMeltEnd": 127000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.05,
      "strength": 0.28,
      "sharpness": 10.3,
      "extinction": 0.00015,
      "maxDistance": 20000
    },
    "nightSky": {
      "intensity": 0
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": -1.7909,
      "pitch": 0.4071,
      "fov": 62
    }
  },
  "fluffy": {
    "atmosphere": {
      "rayleigh": 0.99,
      "turbidity": 2,
      "mieDirectionalG": 0.7,
      "mieScatteringStrength": 0.15,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 0.59,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        1,
        1,
        1
      ],
      "fogDensity": 5,
      "fogFarFadeStart": 5000,
      "fogFarFadeEnd": 12600
    },
    "sun": {
      "elevation": 49.00000000000001,
      "azimuth": 156.42328183418,
      "intensity": 7.7,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.5,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 40.99999999999999,
      "azimuth": 156.4232830415982,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 3000,
        "thickness": 500,
        "density": 0.002,
        "coverage": 0.47,
        "horizonCoverageStart": 20000,
        "horizonCoverageRamp": 31100,
        "horizonCoverageAmount": 0,
        "edgeSoftness": 0.325,
        "edgeSoftnessFalloff": 1,
        "weatherScale": 26000,
        "spacing": 0,
        "baseScale": 10000,
        "erosionScaleBaseMultiplier": 0.22,
        "baseStrength": 0.78,
        "erosionStrengthBase": 2.99,
        "erosionStrengthPeak": 3.75,
        "erosionShape": 1,
        "baseWeatherStrength": 0,
        "baseWeatherHeightStart": 0.05,
        "baseWeatherHeightEnd": 0.1
      },
      "lighting": {
        "scatteringAlbedo": 1,
        "sunTintStrength": 1,
        "powderStrength": 0,
        "ambientIntensity": 0.98,
        "groundBounceAlbedo": [
          0.18,
          0.17,
          0.15
        ],
        "baseShadowStrength": 0.08,
        "baseShadowHeight": 0.6,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 86,
        "evolutionSpeed": 26.8,
        "skew": 1700
      },
      "cirrus": {
        "scale": 70000,
        "strength": 0.02
      },
      "haze": {
        "scale": 130000,
        "density": 0.2
      },
      "fade": {
        "hazeDensityScale": 2.15,
        "horizonMeltStart": 30000,
        "horizonMeltEnd": 65000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0.00005,
      "maxDistance": 9600
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": 2.7301,
      "pitch": 0.8052,
      "fov": 62
    }
  },
  "hazy": {
    "atmosphere": {
      "rayleigh": 0.99,
      "turbidity": 2,
      "mieDirectionalG": 0.7,
      "mieScatteringStrength": 0.15,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 0.59,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        1,
        1,
        1
      ],
      "fogDensity": 5,
      "fogFarFadeStart": 5000,
      "fogFarFadeEnd": 12600
    },
    "sun": {
      "elevation": 49.00000000000001,
      "azimuth": 156.42328183418,
      "intensity": 7.7,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.5,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 40.99999999999999,
      "azimuth": 156.4232830415982,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 3000,
        "thickness": 500,
        "density": 0.002,
        "coverage": 0.54,
        "horizonCoverageStart": 20000,
        "horizonCoverageRamp": 31100,
        "horizonCoverageAmount": 0,
        "edgeSoftness": 0.325,
        "edgeSoftnessFalloff": 1,
        "weatherScale": 26000,
        "spacing": 0,
        "baseScale": 10000,
        "erosionScaleBaseMultiplier": 0.22,
        "baseStrength": 0.78,
        "erosionStrengthBase": 2.99,
        "erosionStrengthPeak": 3.75,
        "erosionShape": 1,
        "baseWeatherStrength": 0,
        "baseWeatherHeightStart": 0.05,
        "baseWeatherHeightEnd": 0.1
      },
      "lighting": {
        "scatteringAlbedo": 1,
        "sunTintStrength": 1,
        "powderStrength": 0,
        "ambientIntensity": 0.98,
        "groundBounceAlbedo": [
          0.18,
          0.17,
          0.15
        ],
        "baseShadowStrength": 0.08,
        "baseShadowHeight": 0.6,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 86,
        "evolutionSpeed": 26.8,
        "skew": 1700
      },
      "cirrus": {
        "scale": 70000,
        "strength": 0.02
      },
      "haze": {
        "scale": 130000,
        "density": 0.2
      },
      "fade": {
        "hazeDensityScale": 2.15,
        "horizonMeltStart": 30000,
        "horizonMeltEnd": 65000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0.00005,
      "maxDistance": 9600
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": 2.7301,
      "pitch": 0.8052,
      "fov": 62
    }
  },
  "pixar": {
    "atmosphere": {
      "rayleigh": 1.32,
      "turbidity": 1.4,
      "mieDirectionalG": 0.8,
      "mieScatteringStrength": 0.19,
      "multipleScattering": 0.99,
      "skyMultipleScattering": 1.02,
      "exposure": 1,
      "huePreservation": 0,
      "groundAlbedo": [
        0.23,
        0.23,
        0.23
      ],
      "fogDensity": 1.25,
      "fogFarFadeStart": 9100,
      "fogFarFadeEnd": 12600
    },
    "sun": {
      "elevation": 74,
      "azimuth": -125.38523334693292,
      "intensity": 7.81,
      "color": [
        1,
        0.95,
        0.85
      ],
      "discSize": 0.0004
    },
    "time": {
      "time": 0.5,
      "autoAdvanceSecondsPerDay": 0,
      "latitude": 16,
      "azimuth": -125.38523334693292,
      "moon": {
        "nightGain": 6,
        "phase": 0.2,
        "intensity": 1.0001,
        "angularSize": 0.0005,
        "color": [
          0.7011018919268015,
          0.783537791521566,
          0.9473065367320066
        ],
        "ambient": 0.015,
        "discBrightness": 4
      }
    },
    "cloud": {
      "shape": {
        "altitude": 1800,
        "thickness": 5700,
        "density": 0.05,
        "coverage": 0.7230769230769231,
        "horizonCoverageStart": 10000,
        "horizonCoverageRamp": 39100,
        "horizonCoverageAmount": 0,
        "edgeSoftness": 0.195,
        "edgeSoftnessFalloff": 2.1,
        "weatherScale": 37000,
        "spacing": 0,
        "baseScale": 15000,
        "erosionScaleBaseMultiplier": 0.15,
        "baseStrength": 1.72,
        "erosionStrengthBase": 4.91,
        "erosionStrengthPeak": 1.95,
        "erosionShape": 0,
        "baseWeatherStrength": 0.8,
        "baseWeatherHeightStart": 0,
        "baseWeatherHeightEnd": 0.5
      },
      "lighting": {
        "scatteringAlbedo": 1,
        "sunTintStrength": 1,
        "powderStrength": 0.52,
        "ambientIntensity": 1.16,
        "groundBounceAlbedo": [
          0.04817182422013895,
          0.061246054224174035,
          0.09305896283800832
        ],
        "baseShadowStrength": 1,
        "baseShadowHeight": 0.38,
        "moonGain": 0.65
      },
      "wind": {
        "heading": 181,
        "speed": 89,
        "evolutionSpeed": 60.8,
        "skew": 0
      },
      "cirrus": {
        "scale": 35000,
        "strength": 0
      },
      "haze": {
        "scale": 40000,
        "density": 0.05
      },
      "fade": {
        "hazeDensityScale": 0.62,
        "horizonMeltStart": 30000,
        "horizonMeltEnd": 60000
      },
      "style": {
        "painterly": 0,
        "painterlySteps": 4,
        "painterlyEdge": 0.12,
        "painterlySaturation": 0.5
      }
    },
    "noise": {
      "weather": {
        "resolution": 1024,
        "profile": {
          "mainMass": {
            "frequency": 4,
            "octaves": 5,
            "seed": 0,
            "amplitude": 1.32
          },
          "detail": {
            "frequency": 6,
            "octaves": 6,
            "seed": 1,
            "strength": 0.13
          },
          "coverage": 0.26,
          "precipitation": {
            "frequency": 1,
            "octaves": 1,
            "seed": 3
          }
        }
      }
    },
    "godRays": {
      "enabled": true,
      "moonGodRayScale": 0.26,
      "strength": 0.67,
      "sharpness": 9.2,
      "extinction": 0,
      "maxDistance": 1500
    },
    "nightSky": {
      "intensity": 0.3
    },
    "camera": {
      "x": 0,
      "y": 320,
      "z": 0,
      "yaw": -2.1884,
      "pitch": 1.2415,
      "fov": 62
    }
  }
};
