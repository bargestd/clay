// The driver's desk on the research page: the train as one equation along the track, with the numbers of
// docs/research/railways/04-the-train.md section 7 and the rules of the class 640 driver's manual (reports/cab.md).
// Only for trying the feel: the game's own train will be Rust in wasm/accra-phys. No DOM in here (check.mjs runs it).
(function (root) {
  const GEAR_TOP = [20, 33, 46, 67, 100, 140].map((k) => k / 3.6);   // where each gear hands over (m/s)
  const T = { mass: 92000, turning: 1.08, start: 75000, power: 660000, service: 0.95, emergency: 1.3, A: 1500, B: 40, C: 6 };
  function make(stops) {
    return { t: 0, s: stops[0], v: 0, lever: 0, reverser: 0, engine: false, starting: 0, doors: 1, release: true, bar: 3, pull: 0, brake: 0, retarder: 0,
      emergency: false, sand: false, wet: false, slip: false, gear: 1, dip: 0, rpm: 0, alert: 0, warn: 0, vigilance: true, hold: true, stops, next: 1, said: '' };
  }
  /** can it take power, and if not, why (the manual's traction lock) */
  function lock(z) {
    if (!z.engine) return 'Start the engines';
    if (z.release || z.doors > 0) return 'Doors must be shut and locked';
    if (!z.reverser) return 'Set the direction';
    if (z.emergency) return 'Emergency brake is on';
    return '';
  }
  function step(z, dt) {
    z.t += dt;
    if (z.starting > 0 && (z.starting -= dt) <= 0) { z.starting = 0; z.engine = true; }
    z.doors = Math.max(0, Math.min(1, z.doors + (z.release ? dt / 3 : -dt / 3)));
    // the vigilance: every 30 s a lamp, 2.5 s later the buzzer, 2.5 s after that the brake
    if (z.vigilance && z.v > 0.3) { z.alert += dt; z.warn = z.alert > 35 ? 3 : z.alert > 32.5 ? 2 : z.alert > 30 ? 1 : 0; if (z.warn === 3) z.emergency = true; }
    else { z.alert = 0; z.warn = 0; }
    const locked = lock(z), kmh = z.v * 3.6;
    const grip = (z.wet ? (z.sand ? 0.2 : 0.09) : 0.3) * 9.81 * T.mass;
    // the pull builds over about 3 s, and drops for a moment at each change of gear
    const want = locked ? 0 : Math.max(0, z.lever);
    z.pull += Math.sign(want - z.pull) * Math.min(Math.abs(want - z.pull), dt / 3);
    if (want === 0) z.pull = Math.max(0, z.pull - dt * 2);
    let g = z.gear; while (g < 6 && z.v > GEAR_TOP[g - 1]) g++; while (g > 1 && z.v < GEAR_TOP[g - 2] * 0.88) g--;
    if (g !== z.gear) { z.gear = g; z.dip = 0.7; }
    z.dip = Math.max(0, z.dip - dt);
    let pull = z.pull * Math.min(T.start, T.power / Math.max(z.v, 1)) * (z.dip > 0 ? 0.25 : 1);
    z.slip = pull > grip * 0.67; if (z.slip) pull = grip * 0.2;
    // the brakes: about 2 s to build; the retarder carries most of it above 30 km/h and is gone below 20
    const ask = z.emergency ? T.emergency : Math.max(0, -z.lever) * T.service;
    z.brake += Math.sign(ask - z.brake) * Math.min(Math.abs(ask - z.brake), dt * (ask > z.brake ? 0.6 : 0.4));
    const share = z.emergency ? 0.4 : 0.7 * Math.max(0, Math.min(1, (kmh - 20) / 10));
    z.retarder = z.brake * share;
    z.hold = z.v < 0.05 && (want === 0 || !!locked);
    z.bar = z.hold ? Math.max(2, (z.brake - z.retarder) * 3.5) : (z.brake - z.retarder) * 3.5;
    const brake = Math.min(z.brake * T.mass * T.turning, grip * (z.emergency ? 1.2 : 1));
    const drag = z.v > 0.01 ? T.A + T.B * z.v + T.C * z.v * z.v : 0;
    let a = z.hold ? 0 : (pull - drag) / (T.mass * T.turning);
    const b = brake / (T.mass * T.turning);
    const v0 = z.v;
    z.v = z.hold ? 0 : Math.max(0, z.v + a * dt - b * dt);
    if (z.v > 120 / 3.6) z.v = Math.max(120 / 3.6, z.v - dt * 0.5);
    z.a = (z.v - v0) / dt; z.s += z.v * dt * (z.reverser || 1);
    const top = GEAR_TOP[z.gear - 1], idle = z.engine ? 700 : 0;
    const rpm = z.engine ? Math.max(idle + 500 * z.pull, z.pull > 0.02 || z.retarder > 0.02 ? 1800 * Math.min(1, z.v / top) : idle) : 0;
    z.rpm += (rpm - z.rpm) * Math.min(1, dt * 3);
    if (z.emergency && z.v === 0 && z.lever <= -1) { z.emergency = false; z.alert = 0; }
    if (z.next < z.stops.length && z.v === 0 && z.release && Math.abs(z.stops[z.next] - z.s) < 60) { z.said = `Stopped ${Math.abs(z.stops[z.next] - z.s).toFixed(1)} m ${z.s < z.stops[z.next] ? 'short of' : 'past'} the mark`; z.next++; }
    return z;
  }
  root.Desk = { make, step, lock, T };
})(typeof window === 'undefined' ? globalThis : window);
