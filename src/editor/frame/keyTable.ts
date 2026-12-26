// Every action with a key, beside the city's tools (those are ./tools.ts and ../toolKeys.ts): what it is called, the key it
// came with and, where Blender's set has another, that. Shown and changed in Settings (./Keymap.tsx), read by ./keys.ts.

export type DocScope = 'model' | 'vehicle' | 'person' | 'blocks' | 'graph';
export interface Action {
  id: string; name: string; group: string;
  /** the key it came with ('' for none) */
  k: string;
  /** Blender's, where it is another ('': Blender's set gives its key to something else) */
  b?: string;
  icon?: string;
  /** (of the everywhere ones) the other editors answer to it themselves */
  inDocs?: boolean;
}
const act = (group: string, rows: [id: string, name: string, k: string, b?: string, icon?: string][]): Action[] => rows.map(([id, name, k, b, icon]) => ({ id, name, group, k, b, icon }));

export const EVERYWHERE: Action[] = [
  ...act('Work', [['save', 'Save', '⌘S'], ['undo', 'Undo', '⌘Z'], ['redo', 'Redo', '⇧⌘Z'], ['duplicate', 'Duplicate', '⌘D'], ['delete', 'Delete', 'Del']]).map((a) => ({ ...a, inDocs: true })),
  ...act('Getting about', [['list', 'Show or hide the list', '⌘\\'], ['settings', 'Settings', '⌘,']]),
];
export const CITY_ACTIONS: Action[] = [
  ...act('Getting about', [['find', 'Find any tool', '⌘K'], ['assets', 'Assets', ''], ['sounds', 'Sounds', '']]),
  ...act('City', [['soundview', 'Show sound', '⇧L'], ['blocks', 'City blocks', 'G', '⇧G'], ['isolate', 'Isolate the picked blocks', 'I'], ['smaller', 'Smaller brush', '['], ['bigger', 'Bigger brush', ']']]),
  ...act('Camera', [['orbit', 'Orbit', 'O', undefined, 'orbit'], ['pan', 'Pan', 'H', undefined, 'pan'], ['fly', 'Fly', '', undefined, 'fly']]),
];
/** Blender's keys for the city's tools */
export const CITY_BLENDER: Record<string, string> = { 'tool:move': 'G' };

