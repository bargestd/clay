// The game's physics playgrounds, one subject a page (Kobina, 27 Oct 2026: "I want to test things in isolation; so maybe
// I chose what I want to test and tune then I see things related to that only not everything mixed up. add different
// pages"): what each page tests, the part of the test ground it stands on, where the camera starts, the physics
// numbers it tunes (wasm/accra-phys tune.rs, by key, grouped as the subject thinks of them) and the events its log
// keeps. The hub (/playground.html) lists them; each page is /playground/<id>.html, all on the dev server only.

export type SubjectId = 'drive' | 'foot' | 'stamina' | 'cloth' | 'ragdoll' | 'crash' | 'rage' | 'moves' | 'hands' | 'camera';

export interface Subject {
  id: SubjectId;
  title: string;
  /** one line: what the page is for */
  blurb: string;
  /** what can be tried there, for the hub's card */
  tests: string[];
  /** the test ground's kerb course and ramps, the moves page's course (the road and the grass are always there) */
  arena: { kerbs: boolean; ramps: boolean; course?: boolean };
  /** the player at the start: on foot at (x, z) facing `heading` (degrees clockwise from north); in a car when `car`;
   *  the game's camera following them or not */
  start: { x: number; z: number; heading: number; car?: boolean; follow: boolean };
  /** what the page's own camera looks at to begin with (x, z) and which way (degrees): the scenes stand where it
   *  looks, along its way, so on the pages that stage scenes the player stands well clear of it */
  look: { x: number; z: number; heading: number };
  /** the numbers it tunes, by tune.rs key, in groups */
  tunes: { title: string; keys: string[] }[];
  /** what of them starts at another value on this page */
  starts?: Record<string, number>;
  /** the events the log keeps (src/workers/game.worker.ts EV_NAMES) */
  events: string[];
  /** the player drawn as the main character (src/npc/hero.ts, at the preset's level) and not the street's man, and
   *  tiring and sweating as he goes (wasm/accra-phys stamina.rs): the pages about him */
  hero?: boolean;
  /** he does not tire (a page of moves, not of what they take out of him) */
  fresh?: boolean;
}

