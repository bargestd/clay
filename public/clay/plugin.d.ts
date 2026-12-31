// All a Clay plugin can do. plugins.md beside this is the guide.
//   stable: it stays as it is through every version 1.   trial: it may still change; use it and say what you miss.
// Whatever gives a Promise can be waited for with await. x is metres east of the middle of the world, y metres north, z metres over the ground.

/** main.js: export default (clay) => { ... } */
export type Plugin = (clay: Clay) => void | Promise<void>;

export interface Clay {
  /** its id and version, as plugin.json has them */
  readonly id: string;
  readonly version: string;

  tools: {
    /** a tool in the toolbox. (stable) */
    add(tool: Tool): Promise<void>;
  };
  panels: {
    /** a panel in the dock. (stable) */
    add(panel: Panel): Promise<void>;
    /** your panels are asked for again. Clay does it by itself after anything in one was used, after your tools and after your edits */
    renew(): Promise<void>;
  };
  importers: {
    /** a kind of file the Import buttons then take. (trial) */
    add(importer: Importer): Promise<void>;
  };

  world: {
    /** what is placed, or only some of it. Needs world:read. (stable) */
    things(which?: { ids?: string[]; name?: string; asset?: string; near?: { x: number; y: number; within: number } }): Promise<Thing[]>;
    thing(id: string): Promise<Thing | undefined>;
    /** what is picked in the editor. Needs world:read */
    picked(): Promise<Thing[]>;
    pick(ids: string[]): Promise<void>;
    /** how high the ground is there (m). Needs world:read */
    height(x: number, y: number): Promise<number>;
    /** of many places at once, 10,000 at most */
    heights(places: Place[]): Promise<number[]>;
    /**
     * Changes the world: all of it, or none if anything in it is wrong. It is one step to undo, by the name you give it, and what others
     * hold stays theirs. 10,000 changes at most. Gives the ids of what was added, in order. Needs world:edit. (stable)
     */
    edit(name: string, change: (w: Edit) => void | Promise<void>): Promise<string[]>;
  };

  assets: {
    /** the models there are, those with all your words in their name, category or tags. Needs world:read. (stable) */
    list(words?: string): Promise<{ id: string; name: string; category: string }[]>;
    /** a .glb file's bytes made a model of the project; its id. Needs assets:add. (trial) */
    add(name: string, glb: ArrayBuffer | Uint8Array): Promise<string>;
  };

  net: {
    /** asks a site named under "network" in plugin.json, over https, with none of the person's own sign-ins. The site has to allow it. (trial) */
    fetch(url: string, how?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }): Promise<{ ok: boolean; status: number; bytes: Uint8Array; text(): string; json(): any }>;
  };

  /** kept on this computer, for this project: 100 KB at most. (stable) */
  keep: { get(name: string): Promise<any>; set(name: string, value: any): Promise<void> };

  /** what panels and a tool's options are made of. (stable) */
  ui: {
    section(title: string, items: Item[]): Item;
    slider(label: string, value: number, how: { min: number; max: number; step?: number; unit?: string; hint?: string }, onChange: (value: number) => void): Item;
    select(label: string, value: string, options: (string | { value: string; label: string })[], onChange: (value: string) => void): Item;
    toggle(label: string, value: boolean, onChange: (value: boolean) => void): Item;
    /** a colour, '#rrggbb' */
    color(label: string, value: string, onChange: (value: string) => void): Item;
    text(label: string, value: string, onChange: (value: string) => void): Item;
    button(label: string, onClick: () => void): Item;
    /** a name and its value, to read */
    row(label: string, value: string | number): Item;
    note(text: string): Item;
  };

  /** 'pick': what is picked changed, with its ids. 'change': something in the world did. Needs world:read. (stable) */
  on(event: 'pick', then: (ids: string[]) => void): Promise<void>;
  on(event: 'change', then: () => void): Promise<void>;
  /** a line under the view */
  say(text: string): Promise<void>;
}

export interface Tool {
  /** small letters, figures and dashes */
  id: string;
  name: string;
  /** the path of an SVG 24 across, drawn as a line: 'M4 12h16' */
  icon?: string;
  /** how it is used, shown beside its options */
  hint?: string;
  /** how wide the ring round the pointer is (m); 1 if you say nothing */
  radius?: number;
  /** the ground was pressed */
  onClick?(at: Point, how: { shift: boolean }): void;
  /** the ground was dragged over: the way it went, once the button is up */
  onDrag?(way: Point[], how: { shift: boolean }): void;
  /** its settings, in the bar over the view: the first four sliders and selects */
  options?(): Item[];
}
export interface Panel {
  id: string;
  title: string;
  icon?: string;
  /** what is in it now */
  show(): Item[] | Promise<Item[]>;
}
export interface Importer {
  id: string;
  name: string;
  /** what its files end in: ['.csv'] */
  ends: string[];
  onFile(file: { name: string; text: string; bytes: Uint8Array }): void;
}

export interface Point { x: number; y: number }
export type Place = Point | [number, number];
export interface Thing {
  readonly id: string;
  name: string;
  /** which model it is */
  asset: string;
  x: number;
  y: number;
  /** over the ground (m) */
  z: number;
  /** degrees, the other way from the clock */
  turn: number;
  /** 1 is as it was made; three numbers where it is stretched: east, up, north */
  size: number | [number, number, number];
  hidden: boolean;
}
export interface Edit {
  add(thing: { asset: string; x: number; y: number } & Partial<Omit<Thing, 'id'>>): void;
  /** only what you name of it changes */
  change(id: string, to: Partial<Omit<Thing, 'id'>>): void;
  remove(id: string): void;
}
/** made with clay.ui */
export type Item = object;
