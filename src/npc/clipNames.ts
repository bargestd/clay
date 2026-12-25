// The people's clips as the pages list them (the People window, playground/hold.html): grouped by what they are for, with a
// name in plain words. The clips themselves: public/data/v1/npc/clips*.json (tools/npc/clips.py).
import { KIT } from '../game/moves';

/** (a clip in none of them is listed under Standing) */
export const CLIP_GROUPS: [title: string, names: string[]][] = [
  ['Walks', ['walk', 'walkF', 'walkStroll', 'walkHurry', 'walkBrisk', 'walkFQuick', 'walkFBrisk', 'walkOld', 'walkCarry', 'walkLoad', 'walkBack']],
  ['Starts and stops', ['walkStart', 'walkStop', 'walkStartF', 'walkStopF']],
  ['Turns', ['walkTurnL', 'walkTurnR', 'walkTurn180']],
  ['Runs', ['jog', 'run', 'runFast', 'sprint', 'runF', 'runPlay']],
  ['Startled', ['react', 'reactL', 'cower']],
  ['On the phone', ['phone', 'callStand', 'callStandF', 'callStandL', 'textStand', 'textStandF', 'walkCall', 'walkCallF', 'walkCallL', 'walkPhone', 'walkPhoneF', 'walkHold']],
  ['At the bar', ['drink', 'drinkF', 'dance', 'danceF']],
  ['Seated at a table', ['sitTable', 'sitTableF', 'sitThink', 'sitTold', 'sitEat', 'sitElbows', 'sitDrink', 'sitDrinkF', 'sitTableLow', 'sitTableFLow', 'sitToldLow', 'sitEatLow']],
  ['Seated', ['sitTalk', 'sitTell', 'sitLaugh', 'sitClap', 'sitCheer', 'sitWait', 'sitRub', 'sitCall', 'sitPhone', 'sitLap', 'sitChair', 'sitChairF', 'sitOld']],
  ['Seated, at ease', ['sitArmBack', 'sitArmsBack', 'sitHandsHead', 'sitOverKnee', 'sitHugKnee', 'sitAnkleOver']],
  ['On the ground', ['gndIdle', 'gndKnees', 'gndLean', 'gndCross']],
  ['Anger and shoves', ['rageArms', 'rageFist', 'rageYell', 'ragePoint', 'rageArgue', 'shove', 'shoved', 'startle', 'seatRage']],
  ['Fists and kicks', ['fightIdle', 'jab', 'cross', 'hookL', 'hookR', 'uppercut', 'elbow', 'kickFront', 'kickLow', 'kickHigh']],
  ['Guard, dodge and hit', ['guard', 'block', 'duck', 'dodgeL', 'dodgeR', 'dodgeBack', 'hitHead', 'hitHead2', 'hitBody']],
  ['Wood and baton', ['clubIdle', 'clubGuard', 'clubDown', 'clubSwing', 'clubBack', 'batonUp', 'batonBack', 'batonDown']],
  ['Guns', ['aimPistol', 'aimRifle', 'pistolWhip']],
  ['Down and up', ['getUpBack', 'getUpFront', 'jump', 'runJump', 'falling', 'landing', 'crawl', 'scramble', 'carIn', 'carOut', 'ladderUp']],
  ['In the water', ['swimCrawl', 'swimBreast', 'swimUnder', 'tread', 'standUnder', 'floatIdle', 'holdSide', 'climbOut']],
  ['Boats and fishing', ['paddleL', 'paddleR', 'skiSit', 'tiller', 'helm', 'rodIdle', 'rodCast', 'rodReel']],
  ['Crouch and squat', ['crouchIdle', 'crouchWalk', 'crouchBack', 'squatIn', 'squatIdle', 'squatIdleF', 'squatOut']],
  ['Old age', ['oldWalk', 'oldShuffle', 'oldIdle', 'caneWalk', 'caneIdle']],
  ['Jumps and flips', ['jumpFwd', 'jumpRun', 'jumpDown', 'diveRoll', 'flipBack', 'flipFront', 'flipSide']],
  ['Over and up', ['vaultLowWalk', 'vaultLowStand', 'vaultLowRun', 'vaultMidWalk', 'vaultMidStand', 'vaultMidRun', 'vaultHighWalk', 'vaultHighStand', 'vaultHighRun', 'vaultKong', 'vaultDive',
    'vaultWideWalk', 'vaultWideRun', 'climbOn', 'wallUp', 'ladderClimb']],
];

