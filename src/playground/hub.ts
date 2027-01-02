// The physics playgrounds' hub, /playground.html (dev only): every playground page, one subject each, so a test and the
// numbers that tune it are seen on their own (Kobina, 27 Oct 2026: "maybe I chose what I want to test and tune then I
// see things related to that only not everything mixed up. add different pages. all these pages are for dev only").
// Two families: the game's physics as it plays now (wasm/accra-phys, src/playground/subjects.ts), and the engine's
// new physics (engine/physics, its own pages under engine/physics/playground).
import { SUBJECTS } from './subjects';
import { PAGES, slug } from '../../engine/physics/playground/pages';
import './hub.css';

interface Card { title: string; blurb: string; tests: string[]; href?: string; state?: string; scenes?: { name: string; href: string }[] }

// (the engine's pages, from its own list: engine/physics/playground/pages.ts, each scene a link of its own)
const ENGINE_DIR = '/engine/physics/playground/';
const ENGINE: Card[] = PAGES.map((p) => ({
  title: p.title,
  blurb: p.blurb,
  tests: [],
  href: p.href && ENGINE_DIR + p.href,
  state: p.state,
  scenes: p.href ? p.scenes.map((name) => ({ name, href: `${ENGINE_DIR}${p.href}#${slug(name)}` })) : [],
}));

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function card(c: Card): HTMLElement {
  // (a card with scenes is not a link itself, its title and each scene are: links do not nest)
  const whole = c.href && !c.scenes?.length;
  const box = el(whole ? 'a' : 'div', `hub-card${c.href ? '' : ' off'}`);
  if (whole && box instanceof HTMLAnchorElement) box.href = c.href!;
  const h = el('h3', '');
  if (c.href && !whole) {
    const a = el('a', 'hub-title', c.title);
    a.href = c.href;
    h.append(a);
  } else h.textContent = c.title;
  box.append(h, el('p', '', c.blurb));
  if (c.tests.length) {
    const ul = el('ul', '');
    for (const t of c.tests) ul.append(el('li', '', t));
    box.append(ul);
  }
  if (c.scenes?.length) {
    const nav = el('nav', 'hub-scenes');
    for (const s of c.scenes) {
      const a = el('a', '', s.name);
      a.href = s.href;
      nav.append(a);
    }
    box.append(nav);
  }
  if (c.state) box.append(el('span', 'hub-state', c.state));
  return box;
}

function family(title: string, sub: string, cards: Card[]): HTMLElement {
  const s = el('section', 'hub-family');
  s.append(el('h2', '', title), el('p', 'hub-sub', sub));
  const grid = el('div', 'hub-grid');
  for (const c of cards) grid.append(card(c));
  s.append(grid);
  return s;
}

