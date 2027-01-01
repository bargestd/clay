import { onBlock, prop } from 'clay/script';

export const nightMarket = onBlock({
  props: { opens: prop.number(18, { min: 0, max: 24, unit: "o'clock" }) },
  load(block) {
    this.every(1, () => { for (const stall of block.find('Stall')) stall.shown = this.world.hour >= this.props.opens; });
  },
});
