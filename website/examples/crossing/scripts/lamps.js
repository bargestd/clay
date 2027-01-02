import { onGame, prop } from 'clay/script';

/** The whole game: every lamp named Street light is on by night and off by day */
export const lamps = onGame({
  props: {
    from: prop.number(17, { label: 'On from', min: 0, max: 24, step: 0.5, unit: "o'clock" }),
    to: prop.number(6, { label: 'Until', min: 0, max: 24, step: 0.5, unit: "o'clock" }),
  },
  start() {
    const lights = this.world.lights('Street light');
    const look = () => {
      const hour = this.world.hour;
      const night = hour >= this.props.from || hour < this.props.to;
      for (const light of lights) light.on = night;
    };
    look();
    this.every(1, look);
  },
});
