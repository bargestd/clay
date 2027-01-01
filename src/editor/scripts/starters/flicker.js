import { Script, prop } from 'clay/script';

export default class Flicker extends Script {
  static props = { light: prop.text('Lamp', { label: "The light's name" }) };

  start() {
    const light = this.world.light(this.props.light);
    if (light) this.every(0.1, () => { light.power = 0.6 + Math.random() * 0.4; });
  }
}
