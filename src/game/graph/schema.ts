// What an AI (or a person) needs to write a graph without the editor, made from the node library itself so it can
// never disagree with it: a JSON Schema for the file (docs/game/graph.schema.json: each node type with the constants
// its inputs take) and a catalogue (docs/game/nodes.md: every node, its pins, their types and defaults).
import { NODES } from './nodes';
import type { NodeDef, PinDef, PinType } from './types';

const VALUE: Record<PinType, object> = {
  exec: {}, bool: { type: 'boolean' }, int: { type: 'integer' }, float: { type: 'number' }, string: { type: 'string' },
  vec3: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 }, vehicle: { const: -1 }, person: { const: -1 }, enum: { type: 'string' },
};

function pinSchema(p: PinDef): object {
  const base = p.type === 'enum' ? { type: 'string', enum: p.values } : VALUE[p.type];
  return { ...base, description: p.doc + (p.default !== undefined ? ` (default ${JSON.stringify(p.default)})` : '') };
}

export function graphSchema(): object {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://accra-flight/graph.schema.json',
    title: 'Accra Flight game graph',
    description: 'A node graph of the game (docs/game/graphs.md). Nodes by type with constants for unlinked inputs; links as "node.pin -> node.pin" from an output to an input; compiled by `npm run graphs`.',
    type: 'object',
    required: ['graph', 'nodes', 'links'],
    additionalProperties: false,
    properties: {
      $schema: { type: 'string' },
      graph: { type: 'string', pattern: '^[a-z][a-z0-9-]*(\\.[a-z0-9-]+)*$', description: 'the graph id, e.g. "vehicle.enter-exit"' },
      title: { type: 'string' },
      doc: { type: 'string' },
      for: { type: 'array', items: { type: 'string' }, description: 'the editor\'s entity kinds this graph is about: the Graphs tab lists it when one of them is selected' },
      vars: {
        type: 'object',
        description: 'variables kept between events, read with var.get and written with var.set',
        additionalProperties: {
          type: 'object', required: ['type'], additionalProperties: false,
          properties: { type: { enum: ['bool', 'int', 'float', 'vec3', 'string', 'vehicle', 'person'] }, value: {}, doc: { type: 'string' }, save: { type: 'boolean', description: 'kept in a saved game (not a vehicle or a person)' } },
        },
      },
      nodes: {
        type: 'array',
        items: {
          type: 'object', required: ['id', 'type'],
          properties: { id: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_]*$' }, type: { enum: NODES.map((n) => n.type) }, in: { type: 'object' }, doc: { type: 'string' } },
          allOf: NODES.map((n) => ({
            if: { properties: { type: { const: n.type } } },
            then: {
              properties: {
                in: {
                  type: 'object', additionalProperties: false,
                  properties: Object.fromEntries(n.inputs.filter((q) => q.type !== 'exec').map((q) => [q.name, pinSchema(q)])),
                },
              },
            },
          })),
        },
      },
      links: { type: 'array', items: { type: 'string', pattern: '^\\s*[A-Za-z]\\w*\\.[A-Za-z]\\w*\\s*->\\s*[A-Za-z]\\w*\\.[A-Za-z]\\w*\\s*$' } },
      layout: { type: 'object', additionalProperties: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } },
      comments: {
        type: 'array',
        description: 'the editor\'s comment boxes, titled frames round nodes; not compiled',
        items: {
          type: 'object', required: ['id', 'text', 'at'], additionalProperties: false,
          properties: { id: { type: 'string' }, text: { type: 'string' }, at: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4, description: '[x, y, width, height]' }, colour: { type: 'string' } },
        },
      },
    },
  };
}

const pinLine = (p: PinDef) => `\`${p.name}\` ${p.type === 'enum' ? `one of ${p.values!.map((v) => `\`${v}\``).join(', ')}` : p.type}${p.constant ? ' (a constant)' : ''}${p.default !== undefined ? `, default \`${JSON.stringify(p.default)}\`` : ''}: ${p.doc}`;

function entry(n: NodeDef): string {
  const ins = n.inputs, outs = n.outputs;
  return [
    `### \`${n.type}\`: ${n.title}`,
    '',
    n.doc + (n.cost ? ` Cost: ${n.cost}.` : ''),
    '',
    ...(ins.length ? ['Inputs:', ...ins.map((p) => `- ${pinLine(p)}`), ''] : []),
    ...(outs.length ? ['Outputs:', ...outs.map((p) => `- ${pinLine(p)}`), ''] : []),
  ].join('\n');
}

export function catalogue(): string {
  const cats = [...new Set(NODES.map((n) => n.category))];
  return [
    '# Game graph nodes',
    '',
    'Written by `npm run graphs -- --schema` from `src/game/graph/nodes.ts`: do not edit. How graphs work and an example: `docs/game/graphs.md`.',
    '',
    'Pins: `exec` wires say when (white); the rest carry values: `bool`, `int`, `float`, `vec3` (`[x, y, z]`, three.js axes: x east, y up, z south), `string`, `vehicle` and `person` (handles; -1 is none), and enums (a fixed set of names). An `int` may go into a `float`. An exec output goes to one input (use `flow.sequence` to fan out); a value output may go to many.',
    '',
    ...cats.flatMap((c) => [`## ${c}`, '', ...NODES.filter((n) => n.category === c).map(entry)]),
  ].join('\n');
}
