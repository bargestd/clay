import { Script, prop } from 'clay/script';

/** Things that appear round this one, one after another. Place as many as there may be at once, all of one name:
 *  they are put away when Play starts, and when all are out the first is used again */
export default class Spawn extends Script {
  static props = {
    what: prop.text('Crate', { label: 'The things are called' }),
    seconds: prop.number(2, { min: 0.1, max: 60, step: 0.1, label: 'One every', unit: 'seconds' }),
    around: prop.number(5, { min: 0, max: 100, label: 'As far as', unit: 'm' }),
  };

  start() {
    this.things = this.world.find(this.props.what);
    this.next = 0;
    for (const one of this.things) one.shown = false;
    this.every(this.props.seconds, () => this.spawn());
  }
  spawn() {
    if (!this.things.length) return;
    const one = this.things[this.next % this.things.length];
    const way = Math.random() * Math.PI * 2;
    const far = Math.sqrt(Math.random()) * this.props.around;
    one.x = this.thing.x + Math.cos(way) * far;
    one.y = this.thing.y + Math.sin(way) * far;
    one.turn = Math.random() * 360;
    one.shown = true;
    this.next++;
  }
}