const hub = document.getElementById('hub')!;
const head = el('header', 'hub-head');
head.append(el('h1', '', 'Physics playgrounds'), el('p', '', 'Every playground, one subject a page: its test, its read-outs and only the numbers that act on it. Each page links back here. Dev only: none of these pages is in the shipped game.'));
hub.append(
  head,
  family('The engine\'s physics', 'The new physics engine (engine/physics, to be its own open-source library): flat dummies on a plain floor. Each scene opens on its own.', ENGINE),
  family('The game\'s physics', 'What Accra Flight plays with now (wasm/accra-phys), on a test ground with the game\'s own people and vehicles. Changed numbers are kept in this browser, per page.',
    SUBJECTS.map((s) => ({ title: s.title, blurb: s.blurb, tests: s.tests, href: `/playground/${s.id}.html` }))),
  family('The ground', 'The game\'s own ground and grass on a flat field.', [
    { title: 'Editor', blurb: 'The game\'s editor on an empty floor: its real toolbox, lists, panels and windows, with no city loaded and nothing saved. Up in about a second.', tests: ['Tools, panels, windows', 'Reloads only for the editor\'s own files'], href: '/playground/editor.html' },
    { title: 'Roads', blurb: 'The roads anybody draws in a project of their own: what they are made of, their lines, kerbs, footways and corners, and how they meet, on an empty floor with the panel the editor has.', tests: ['Streets that cross, join and end', 'Every surface', 'Hard junctions', 'Day and night'], href: '/playground/roads.html' },
    { title: 'Grass', blurb: 'A pitch, a lawn and wild grass: how withered and how patchy, a sharp or a natural edge at each node, the height it is cut at and the mower\'s pattern.', tests: ['Withering', 'Edges, node by node', 'Mowing patterns'], href: '/playground/grass.html' },
    { title: 'Shore', blurb: 'Labadi\'s real beach with the game\'s own sea on it, and time you can slow down or stop: rain that wets the sand and stands on things, a coconut or a car dropped into the water and lifted out, a canoe to hole and sink, jet skis and canoes going past, and walking and driving through the wash.', tests: ['Rain, drying, drops on things', 'Drop it in, lift it out', 'Hole the canoe under the water', 'Every craft, and a fishing beach', 'Wakes from behind, above, the side', 'Prints, wash and wet sand'], href: '/playground/shore.html' },
    { title: 'Surf', blurb: 'The sea itself off Labadi: its waves as they come in, stand up and break over bars, rocks and rips, foam, rain rings, wakes, and everything about them that can be drawn or set.', tests: ['Waves, bars, rocks, rips', 'Rain and grey skies on the sea', 'Boats and their wakes'], href: '/playground/surf.html' },
  ]),
  family('The people', 'The street\'s own people, one motion at a time, on bare ground.', [
    { title: 'Motions', blurb: 'Every way the street walks, stands, drinks, dances and sits, on all ten bodies side by side: a seat as high as you like, the legs crossed or not, what is in the hands.', tests: ['Seats from 34 to 80 cm', 'Eighteen ways to have the legs', 'Glass, bottle and phone in the hand'], href: '/playground/hold.html' },
  ]),
  family('The engine\'s core', 'What every new thing gets by itself, on a made-up street.', [
    { title: 'What gets drawn', blurb: 'The list of everything in the scene and the test for what the camera can see: walk down a street and watch, from above, what is left out and why. Put something new in and it is judged at once, with nothing told.', tests: ['Plain, copied, nested, moving and swaying things', 'Behind walls, out of the picture', 'A button that proves the picture is the same'], href: '/playground/core.html' },
  ]),
  family('What things are made of', 'A yard of the city\'s things, by the engine the game will use.', [
    { title: 'Materials', blurb: 'Drop, hit, drag, sink and walk on forty-six things: walls, kiosks, glass, gates, tanks, tarpaulins, bottles. What each weighs, what breaks it and what it sounds like is set here, for one, for its kind or for its material.', tests: ['Weight from its size and stuff', 'Marks, breaks, comes off', 'Floats or sinks, spills, rain and grip', 'Sounds by both sides of a hit', 'Broken things come back', 'What an agent calls'], href: '/playground/physics.html' },
    { title: 'Sounds table', blurb: 'Every thing and the sound it makes, every impact, step and drop, and the city around them: what it should sound like, what plays now, and what is still silent. Press any of it to hear it.', tests: ['46 things, 11 that strike them', '268 other sounds in 20 groups', 'Own recording, stand-in or silent', 'Mark what is wrong and copy the list'], href: '/playground/sounds.html' },
  ]),
  family('Light', 'The game\'s own lamps on one small place at night.', [
    { title: 'Lights', blurb: 'A compound at night: place any of twenty-six lamps, drag their reach, beam, ends and aim, and see where their light stops. A lamp that belongs to a kiosk or a post is changed for one copy or for all.', tests: ['Tubes, panels, bulbs, beams', 'Walls that stop light', 'Shadows on High and Ultra', 'Failing tubes, flames, low voltage', 'Lux as colours', 'What an agent calls'], href: '/playground/lights.html' },
  ]),
  family('Airport', 'What Chale City International is made of, before it stands in the city.', [
    { title: 'Airport', blurb: 'Terminal 3 of Chale City International Airport from the inside: the check-in hall first.', tests: ['Walk the hall', 'The islands and their desks', 'Day and night'], href: '/playground/airport.html' },
    { title: 'Plane', blurb: 'The regional jet on its stand, in the colours of four airlines: up its stairs, through a cabin of 86 seats made and lit here, forward to the flight deck.', tests: ['From every side', 'Walk aboard', 'Change the airline', 'The hour and the lamps'], href: '/playground/plane.html' },
  ]),
  family('Railway', 'The track and the train, on open ground.', [
    { title: 'Train', blurb: 'The ballast with real depth on any slope, stones that have rolled off it, and the modelled track, on the game\'s own ground and light. The Pesa Link to drive, its line to edit, and a new station to walk round: buy a ticket, pass the gates, board.', tests: ['The station, day and night', 'Walk round it', 'Drive the train', 'Edit the line'], href: '/playground/train.html' },
  ]),
  family('Power', 'The high-voltage grid, on open ground.', [
    { title: 'Power grid', blurb: 'Lattice towers in eight shapes, the wires between them, and substations laid out from a few settings: how many lines, which transformers, by cable or overhead. Every tower and every device in a yard can be picked, moved or taken out.', tests: ['Towers for one line and two', 'Tabora No. 2 and a 161 kV yard', 'Lines that end on a yard\'s gantry', 'Floodlights at night', 'What an agent calls'], href: '/playground/grid.html' },
  ]),
  family('On the screen', 'What is drawn over the view while playing.', [
    { title: 'Panels', blurb: 'Six panels made as files alone, with nothing but sample data behind them: a bag with details, a shop, a timed talk, things to do under tabs, a race\'s dial, and results that count up. With keys, a gamepad or a mouse, wide or as narrow as a phone.', tests: ['Every panel', 'Keys alone', 'A phone\'s width', 'Two thousand rows'], href: '/playground/panels.html' },
  ]),
  family('Places', 'One place at a time, in the game\'s materials, nothing of the city round it.', [{ title: 'Beach bars', blurb: 'Any bar of Labadi or Laboma, by day or at night, from its counter, its shelves and the sand.', tests: ['The preset views', 'Day and night', 'A bar just built (&model=)'], href: '/playground/bar.html' }, { title: 'Mall', blurb: 'Inside Chale City Mall: every shop on the ground floor, walked through by day or at night. The clothes, phone and computer shops are stocked; the rest stand empty for now.', tests: ['Walk in at any door', 'Go to a shop by name', 'From above, ceilings off'], href: '/playground/mall.html' }]),
  family('Vehicles', 'What the street\'s vehicles are made of, one at a time on open ground.', [
    { title: 'Car interiors', blurb: 'The new insides, fitted to their cars: the dash, the wheel, the seats, the doors and the roof, from any seat or with everything open, by day or at night, with a driver in, beside what the game has today. The tools that say which triangles are a door, a lid, a bumper or a side mirror open from here too.', tests: ['Doors, boot, bonnet', 'Parts, doors and cuts', 'Close up', 'Day and night'], href: '/playground/interiors.html' },
    { title: 'Fire and explosions', blurb: 'A car smoking, catching fire and blowing up, its burnt shell, soot on the ground and on a wall, sparks from a bare rim, five in a row, by day or at night.', tests: ['Smoke, fire, blast', 'Five in a row', 'Step through a blast', 'Day and night'], href: '/playground/fire.html' },
    { title: 'Car radio', blurb: 'The dial and its stations, the player\'s own songs, how it sounds from the driver\'s eyes, from behind and from beside the car, and what the dashboards show.', tests: ['Tune, louder, off', 'Add your own songs', 'From beside it, a door open', 'A trotro passing'], href: '/playground/radio.html' },
    { title: 'Fuel and workshops', blurb: 'A station to fill up at, with the pump\'s reading, and the workshops that mend, wash, change tyres and respray, one of each trade.', tests: ['Fill up, a can', 'Repair, tyres, wash', 'Respray in any colour and finish'], href: '/playground/services.html' },
  ]),
);
