import { onArea, prop } from 'clay/script';

/** Says something to whoever plays, the first time they come in */
export const garden = onArea({
  props: {
    says: prop.text('There is one in here', { label: 'What it says' }),
  },
  enter(who) {
    if (!who.player || this.said) return;
    this.said = true;
    this.world.say(this.props.says);
  },
});
