import { Script, prop } from 'clay/script';

/** From point to point, and round again. The points are things of one name, taken in the order they were placed */
export default class Path extends Script {
  static props = {
    points: prop.text('Point', { label: 'The points are called' }),
    speed: prop.number(2, { min: 0, max: 30, step: 0.1, unit: 'metres a second' }),
    front: prop.number(0, { min: -180, max: 180, label: 'Turn its front by', unit: 'degrees' }),
  };

  start() {
    this.points = this.world.find(this.props.points);
    this.next = 0;
  }
  update(dt) {
    const to = this.points[this.next];
    if (!to) return;
    const far = this.thing.distanceTo(to);
    const part = far > 0 ? Math.min(1, (this.props.speed * dt) / far) : 1;
    const east = to.x - this.thing.x;
    const north = to.y - this.thing.y;
    if (far > 0.01) this.thing.turn = Math.atan2(north, east) * 180 / Math.PI + this.props.front;
    this.thing.x += east * part;
    this.thing.y += north * part;
    this.thing.z += (to.z - this.thing.z) * part;
    if (part === 1) this.next = (this.next + 1) % this.points.length;
  }
}
