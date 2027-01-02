import { Script, prop } from 'clay/script';

/** Something to collect: it turns, goes when you come near, and tells the rules what it was worth */
export default class Collect extends Script {
  static props = {
    points: prop.number(1, { min: 1, max: 10, step: 1 }),
    within: prop.number(4, { min: 1, max: 20, unit: 'm' }),
  };

  start() {
    this.on('player:near', () => this.take(), { within: this.props.within });
  }
  update(dt) {
    this.thing.turn += 60 * dt;
  }
  take() {
    if (!this.thing.shown) return;
    this.thing.shown = false;
    this.world.shake(0.2);
    this.world.send('collected', this.props.points);
  }
}
