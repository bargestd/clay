// The minimap's colours (src/ui/minimap.ts): a scheme for the day and one for the night, swapped when the sky turns.
// Four of each to choose from; `?mmday=` and `?mmnight=` try another by name.

export interface MinimapScheme {
  name: string;
  /** the ground classes' colours (pipeline ground.py: laterite, earth, grass, leaves, sparse, sand, mud, rock,
   *  concrete, water), r, g, b each */
  land: number[];
  /** what built-over ground goes to, and what lies off the map (r, g, b) */
  built: number[];
  void: number[];
  /** a colour a line group (wasm/accra-map G_*): streams, rivers, runways, paths, service roads, residential, railways,
   *  tertiary, primary and secondary, motorway and trunk */
  lines: string[];
  rim: string;
  badge: string;
  badgeText: string;
  arrow: string;
  arrowEdge: string;
}

export const DAY: Record<string, MinimapScheme> = {
  /** dark slate, light grey roads, gold motorways: the first look */
  slate: {
    name: 'Slate',
    land: [70, 73, 72, 69, 72, 71, 62, 76, 62, 57, 71, 58, 71, 76, 66, 114, 109, 90, 67, 69, 64, 80, 80, 80, 86, 88, 91, 44, 78, 106],
    built: [90, 93, 97], void: [36, 40, 44],
    lines: ['#3b6283', '#3b6283', '#7b7e83', '#9da1a5', '#a9adb1', '#b9bdc1', '#2a2d31', '#cdd0d3', '#e3e5e7', '#efcb78'],
    rim: 'rgba(10,12,14,0.72)', badge: '#101214', badgeText: '#ffffff', arrow: '#ffffff', arrowEdge: 'rgba(0,0,0,0.8)',
  },
  /** a printed street atlas: cream ground, white roads, yellow and orange main roads, pale blue water */
  paper: {
    name: 'Paper',
    land: [226, 219, 204, 224, 218, 205, 205, 224, 190, 190, 215, 175, 215, 222, 196, 240, 228, 190, 214, 206, 190, 212, 210, 206, 218, 218, 220, 160, 200, 230],
    built: [206, 200, 191], void: [196, 200, 204],
    lines: ['#86b6dc', '#86b6dc', '#b4b4b8', '#ffffff', '#fbfbfb', '#ffffff', '#7e7e84', '#fffbe8', '#ffe08a', '#f5a65b'],
    rim: 'rgba(56,58,62,0.78)', badge: '#2c2f33', badgeText: '#ffffff', arrow: '#2b2f36', arrowEdge: '#ffffff',
  },
  /** Accra's red earth: laterite browns, cream roads, amber motorways */
  laterite: {
    name: 'Laterite',
    land: [120, 82, 62, 112, 84, 66, 92, 104, 66, 80, 96, 60, 118, 104, 74, 178, 154, 112, 98, 80, 64, 116, 104, 96, 128, 120, 112, 52, 98, 120],
    built: [142, 116, 98], void: [70, 52, 42],
    lines: ['#4f8fae', '#4f8fae', '#9a8c80', '#e8d9c2', '#e0cfb5', '#efe2cc', '#3b2c24', '#f6ead6', '#ffe2a8', '#ffb347'],
    rim: 'rgba(40,24,16,0.75)', badge: '#3b2418', badgeText: '#ffffff', arrow: '#ffffff', arrowEdge: 'rgba(40,20,10,0.85)',
  },
  /** cool greens and teal water, near-white roads, warm yellow motorways */
  verdant: {
    name: 'Verdant',
    land: [78, 92, 74, 76, 90, 74, 70, 104, 66, 58, 92, 58, 86, 102, 72, 150, 146, 112, 72, 84, 68, 96, 102, 98, 104, 110, 110, 38, 92, 118],
    built: [112, 120, 118], void: [40, 52, 48],
    lines: ['#5aa6c8', '#5aa6c8', '#8c9692', '#d9e2dc', '#cfd9d3', '#e1e9e4', '#22302b', '#eef4f0', '#fff3c4', '#ffd166'],
    rim: 'rgba(12,24,20,0.75)', badge: '#0f1d18', badgeText: '#ffffff', arrow: '#ffffff', arrowEdge: 'rgba(0,0,0,0.8)',
  },
};

