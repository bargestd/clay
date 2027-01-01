import { Script, prop } from 'clay/script';

/** Lights that are on by night and off by day: those of the thing it is on, and any of the name that is set */
export default class Night extends Script {
  static props = {
    light: prop.text('', { label: "Another light's name" }),
    from: prop.number(18, { min: 0, max: 24, step: 0.5, unit: "o'clock" }),
    to: prop.number(6, { min: 0, max: 24, step: 0.5, unit: "o'clock" }),
  };

  start() {
    const other = this.world.light(this.props.light);
    this.lights = other ? [...this.thing.lights, other] : this.thing.lights;
    this.look();
    this.every(1, () => this.look());
  }
  look() {
    const { from, to } = this.props;
    const hour = this.world.hour;
    this.night = from < to ? hour >= from && hour < to : hour >= from || hour < to;
    for (const light of this.lights) light.on = this.night;
  }
}
