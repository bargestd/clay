// The physics playgrounds' hub, /playground.html (dev only): every playground page, one subject each, so a test and the
// numbers that tune it are seen on their own (Kobina, 27 Oct 2026: "maybe I chose what I want to test and tune then I
// see things related to that only not everything mixed up. add different pages. all these pages are for dev only").
// Two families: the game's physics as it plays now (wasm/accra-phys, src/playground/subjects.ts), and the engine's
// new physics (engine/physics, its own pages under engine/physics/playground).
import { SUBJECTS } from './subjects';
import './hub.css';

interface Card { title: string; blurb: string; tests: string[]; href?: string; state?: string }

const ENGINE: Card[] = [
  {
    title: 'Impacts',
    blurb: 'Rigid bodies on a plain floor, one scene at a time: materials bouncing and sliding, stacks, walls, dominoes, a wrecking ball, projectiles, explosions, a bridge that breaks.',
    tests: ['Bounce = e² h per material', 'Friction ramp vs atan(μ)', 'Momentum passed on'],
    href: '/engine/physics/playground/impact.html',
  },
  {
    title: 'Ragdoll',
    blurb: 'Flat dummy people and animals with muscles and a nervous system: standing, balance and stepping, pushes, falls, reactions, mocap blended with physics.',
    tests: ['Standing on muscles alone', 'Pushes and stepping, a push battery', 'Falls and getting up', 'Hits, animals'],
    href: '/engine/physics/playground/ragdoll.html',
    state: 'Stands; steps out of shoves to 60 N s from any side; falls, lies a few seconds, gets up (Mixamo get-ups); animals scramble up',
  },
  {
    title: 'Vehicle crashes',
    blurb: 'Flat dummy bicycles, motorcycles, cars and trucks: crumple zones, what breaks off, riders and people struck.',
    tests: ['Crush depth at 56 km/h', 'Riders thrown', 'Pedestrian impacts'],
    state: 'Planned, after the ragdoll',
  },
];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function card(c: Card): HTMLElement {
  const box = el(c.href ? 'a' : 'div', `hub-card${c.href ? '' : ' off'}`);
  if (c.href && box instanceof HTMLAnchorElement) box.href = c.href;
  box.append(el('h3', '', c.title), el('p', '', c.blurb));
  const ul = el('ul', '');
  for (const t of c.tests) ul.append(el('li', '', t));
  box.append(ul);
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
head.append(el('h1', '', 'Physics playgrounds'), el('p', '', 'One subject a page: its test, its read-outs and only the numbers that act on it. Dev only: none of these pages is in the shipped game.'));
hub.append(
  head,
  family('The game\'s physics', 'What Accra Flight plays with now (wasm/accra-phys), on a test ground with the game\'s own people and vehicles. Changed numbers are kept in this browser, per page.',
    SUBJECTS.map((s) => ({ title: s.title, blurb: s.blurb, tests: s.tests, href: `/playground/${s.id}.html` }))),
  family('The engine\'s physics', 'The new physics sub-module (engine/physics), for this game and the next: flat dummies on a plain floor.', ENGINE),
);
