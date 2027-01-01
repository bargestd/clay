import { Script, prop } from 'clay/script';

/** Something to collect: it goes when you come near, and everything with this script counts what was taken */
export default class Score extends Script {
  static props = {
    points: prop.number(1, { min: 1, max: 100, step: 1 }),
    within: prop.number(2, { min: 0.5, max: 20, unit: 'm' }),
  };

  start() {
    this.total = 0;
    this.on('score', (points) => { this.total += points; });
    this.on('player:near', () => this.take(), { within: this.props.within });
  }
  take() {
    if (!this.thing.shown) return;
    this.thing.shown = false;
    this.world.send('score', this.props.points);
    this.world.say(`Score: ${this.total}`);
  }
}
