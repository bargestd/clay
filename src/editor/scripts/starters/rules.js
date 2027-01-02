import { onGame, prop } from 'clay/script';

export const rules = onGame({
  props: {
    minutes: prop.number(10, { label: 'Time to play', min: 1, max: 60, unit: 'minutes' }),
  },
  start() {
    this.score = 0;
    this.world.say('Go!');
    this.on('score', (points) => {
      this.score += points;
      this.world.say(`${this.score} points`);
    });
    this.after(this.props.minutes * 60, () => this.world.say(`Time is up: ${this.score} points`, 10));
  },
});