export const NIGHT: Record<string, MinimapScheme> = {
  /** deep navy, blue-grey roads, gold motorways */
  midnight: {
    name: 'Midnight',
    land: [24, 27, 34, 24, 27, 34, 21, 31, 30, 19, 29, 28, 24, 30, 32, 40, 40, 42, 22, 25, 30, 30, 33, 38, 32, 35, 41, 16, 44, 78],
    built: [38, 44, 56], void: [10, 12, 18],
    lines: ['#1f4f78', '#1f4f78', '#3b4252', '#4a5568', '#4f5b6e', '#63718a', '#0a0c12', '#8191ab', '#b3c2d9', '#e0a84a'],
    rim: 'rgba(0,0,0,0.75)', badge: '#05070b', badgeText: '#ffffff', arrow: '#ffffff', arrowEdge: 'rgba(0,0,0,0.85)',
  },
  /** the street lights' amber on black */
  sodium: {
    name: 'Sodium',
    land: [26, 22, 19, 26, 22, 19, 22, 25, 19, 20, 23, 17, 26, 25, 20, 44, 38, 28, 24, 21, 18, 32, 29, 26, 36, 32, 28, 18, 42, 62],
    built: [46, 38, 30], void: [12, 10, 8],
    lines: ['#1e3a4c', '#1e3a4c', '#4a3f33', '#5c4528', '#6e5230', '#8a6534', '#0d0b09', '#b5813c', '#e0a84a', '#ffc766'],
    rim: 'rgba(0,0,0,0.75)', badge: '#120d08', badgeText: '#ffc766', arrow: '#ffffff', arrowEdge: 'rgba(0,0,0,0.85)',
  },
  /** violet-black, cyan roads, pink motorways */
  neon: {
    name: 'Neon',
    land: [18, 16, 28, 18, 16, 28, 14, 20, 26, 12, 18, 24, 18, 16, 28, 34, 28, 40, 18, 16, 28, 24, 22, 34, 28, 26, 40, 22, 26, 92],
    built: [34, 28, 54], void: [8, 6, 14],
    lines: ['#1b3f8f', '#2350b8', '#3a3354', '#3a3a6a', '#2a7f92', '#2fb8c9', '#0b0a12', '#5fe0ee', '#a6f4ff', '#ff4fa3'],
    rim: 'rgba(255,79,163,0.7)', badge: '#1a0f2a', badgeText: '#a6f4ff', arrow: '#ffffff', arrowEdge: '#ff4fa3',
  },
  /** a blueprint: navy ground, pale blue linework, yellow motorways */
  blueprint: {
    name: 'Blueprint',
    land: [14, 40, 66, 14, 40, 66, 14, 46, 62, 12, 44, 60, 14, 40, 66, 30, 58, 80, 14, 40, 66, 22, 48, 72, 24, 52, 78, 4, 14, 30],
    built: [22, 56, 88], void: [8, 24, 40],
    lines: ['#3d7fb8', '#4a90c8', '#3a6690', '#5d8fbf', '#6f9fcc', '#8db9e0', '#0a1c30', '#b4d4f0', '#e3f1ff', '#ffd27a'],
    rim: 'rgba(180,215,245,0.6)', badge: '#0a1c30', badgeText: '#e3f1ff', arrow: '#ffffff', arrowEdge: '#0a1c30',
  },
};

/** the schemes in use, until a URL asks for others (Kobina's picks, 30 Oct 2026) */
export const DAY_SCHEME = 'verdant';
export const NIGHT_SCHEME = 'neon';