export const CLIP_TITLES: Record<string, string> = {
  walk: 'Walk', walkF: 'Woman\'s walk', walkStroll: 'Stroll', walkBrisk: 'Brisk walk', walkFBrisk: 'Woman\'s brisk walk', walkOld: 'Old man\'s walk', walkFQuick: 'Woman\'s quick steps', walkHurry: 'Quick steps',
  walkPhone: 'Texting', walkPhoneF: 'Woman texting', walkCarry: 'Head load', walkLoad: 'Head load, hand up', walkStart: 'Start', walkStop: 'Stop', walkStartF: 'Woman\'s start', walkBack: 'Backing away',
  walkStopF: 'Woman\'s stop', walkTurnL: 'Turn left', walkTurnR: 'Turn right', walkTurn180: 'Turn round', jog: 'Jog', run: 'Run', runFast: 'Fast run', sprint: 'Quick run',
  runF: 'Woman\'s run', runPlay: 'Child at play', idle: 'Idle', idleShift: 'Idle, shifting', idleHip: 'Hand on hip', idlePockets: 'Hands in pockets', idleCrossed: 'Arms crossed',
  talk: 'Talking', talk2: 'Talking 2', listen: 'Listening', phone: 'On the phone', wave: 'Waving', react: 'Startled, right', reactL: 'Startled, left', cower: 'Cowering',
  drink: 'Drinking', drinkF: 'Woman drinking', dance: 'Dancing', danceF: 'Woman dancing',
  sitTable: 'Arms on the table', sitTableF: 'Woman, arms on the table', sitThink: 'Thinking', sitTold: 'Listening, seated', sitEat: 'Eating', sitElbows: 'Elbows on the knees', sitDrink: 'Drinking, seated', sitDrinkF: 'Woman drinking, seated',
  sitTableLow: 'Arms on a low table', sitTableFLow: 'Woman, low table', sitToldLow: 'Listening, low table', sitEatLow: 'Eating, low table',
  sitTalk: 'Talking, seated', sitTell: 'Telling a story', sitLaugh: 'Laughing', sitClap: 'Clapping', sitCheer: 'Cheering', sitWait: 'Waiting', sitRub: 'Rubbing an arm', sitCall: 'Calling somebody', sitPhone: 'On a phone',
  sitLap: 'Hands in the lap', sitChair: 'In a chair', sitChairF: 'Woman in a chair', sitOld: 'Old, seated', sitArmBack: 'An arm over the back', sitArmsBack: 'Leaning back on the arms', sitHandsHead: 'Hands behind the head',
  sitOverKnee: 'Hands over the knee', sitHugKnee: 'Hugging a knee', sitAnkleOver: 'An ankle on the knee', gndIdle: 'Sitting', gndKnees: 'Arms round the knees', gndLean: 'Leaning back', gndCross: 'Legs crossed', gndOut: 'Straight out',
  rageArms: 'Arms thrown up', rageFist: 'Shaking a fist', rageYell: 'Yelling', ragePoint: 'Pointing', rageArgue: 'Arguing', shove: 'Shoving', shoved: 'Shoved', startle: 'Startled', seatRage: 'Angry at the wheel',
  getUpBack: 'Up off the back', getUpFront: 'Up off the front', jump: 'Jump', runJump: 'Running jump', falling: 'Falling', landing: 'Landing', crawl: 'On hands and knees', scramble: 'Scrambling', carIn: 'Into a car',
  carOut: 'Out of a car', ladderUp: 'Up a ladder', swimCrawl: 'Front crawl', swimBreast: 'Breast stroke', swimUnder: 'Under water', tread: 'Treading water', standUnder: 'Standing in the deep', floatIdle: 'Floating',
  holdSide: 'Holding the side', climbOut: 'Out of the water', paddleL: 'Paddling, left', paddleR: 'Paddling, right', skiSit: 'On a jet ski', tiller: 'At an outboard', helm: 'At a boat\'s wheel', rodIdle: 'Holding a rod',
  rodCast: 'Casting', rodReel: 'Reeling in',
  callStand: 'Call, standing', callStandF: 'Woman on a call', callStandL: 'Call, left ear', textStand: 'Typing, standing', textStandF: 'Woman typing, standing', walkCall: 'Call, walking', walkCallF: 'Woman on a call, walking',
  walkCallL: 'Call at the left ear, walking', walkHold: 'Phone in the hand, walking',
  fightIdle: 'Ready to fight', jab: 'Jab', cross: 'Cross', hookL: 'Left hook', hookR: 'Right hook', uppercut: 'Uppercut', elbow: 'Elbow', kickFront: 'Front kick', kickLow: 'Low kick', kickHigh: 'High kick',
  guard: 'Guard up', block: 'Blocking', duck: 'Ducking', dodgeL: 'Dodging left', dodgeR: 'Dodging right', dodgeBack: 'Dodging back', hitHead: 'Hit on the head', hitHead2: 'Hit on the head 2', hitBody: 'Hit in the body',
  clubIdle: 'Ready, wood in the hands', clubGuard: 'Guard with it', clubDown: 'Bat, down', clubSwing: 'Bat, across', clubBack: 'Bat, back again', batonUp: 'Baton, up from below', batonBack: 'Baton, back down', batonDown: 'Baton, over and down', aimPistol: 'Aiming a handgun', aimRifle: 'Aiming a rifle', pistolWhip: 'With the butt of it',
  ...Object.fromEntries(KIT),
};

