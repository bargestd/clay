// What a script imports: import { Script, prop, onBlock } from 'clay/script'. What each part does is said in script.d.ts beside this file.
// It holds nothing of its own; Clay (src/script/run.ts) gives every script its thing, its world and its props before start().
const HOST = Symbol.for('clay.script');

export class Script {
  on(event, then, how) { this[HOST].on(event, then, how); }
  after(seconds, then) { return this[HOST].wait(seconds, then, false); }
  every(seconds, then) { return this[HOST].wait(seconds, then, true); }
}
Script[Symbol.for('clay.kind')] = 'thing';

const make = (type) => (start, how) => ({ type, start, ...how });
export const prop = {
  number: make('number'), text: make('text'), yes: make('yes'), color: make('color'),
  choice: (start, list, how) => ({ type: 'choice', start, list, ...how }),
  thing: (how) => ({ type: 'thing', start: '', ...how }),
};

export const onBlock = (what) => ({ ...what, [Symbol.for('clay.kind')]: 'block' });
