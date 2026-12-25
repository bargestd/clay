// The shore's clock (s): the page's own, unless a test page holds the picture or slows it (playground/shore.html). The page and the
// shore's worker each keep this module; setClock is told to both (client.ts `clock`), so what the worker times and what the page draws
// go on together. In the game nothing is told, and it is performance.now().
export interface Clock { /** the page's clock at `real` (s) */ at: number; /** ms since 1970, to a fraction */ real: number; /** how fast it goes: 1 as it is, 0 held */ rate: number; /** the page's performance.timeOrigin */ zero: number }
let own: Clock | null = null;
export const shoreNow = (): number => (own ? own.at + ((performance.timeOrigin + performance.now() - own.real) / 1000) * own.rate - (performance.timeOrigin - own.zero) / 1000 : performance.now() / 1000);
/** how fast it goes (1 as it is): a drop is drawn out by the way it goes while the picture is taken, and in slow motion that is hardly at all */
export const shorePace = (): number => (own ? own.rate : 1);
export const setClock = (c: Clock): void => { own = c; };
