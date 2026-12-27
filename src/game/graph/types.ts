// The game's node graphs (docs/game/graphs.md): the file format and what a node type is.
//
// A graph is JSON written for people and AI alike: nodes with stable type ids and the constants of their inputs, links
// as "node.pin -> node.pin" strings, positions optional (the editor lays out a graph that has none). It compiles to a
// TypeScript module (compile.ts) that runs in the game worker against the game's API (runtime.ts Ctx): no interpreter.

/** what flows along a wire. `exec` is the white one: when; the rest carry values */
export type PinType = 'exec' | 'bool' | 'int' | 'float' | 'vec3' | 'string' | 'vehicle' | 'person' | 'enum';

export type Value = number | boolean | string | [number, number, number];

export interface PinDef {
  name: string;
  type: PinType;
  doc: string;
  /** the value an unlinked input takes */
  default?: Value;
  /** an enum pin's choices */
  values?: readonly string[];
  /** a constant only: it cannot take a wire (an event's filter, a variable's name) */
  constant?: boolean;
}

export interface NodeInst {
  id: string;
  type: string;
  /** constants for inputs that have no wire */
  in?: Record<string, Value>;
  /** a note on what it is for */
  doc?: string;
}

export interface GraphFile {
  /** the graph's id: lower case, dotted (vehicle.enter-exit) */
  graph: string;
  title?: string;
  doc?: string;
  /** the editor's entity kinds this graph is about (grass, sound ...): the Graphs tab lists it with the entity's own
   *  settings when one of them is selected (Kobina, 12 Dec 2026) */
  for?: string[];
  /** variables the graph keeps between events */
  vars?: Record<string, { type: Exclude<PinType, 'exec' | 'enum'>; value?: Value; doc?: string; /** kept in a saved game (src/game/kit/saves.ts) */ save?: boolean }>;
  nodes: NodeInst[];
  /** "from.pin -> to.pin": an output to an input */
  links: string[];
  /** where the editor draws each node; optional */
  layout?: Record<string, [number, number]>;
  /** the editor's comment boxes (titled frames round nodes); the compiler does not read them */
  comments?: GraphComment[];
}

/** a comment box: its title, where it stands and its size [x, y, w, h], its colour (Kobina, 12 Dec 2026) */
export interface GraphComment { id: string; text: string; at: [number, number, number, number]; colour?: string }

export type Kind = 'event' | 'exec' | 'pure' | 'flow';

/** what a node type's code generator is given (compile.ts) */
export interface Gen {
  readonly id: string;
  /** an input's value as an expression: its wire's, else its constant, else its default */
  in(pin: string): string;
  /** a constant as written (enum names, a variable's name) */
  value(pin: string): Value | undefined;
  /** the module-level slot that holds an output of an event or exec node */
  out(pin: string): string;
  /** the statements that follow an exec output (none when it has no wire) */
  then(pin?: string): string;
  /** a function holding what follows an exec output (after `before`), to run later: its name */
  later(pin: string, before?: string): string;
  /** a module-level variable of this node, kept between runs: its name */
  state(name: string, init: string): string;
  /** a scratch vec3 of this node: its name */
  vec(name: string): string;
  /** the exec input this run came in by (a node with several: do once's reset) */
  readonly entry: string;
}

export interface NodeDef {
  type: string;
  title: string;
  category: string;
  doc: string;
  kind: Kind;
  inputs: readonly PinDef[];
  outputs: readonly PinDef[];
  /** an event: the runtime's event, the key its handlers are filed under (from the node's constants), and the
   *  event's arguments in order, each to an output (a vec3 output takes three) */
  event?: { name: string; key?: (n: NodeInst) => string; args: readonly string[] };
  /** exec and flow: the statements */
  emit?: (g: Gen) => string;
  /** pure: an output's expression */
  expr?: (g: Gen, out: string) => string;
  /** costs something worth knowing per call (a cast through the world, a spawn) */
  cost?: string;
}