/** what a clip was made from (`made` in the .json) */
export const CLIP_MADE: Record<string, { title: string; hint: string }> = {
  mixamo: { title: 'Mixamo motion capture', hint: 'Captured, put on this rig (tools/npc/mixamo_bake.mjs)' },
  rocketbox: { title: 'Microsoft Rocketbox', hint: 'Captured, MIT licence, put on this rig (tools/npc/mocap/bake.mjs)' },
  mocap: { title: 'Free motion capture', hint: 'CMU, 100STYLE and parkour takes, put on this rig (tools/npc/mocap/SOURCES.md)' },
  spiderbench: { title: 'Keyed by hand', hint: 'Spiderbench\'s own: standing, talking, the phone, a wave' },
  gait: { title: 'Made by the gait solver', hint: 'Walks under a load (tools/npc/gait_bake.mjs)' },
};
/** a clip's name in plain words */
export const clipTitle = (name: string): string => CLIP_TITLES[name] ?? name;
/** the store's leg poses in plain words (tools/npc/seat_bake.mjs) */
export const LEG_TITLES: Record<string, string> = {
  flat: 'Feet flat', ahead: 'Feet ahead', one: 'One foot ahead', ankles: 'Ankles crossed', tucked: 'Feet tucked in', wide: 'Knees apart', close: 'Knees together', closeBack: 'Together, feet back', over: 'Leg over',
  overR: 'Right leg over', overL: 'Left leg over', overF: 'Woman\'s leg over', knee: 'Holding a knee', calf: 'Ankle on the knee', gndFold: 'Knees up, folded', gndKnees: 'Knees up', gndLong: 'Legs out', gndCross: 'Legs crossed', gndOut: 'Straight out',
};