export const DOC_ACTIONS: Record<DocScope, Action[]> = {
  model: [
    ...act('Tools', [['select', 'Select', 'V', undefined, 'select'], ['move', 'Move', 'M', 'G', 'move'], ['rotate', 'Turn', 'R', 'R', 'rotate'], ['scale', 'Stretch', 'S', 'S', 'scale'], ['distort', 'Distort, then Skew', 'D'],
      ['vsel', 'Select vertices and edges', 'A', '', 'model.vsel'], ['line', 'Line', 'L', '', 'model.line'], ['rect', 'Rectangle', '⇧R', undefined, 'model.rect'], ['circle', 'Ellipse', 'C', undefined, 'model.circle'],
      ['poly', 'Polygon', 'N', undefined, 'model.poly'], ['arc', 'Arc', '⇧A', undefined, 'model.arc'], ['spline', 'Spline', '⇧S', undefined, 'model.spline'], ['push', 'Push/Pull', 'P', '', 'model.push'],
      ['inset', 'Offset', 'I', 'I', 'model.inset'], ['follow', 'Follow Me', 'U', undefined, 'model.follow'], ['add', 'Add a shape', 'G', '', 'model.box'], ['sculpt', 'Sculpt', 'Q', undefined, 'model.sculpt'],
      ['paint', 'Paint', 'B', undefined, 'model.paint'], ['erase', 'Eraser', 'E', '', 'model.erase'], ['measure', 'Measure', 'T', undefined, 'model.measure'], ['slice', 'Slice', 'K', 'K', 'model.slice'],
      ['align', 'Align', 'J', undefined, 'model.align'], ['remesh', 'Remesh', 'Y', undefined, 'model.remesh']]),
    ...act('What a click takes', [['pick1', 'Object', '1', ''], ['pick2', 'Face', '2', ''], ['pick3', 'Triangle', '3', '3'], ['pick4', 'All that is joined', '4'], ['pick5', 'Material', '5'], ['pickflip', 'Objects or faces', '⇥', '⇥']]),
    ...act('Selection', [['all', 'Select all', '⌘A', 'A'], ['none', 'Select none', '⌥A', '⌥A'], ['invert', 'Invert', '⌘I', '⌘I'], ['linked', 'All that is joined to it', '⌘L', '⌘L'], ['linkedAt', 'All that is joined under the pointer', '⌥L', 'L'],
      ['grow', 'Grow', '⌘=', '⌘='], ['shrink', 'Shrink', '⌘−', '⌘−']]),
    ...act('Changing it', [['group', 'Group', '⌘G'], ['ungroup', 'Ungroup', '⌘U'], ['separate', 'Make it an object of its own', '⇧⌘G', 'P'], ['join', 'Join into one object', '⌘J', '⌘J'], ['bevel', 'Round the edges', '⌘B'],
      ['extrude', 'Extrude', '⌥E', 'E'], ['fill', 'Fill', '⌥F', 'F'], ['merge', 'Merge at the middle', '⌥M', 'M'], ['mergeNear', 'Merge what is within 1 mm', '⌥⇧M', '⌥M'], ['fatten', 'Shrink or fatten', '⌥S', '⌥S'],
      ['mirror', 'Mirror', '⌘M', '⌘M'], ['prop', 'Proportional editing', '⇧O', 'O']]),
    ...act('Seeing it', [['frame', 'Frame the selection', 'F', '', 'model.frame'], ['home', 'The whole model', '0', undefined, 'model.home'], ['alone', 'Show it alone', '/'], ['hide', 'Hide', '⌥H', 'H'], ['hideOthers', 'Hide the others', '⌥⇧H', '⇧H'],
      ['lock', 'Lock or unlock', '⇧⌘L'], ['through', 'See through', 'X', ''], ['wire', 'Edges', 'W']]),
    ...act('Camera', [['orbit', 'Orbit', 'O', '', 'orbit'], ['pan', 'Pan', 'H', '', 'pan'], ['zoom', 'Zoom', 'Z', undefined, 'zoom']]),
  ],
  vehicle: [
    ...act('Tools', [['select', 'Select', 'V', undefined, 'select'], ['move', 'Move', 'M', 'G', 'move'], ['rotate', 'Turn', 'R', undefined, 'rotate'], ['scale', 'Stretch', 'S', undefined, 'scale'], ['vsel', 'Select vertices and edges', 'A', '⇥', 'car.vsel'],
      ['line', 'Line', 'L', undefined, 'car.line'], ['rect', 'Rectangle', '⇧R', undefined, 'car.rect'], ['circle', 'Circle', 'C', undefined, 'car.circle'], ['poly', 'Polygon', 'N', undefined, 'car.poly'], ['push', 'Push/Pull', 'P', 'E', 'car.push'],
      ['paint', 'Paint Part', 'B', undefined, 'paint'], ['erase', 'Erase Part', 'E', '', 'car.erase'], ['outline', 'Panel Outline', 'K', undefined, 'car.outline'], ['grip', 'Hands', 'G', '', 'car.grip']]),
    ...act('What a click takes', [['pick1', 'Triangle', '1'], ['pick2', 'Piece', '2'], ['pick3', 'Part', '3'], ['pick4', 'Wheel', '4']]),
    ...act('Selection', [['all', 'Select all', '⌘A'], ['group', 'Group as a piece', '⌘G'], ['ungroup', 'Ungroup', '⇧⌘G']]),
    ...act('Seeing it', [['frame', 'Frame the vehicle', 'F', undefined, 'model.frame'], ['through', 'See through', 'X'], ['before', 'The vehicle before', '←'], ['next', 'The next vehicle', '→']]),
    ...act('Camera', [['orbit', 'Orbit', 'O', undefined, 'orbit'], ['pan', 'Pan', 'H', undefined, 'pan']]),
  ],
  person: [
    ...act('Tools', [['parameters', 'Parameters', 'P', undefined, 'chm.parameters'], ['measurements', 'Measurements', 'M', undefined, 'chm.measurements'], ['transform', 'Transform the head', 'T'], ['sculpt', 'Sculpt the head', 'S'], ['expr', 'Expressions', 'E'],
      ['skin', 'Skin', 'K'], ['eyes', 'Eyes', 'Y'], ['hair', 'Hair', 'G'], ['bodyHair', 'Body hair', 'B'], ['wardrobe', 'Wardrobe', 'C'], ['rig', 'Rig', 'R'], ['pose', 'Pose', 'J'], ['anim', 'Animation', 'A'], ['levels', 'Levels', 'V'],
      ['nextTool', 'The next tool', '⇥'], ['prevTool', 'The tool before', '⇧⇥']]),
    ...act('While shaping', [['symmetry', 'Both sides of the head', 'X'], ['dots', 'Dots on the head', 'D'], ['idle', 'Idle face', 'I'], ['play', 'Play or stop', 'Space'], ['light', 'Turn the light, while held', 'L']]),
    ...act('Seeing it', [['face', 'Face', '1'], ['body', 'Body', '2'], ['far', 'Far', '3'], ['hands', 'Hands', '4'], ['feet', 'Feet', '5'], ['frame', 'Frame the body again', 'F', undefined, 'chm.frame'], ['home', 'The body from the front', 'Home', undefined, 'chm.home'],
      ['wire', 'Edges', 'W'], ['before', 'The character before', '←'], ['next', 'The next character', '→'], ['saveAs', 'Save as', '⇧⌘S']]),
    ...act('Camera', [['orbit', 'Orbit', 'O', undefined, 'orbit'], ['pan', 'Pan', 'H', undefined, 'pan']]),
  ],
  blocks: act('City blocks', [['isolate', 'Isolate and edit', 'I', undefined, 'isolate'], ['in', 'Zoom in', '+', undefined, 'bm.zoomIn'], ['out', 'Zoom out', '−', undefined, 'bm.zoomOut'], ['close', 'Close', 'G', '⇧G']]),
  graph: [
    ...act('Nodes', [['add', 'Add a node', 'A', undefined, 'plus'], ['note', 'Comment box', 'C', undefined, 'gx.note'], ['all', 'Select all', '⌘A'], ['copy', 'Copy', '⌘C'], ['cut', 'Cut', '⌘X'], ['paste', 'Paste', '⌘V']]),
    ...act('Seeing it', [['fit', 'Fit', 'F']]),
  ],
};

/** keys that stay as they are: [what, the keys] */
export const FIXED: Record<'all' | 'world' | DocScope, [string, string[]][]> = {
  all: [['Let go of everything', ['Esc']]],
  world: [['Fly forward, back, left, right', ['W', 'X', 'A', 'D']], ['Fly up, down', ['Space', 'Q']], ['Fly to a place', ['/']], ['Join the picked nodes', ['J']], ['Break a line at the picked nodes', ['⌘K']],
    ['Zoom in, out, all', ['⌘+', '⌘−', '⌘0']], ['Frame what is picked', ['⇧⌘0']], ['Night or day', ['N']], ['Open or close Clay', ['T']]],
  model: [['Lock an axis', ['⌥X', '⌥Y', '⌥Z']], ['A brush: Shift and its letter', []], ['Help', ['?']]],
  vehicle: [['Help', ['?']]], person: [['Help', ['?']]], blocks: [], graph: [],
};