export const SUBJECTS: Subject[] = [
  {
    id: 'drive',
    title: 'Driving',
    blurb: 'A car of the game\'s on the test ground with you at the wheel: its engine, brakes, tyres, steering, suspension and drift.',
    tests: ['0 to 100 km/h, top speed', 'Stopping distance and g', 'Drifts, kerbs and ramps'],
    arena: { kerbs: true, ramps: true },
    start: { x: -150, z: 2.5, heading: 90, car: true, follow: true },
    look: { x: -140, z: 2.5, heading: 90 },
    tunes: [
      { title: 'Engine and brakes', keys: ['veh.power', 'veh.throttleOn', 'veh.throttleOff', 'veh.shiftDip', 'veh.stopTime', 'veh.brakeBite', 'veh.brakeCurve', 'veh.brakeG', 'veh.brakeGrip', 'veh.brakeOn', 'veh.brakeOff', 'veh.coast', 'veh.coastRevs'] },
      { title: 'Traction and ABS', keys: ['veh.traction', 'veh.abs', 'veh.skidSlip'] },
      { title: 'Rolling and the air', keys: ['veh.roll', 'veh.drag'] },
      { title: 'Tyres and steering', keys: ['veh.grip', 'veh.steerRate', 'veh.steerLock'] },
      { title: 'Suspension', keys: ['veh.suspHz', 'veh.suspDamp', 'veh.antiRoll'] },
      { title: 'Drift', keys: ['veh.driftOn', 'veh.driftKey', 'veh.driftSpeed', 'veh.driftBrake', 'veh.driftGrip'] },
      { title: 'Body and world', keys: ['veh.mass', 'world.gravity'] },
      { title: 'Getting in and out', keys: ['veh.boardClips', 'veh.boardRate'] },
    ],
    events: ['vehicleHit', 'vehicleEntered', 'vehicleLeft'],
  },
  {
    id: 'camera',
    title: 'Camera shake',
    blurb: 'What shakes the picture and the gamepad: a wall at speed, a drop, a blast, a hard landing; and areas that set the camera.',
    tests: ['A car into a wall, off a ramp, dropped', 'Blasts near and far', 'An area that stands the camera, one that pulls it back'],
    arena: { kerbs: true, ramps: true },
    start: { x: -150, z: 2.5, heading: 90, car: true, follow: true },
    look: { x: -140, z: 2.5, heading: 90 },
    tunes: [{ title: 'Body and world', keys: ['veh.suspHz', 'veh.suspDamp', 'world.gravity', 'foot.jumpV', 'foot.hardLand'] }],
    events: ['vehicleHit', 'personDown'],
  },
  {
    id: 'foot',
    title: 'On foot',
    blurb: 'You on foot at the kerb course and the ramps: paces, stepping up kerbs, how steep a slope can be climbed, jumps and landings.',
    tests: ['Kerbs of 10 to 30 cm', 'Ramps of 15 to 55 degrees', 'Walk, jog, run, crawl, jump'],
    arena: { kerbs: true, ramps: true },
    start: { x: -54, z: -2, heading: 0, follow: true },
    look: { x: -54, z: -6, heading: 0 },
    tunes: [
      { title: 'Paces', keys: ['foot.walk', 'foot.jog', 'foot.sprint', 'foot.crawlV', 'foot.scrambleV'] },
      { title: 'Kerbs and steps', keys: ['foot.stepOn', 'foot.step', 'foot.ik', 'foot.stepRise'] },
      { title: 'Slopes', keys: ['foot.climbMax', 'foot.slopeSlow', 'foot.scrambleOn', 'foot.scramble'] },
      { title: 'Jumps and landings', keys: ['foot.jumpV', 'foot.fallPose', 'foot.hardLand', 'world.gravity'] },
    ],
    events: [],
  },
  {
    id: 'moves',
    title: 'Crouch, jump, climb',
    blurb: 'The captured moves: crouching and squatting, old people walking slowly, with a stick or a walking frame, jumps and dives, vaults, walls and ladders, on a course of their own.',
    tests: ['Vaults of 43 to 98 cm, walls to 5 m, two ladders', 'Jumps forward, down off ledges, dives', 'Crouch, squat, old people, every clip by itself'],
    arena: { kerbs: false, ramps: false, course: true },
    start: { x: -40, z: -10, heading: 0, follow: true },
    look: { x: -30, z: -8, heading: 0 },
    tunes: [
      { title: 'Paces', keys: ['foot.walk', 'foot.jog', 'foot.sprint'] },
      { title: 'Jumps and landings', keys: ['foot.hardLand', 'world.gravity'] },
      { title: 'Climbing', keys: ['foot.climbWall'] },
    ],
    // (its course has a wall of 5 m: the game's people stop at 3.5)
    starts: { 'foot.climbWall': 6.5 },
    events: ['personDown', 'personUp'],
    hero: true, fresh: true,
  },
  {
    id: 'hands',
    title: 'In the hands',
    blurb: 'What you hold and what you do with it: a phone looked at, pressed or at the ear, in either hand or both; fists, kicks, guard and dodges; a length of wood, a baton, a handgun and a rifle. Someone to spar with, people and a wall to shoot at.',
    tests: ['The phone, eight ways, walking or standing', 'Five strikes, three kicks, guard, duck, dodge', 'Wood and baton: swings and guard', 'Handgun and rifle: carry, aim, shoot, load'],
    arena: { kerbs: false, ramps: false },
    start: { x: -40, z: 30, heading: 0, follow: false },
    look: { x: -40, z: 30, heading: 0 },
    tunes: [{ title: 'Paces', keys: ['foot.walk', 'foot.jog', 'foot.sprint'] }],
    events: ['personDown', 'personUp', 'personKilled'],
    hero: true, fresh: true,
  },
  {
    id: 'stamina',
    title: 'Tiring and sweat',
    blurb: 'The main character on the long straight: jogging and running spend his energy, tired he slows to a jog and then a walk, walking gives some of it back, and his sweat wets his top.',
    tests: ['Walk (Ctrl or ⌘), jog, run (Shift)', 'How far a run and a jog last, what a walk gives back', 'Sweat on his skin, his top wet in patches'],
    arena: { kerbs: false, ramps: true },
    start: { x: -150, z: 2.5, heading: 90, follow: true },
    look: { x: -140, z: 2.5, heading: 90 },
    tunes: [
      { title: 'Paces', keys: ['foot.walk', 'foot.jog', 'foot.sprint'] },
      { title: 'Tiring', keys: ['stam.on', 'stam.runFor', 'stam.jogFor', 'stam.runNeeds', 'stam.back', 'stam.slope'] },
      { title: 'Getting it back', keys: ['stam.walkBack', 'stam.standBack', 'stam.tire', 'stam.tiredMax', 'stam.restFor'] },
      { title: 'Out of breath', keys: ['stam.pant'] },
      { title: 'Sweat', keys: ['sweat.on', 'sweat.for', 'sweat.dry', 'sweat.wetFrom', 'sweat.soak', 'sweat.clothDry'] },
      { title: 'For a test', keys: ['stam.rate'] },
    ],
    events: [],
    hero: true,
  },
  {
    id: 'cloth',
    title: 'Clothes in the wind',
    blurb: 'The main character\'s shirt, sleeves and trouser legs in the wind he feels: the wind over the ground less his own speed, so a run presses his front and flaps his back.',
    tests: ['A wind of any strength from any side', 'Standing, walking, jogging, running', 'How far the cloth billows, ripples and trails'],
    arena: { kerbs: false, ramps: false },
    start: { x: -150, z: 2.5, heading: 90, follow: true },
    look: { x: -140, z: 2.5, heading: 90 },
    tunes: [
      { title: 'Paces', keys: ['foot.walk', 'foot.jog', 'foot.sprint'] },
    ],
    events: [],
    hero: true,
  },
  {
    id: 'ragdoll',
    title: 'Knocked down',
    blurb: 'Someone shoved, dropped or hit by a car: the active ragdoll\'s struck, falling, down and limp phases, then the get-up.',
    tests: ['A shove at the chest', 'A drop from a height', 'A car at a speed, front, side or back'],
    arena: { kerbs: false, ramps: false },
    start: { x: -120, z: 150, heading: 0, follow: false },
    look: { x: 0, z: 0, heading: 0 },
    tunes: [
      { title: 'When a car hits', keys: ['rag.hitMin', 'rag.shove', 'rag.staggerOn', 'rag.strikeLegs', 'rag.strikeBody', 'rag.strikeLift'] },
      { title: 'Struck and falling', keys: ['rag.struckT', 'rag.struckLegs', 'rag.struckArms', 'rag.fallLegs', 'rag.fallTrunk', 'rag.fallArms'] },
      { title: 'On the ground', keys: ['rag.groundMin', 'rag.groundPer', 'rag.groundMax', 'rag.limp', 'rag.getUpWait'] },
      { title: 'Getting up', keys: ['rag.riseClips', 'rag.riseRate'] },
      { title: 'Muscles and balance', keys: ['rag.muscle', 'rag.assist', 'rag.assistFade', 'rag.standOut'] },
      { title: 'The body', keys: ['rag.friction', 'rag.damping', 'rag.mass', 'world.gravity'] },
      { title: 'Killed and blood', keys: ['kill.at', 'kill.spread', 'kill.runOver', 'kill.bloodAt'] },
    ],
    events: ['personDown', 'personUp', 'personKilled', 'vehicleHit'],
  },
  {
    id: 'crash',
    title: 'Crashes and damage',
    blurb: 'Cars into cars, walls and okadas: how they dent, what breaks, and a vehicle\'s condition: its engine, wheels, fuel, fire, explosions, alarm, dirt and age.',
    tests: ['T-bone, head on, from behind', 'Into a wall', 'Into an okada and its rider', 'A wheel off, a fire, five cars blowing up'],
    arena: { kerbs: false, ramps: false },
    start: { x: -120, z: 150, heading: 0, follow: false },
    look: { x: 0, z: 0, heading: 0 },
    tunes: [
      { title: 'Dents', keys: ['dmg.dentDv', 'dmg.depth', 'dmg.radius', 'dmg.maxPush'] },
      { title: 'Lamps and glass', keys: ['dmg.breakOn', 'dmg.lampBreak', 'dmg.glassBreak'] },
      { title: 'Street cars and riders', keys: ['dmg.takeDv', 'veh.riderThrow'] },
      { title: 'The cars', keys: ['veh.mass', 'veh.brakeG'] },
      { title: 'How a crash turns a car', keys: ['veh.hitSpin', 'veh.hitTip', 'veh.hitLift'] },
      { title: 'What a blow does', keys: ['hl.on', 'hl.from', 'hl.dead', 'hl.body', 'hl.tank'] },
      { title: 'Wheels', keys: ['hl.wheelFrom', 'hl.wheelOff', 'hl.kerb', 'hl.fall', 'hl.rim'] },
      { title: 'Lids', keys: ['hl.lid', 'hl.fly'] },
      { title: 'Fire and explosions', keys: ['hl.fuseMin', 'hl.fuseMax', 'hl.cook', 'hl.blastR', 'hl.blastPush', 'hl.kill', 'hl.chainR', 'hl.chainMax', 'hl.burnFor', 'hl.heat'] },
      { title: 'Fuel', keys: ['hl.fuelFor', 'hl.thirst'] },
      { title: 'Dirt and age', keys: ['hl.soft', 'hl.road', 'hl.wash', 'hl.ageKm'] },
      { title: 'Alarms', keys: ['hl.alarmShare', 'hl.alarmFor', 'hl.alarmR', 'hl.thief'] },
    ],
    events: ['vehicleHit', 'personDown', 'propBroken', 'vehicleBlewUp', 'wheelHurt', 'lidOff', 'alarm', 'vehicleOnFire'],
  },
  {
    id: 'rage',
    title: 'Road rage',
    blurb: 'People round you, their gestures, a bump as if you walked into them, a car passing close: what sets road rage off and how it plays.',
    tests: ['Near misses at a speed and gap', 'Bumps', 'Gestures, yours (Q) and theirs'],
    arena: { kerbs: false, ramps: false },
    start: { x: 0, z: 14, heading: 0, follow: false },
    look: { x: 0, z: 14, heading: 0 },
    tunes: [
      { title: 'Near misses', keys: ['rage.on', 'rage.fast', 'rage.close', 'rage.cool'] },
      { title: 'Bumps', keys: ['rage.bumpV', 'rage.bumpR', 'rage.bumpCool'] },
      { title: 'Raging', keys: ['rage.leave', 'rage.turn', 'rage.fade'] },
    ],
    events: ['nearMiss', 'personBumped', 'personDown', 'personUp'],
  },
];

export const subjectById = (id: string | undefined): Subject => SUBJECTS.find((s) => s.id === id) ?? SUBJECTS[0];
