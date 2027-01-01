import { Script, prop } from 'clay/script';

export default class Spin extends Script {
  static props = { speed: prop.number(45, { min: -360, max: 360, unit: 'degrees a second' }) };

  update(dt) {
    this.thing.turn += this.props.speed * dt;
  }
}
