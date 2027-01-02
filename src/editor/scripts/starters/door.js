import { Script, prop } from 'clay/script';

export default class Door extends Script {
  static props = { within: prop.number(4, { min: 1, max: 20, unit: 'm' }), opens: prop.number(90, { min: -180, max: 180 }) };

  start() {
    this.shut = this.thing.turn;
    this.to = this.shut;
    this.on('player:near', () => { this.to = this.shut + this.props.opens; this.world.say('Come in'); }, { within: this.props.within });
    this.on('player:far', () => { this.to = this.shut; }, { within: this.props.within });
  }
  update(dt) {
    this.thing.turn += (this.to - this.thing.turn) * Math.min(1, dt * 4);
  }
}
