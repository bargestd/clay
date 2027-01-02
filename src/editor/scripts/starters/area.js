import { onArea, prop } from 'clay/script';

export const welcome = onArea({
  props: {
    says: prop.text('Welcome', { label: 'What it says' }),
  },
  enter(who) {
    if (who.player) this.world.say(this.props.says);
  },
  leave(who) {
    if (who.player) this.world.say('Until next time');
  },
});
