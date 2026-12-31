// The mall's recordings by name, for the list in its playground (src/playground/mall.tsx): what each set of public/data/v1/sound/mall.json is, in plain words.
/** a floor with more than one kind of step: `under` counts as in MallSound.steps */
export interface Heard { set: string; name: string; say: string; under?: number }
export const SOUND_LIST: [string, Heard[]][] = [
  ['Walking', [
    { set: 'step_tile', name: 'Tile: shoes', say: 'Real walk', under: 0 }, { set: 'step_tile_soft', name: 'Tile: soft soles', say: 'Heel and toe', under: 0 }, { set: 'step_tile_dry', name: 'Tile: dry taps', say: 'Short', under: 0 },
    { set: 'step_wood', name: 'Wood: gives a little', say: 'Heel and toe', under: 1 }, { set: 'step_wood_hollow', name: 'Wood: hollow', say: 'Deeper', under: 1 }, { set: 'step_wood_dry', name: 'Wood: firm', say: 'Short', under: 1 },
    { set: 'step_carpet', name: 'Carpet', say: 'Soft thud', under: 2 },
  ]],
  ['Going on', [
    { set: 'hall', name: 'People in the walkways', say: 'Goes on' }, { set: 'court', name: 'Food court', say: 'Goes on' }, { set: 'air', name: 'Air conditioning', say: 'Goes on' }, { set: 'cold', name: 'Fridges and freezers', say: 'Goes on' },
    { set: 'tills', name: 'Supermarket tills', say: 'Goes on' }, { set: 'fry', name: 'Deep fryer', say: 'Goes on' },
  ]],
  ['Doors and shutters', [
    { set: 'slide_open', name: 'Sliding door opens', say: 'Main doors' }, { set: 'slide_shut', name: 'Sliding door shuts', say: 'Main doors' }, { set: 'push', name: 'Glass door pushed', say: 'Shops' }, { set: 'latch', name: 'Glass door falls shut', say: 'Shops' },
    { set: 'lift', name: 'Lift arrives', say: 'Cinema block' }, { set: 'roll_up', name: 'Shutter up', say: 'Opening time' }, { set: 'roll_down', name: 'Shutter down', say: 'Closing time' },
  ]],
  ['Paying', [{ set: 'scan', name: 'Barcode scanner', say: 'Tills' }, { set: 'paid', name: 'Till drawer and receipt', say: 'Tills' }, { set: 'cash', name: 'Cash machine pays out', say: 'Bank' }, { set: 'bell', name: 'Next number', say: 'Bank' }]],
  ['Knocked over', [
    { set: 'knock_chair', name: 'Chair falls', say: 'Food court' }, { set: 'knock_drag', name: 'Chair dragged', say: 'Food court' }, { set: 'knock_trolley', name: 'Trolley', say: 'Supermarket' }, { set: 'knock_pot', name: 'Pans', say: 'Kitchen shop' },
    { set: 'knock_plastic', name: 'Basket, bucket', say: 'Supermarket' }, { set: 'knock_clay', name: 'Plate breaks', say: 'Kitchen shop' }, { set: 'knock_ball', name: 'Ball', say: 'Sports shop' }, { set: 'knock_card', name: 'Box', say: 'Shops' }, { set: 'knock_cloth', name: 'Clothes, soft things', say: 'Shops' },
  ]],
];
