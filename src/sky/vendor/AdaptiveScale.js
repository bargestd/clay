/* -------------------------------------------------- adaptive resolution --- */
/* Nudges the internal render scale between four discrete steps to hold a frame
   time target. Steps are discrete and rate-limited because each change
   reallocates render targets. */
export class AdaptiveScale {
  constructor(sky) {
    this.sky = sky;
    this.enabled = false;
    this.targetMs = 1000 / 60;
    this.levels = [1.0, 0.85, 0.7, 0.55];
    this.index = 0;
    this.ema = this.targetMs;
    this.cooldown = 0;
  }
  get scale() { return this.levels[this.index]; }
  setEnabled(on) {
    this.enabled = on;
    this.ema = this.targetMs;
    this.cooldown = 1.0;
    if (!on && this.index !== 0) {
      this.index = 0;
      this.sky.setRenderScale(1);
    }
  }
  update(dtMs) {
    if (!this.enabled) return;
    this.ema += (dtMs - this.ema) * 0.06;
    this.cooldown -= dtMs / 1000;
    if (this.cooldown > 0) return;
    if (this.ema > this.targetMs * 1.25 && this.index < this.levels.length - 1) {
      this.index++;
      this.cooldown = 0.8;
    } else if (this.ema < this.targetMs * 0.76 && this.index > 0) {
      this.index--;
      this.cooldown = 2.0;
    } else {
      return;
    }
    this.ema = this.targetMs;
    this.sky.setRenderScale(this.levels[this.index]);
  }
}
