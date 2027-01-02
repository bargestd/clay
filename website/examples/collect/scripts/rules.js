import { onGame, prop } from 'clay/script';

/** The whole game: how many there are to find, how many were found, and how long it took */
export const rules = onGame({
  props: {
    minutes: prop.number(3, { label: 'Time to play', min: 1, max: 30, unit: 'minutes' }),
  },
  start() {
    const all = this.world.find('Crate').length;
    let found = 0, points = 0, over = false;
    const end = (text) => {
      if (!over) this.world.say(`${text} ${points} points`, 30);
      over = true;
    };

    this.world.say(`Find all ${all} crates`, 5);
    this.on('collected', (worth) => {
      if (over) return;
      found += 1;
      points += worth;
      if (found < all) this.world.say(`${found} of ${all}`);
      else end(`All of them, in ${Math.round(this.world.time)} seconds.`);
    });
    this.after(this.props.minutes * 60, () => end('Time is up.'));
  },
});
