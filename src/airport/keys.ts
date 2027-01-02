// A jet's keys, as the player can change them (src/game/kit/keys.ts). The jet itself is written for these first ones (./fly.ts): what was pressed comes to it through
// `jetKey`, as the key it knows, and what it says on the screen names the one it is now (keyText).
import { asKey, defineKeys } from '../game/kit/keys';

const a = (id: string, label: string, ...keys: string[]) => ({ id: `jet.${id}`, label, group: 'Flying a jet', where: 'jet', keys });
defineKeys([a('thrust', 'More thrust, walk forward', 'KeyW'), a('slow', 'Less thrust, walk back', 'KeyS'), a('left', 'Turn left, on the ground and in the air', 'KeyA'), a('right', 'Turn right', 'KeyD'),
  a('down', 'Nose down', 'ArrowUp'), a('up', 'Nose up', 'ArrowDown'), a('bankleft', 'Bank left', 'ArrowLeft'), a('bankright', 'Bank right', 'ArrowRight'), a('brake', 'Brakes', 'KeyB', 'Space'), a('wheels', 'Wheels', 'KeyG'),
  a('flaps', 'Flaps out (with Shift: in)', 'KeyF'), a('use', 'Sit down, get up, open a door', 'KeyE'), a('view', 'Camera', 'KeyC'), a('next', 'Next camera', 'KeyV'), a('pilot', 'Autopilot', 'KeyZ'), a('start', 'To the runway, start again', 'Enter')], true);
export const jetKey = (code: string): string => asKey(code, 'jet');
