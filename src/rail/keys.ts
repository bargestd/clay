// The train driver's keys, as the player can change them (src/game/kit/keys.ts). The desk knows these first ones by name (wasm/accra-rail): what was pressed comes to it
// through `trainKey`, as the key it knows.
import { asKey, defineKeys } from '../game/kit/keys';

const a = (id: string, label: string, ...keys: string[]) => ({ id: `train.${id}`, label, group: 'Driving a train', where: 'train', keys });
defineKeys([a('go', 'Go', 'KeyW', 'ArrowUp'), a('stop', 'Stop, then back', 'KeyS', 'ArrowDown'), a('lookleft', 'Look left', 'ArrowLeft'), a('lookright', 'Look right', 'ArrowRight'), a('off', 'Train brake off', 'KeyA'),
  a('on', 'Train brake on', 'KeyD'), a('way', 'Forward or back', 'KeyR'), a('view', 'Camera', 'KeyC'), a('horn', 'Horn, high', 'KeyE'), a('low', 'Horn, low', 'KeyG'), a('lamps', 'Head lamps', 'KeyH'), a('awake', 'Still awake (vigilance)', 'KeyQ'),
  a('left', 'Doors on the left', 'Digit1'), a('shut', 'Shut the doors', 'Digit2'), a('right', 'Doors on the right', 'Digit3'), a('engines', 'Engines on or off', 'KeyI'), a('sand', 'Sand', 'KeyX'), a('slower', 'Hold a lower speed', 'Minus'),
  a('faster', 'Hold a higher speed', 'Equal'), a('emergency', 'Emergency brake', 'Backspace'), a('blind', 'Sun blind', 'KeyB'), a('ends', 'Change ends', 'KeyT'), a('rerail', 'Back on the rails', 'KeyN')], true);
export const trainKey = (code: string): string => asKey(code, 'train');
