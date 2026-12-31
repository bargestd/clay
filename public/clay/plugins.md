# Plugins

A plugin adds tools and panels to the editor itself. Everybody in the project has them while they work. (To make a thing in the world do something when it is played, write a script instead.)

## Your first one

Open **Plugins** from the **+** in the top bar, press **+** in its list and call it `ama.row`: your name, a dot, and what it is. It is two files. `plugin.json` says what it is and what it asks for:

```json row/plugin.json
{
  "id": "ama.row",
  "name": "Row of things",
  "version": "1.0.0",
  "api": "1",
  "about": "Drag a line on the ground, and it is filled with copies of a model.",
  "permissions": ["world:read", "world:edit"]
}
```

`main.js` is what it does:

```js row/main.js
export default (clay) => {
  let asset = '', gap = 5, models = [];

  clay.tools.add({
    id: 'row',
    name: 'Row of things',
    icon: 'M3 9h4v6H3zM10 9h4v6h-4zM17 9h4v6h-4z',
    hint: 'drag a line on the ground',
    options: async () => {
      models = await clay.assets.list();
      asset ||= models[0]?.id;
      return [
        clay.ui.select('Model', asset, models.map((m) => ({ value: m.id, label: m.name })), (v) => { asset = v; }),
        clay.ui.slider('Gap', gap, { min: 1, max: 50, step: 1, unit: 'm' }, (v) => { gap = v; }),
      ];
    },
    onDrag(way) {
      const a = way[0], b = way[way.length - 1], long = Math.hypot(b.x - a.x, b.y - a.y), n = Math.floor(long / gap);
      return clay.world.edit('Row of things', (w) => {
        for (let i = 0; i <= n; i++) w.add({ asset, x: a.x + (b.x - a.x) * i * gap / long, y: a.y + (b.y - a.y) * i * gap / long });
      });
    },
  });
};
```

It runs at once. Go back to the world, take **Row of things** at the foot of the toolbox, choose a model in the bar over the view, and drag. One undo takes the whole row back. Save a change to the plugin, and it starts again with what is new.

## Changing the world

Everything is changed inside `clay.world.edit`. Its name is what the history says. If anything in it is wrong, none of it happens. It is an edit like one made by hand: what somebody else holds stays theirs, and whoever may only look still changes nothing.

`x` is metres east of the middle of the world and `y` metres north. `z` is metres over the ground, and `turn` is in degrees.

## A panel

`show` gives what is in the panel now. After anything in it is used, Clay asks for it again, so keep what you know in variables and say how things stand.

```json scatter/plugin.json
{
  "id": "ama.scatter",
  "name": "Scatter",
  "version": "1.0.0",
  "api": "1",
  "about": "Turns and sizes what is picked, each a little differently.",
  "permissions": ["world:read", "world:edit"]
}
```

```js scatter/main.js
export default (clay) => {
  const { ui } = clay;
  let by = 0.2;

  clay.panels.add({
    id: 'scatter',
    title: 'Scatter',
    icon: 'M3 4h5v5H3zM14 3h3v3h-3zM12 11h7v7h-7zM5 15h3v3H5z',
    async show() {
      const picked = await clay.world.picked();
      return [
        ui.section('Scatter', [
          ui.row('Picked', picked.length),
          ui.slider('Size differs by', by, { min: 0, max: 1, step: 0.05 }, (v) => { by = v; }),
          ui.button('Scatter them', () => clay.world.edit('Scatter', (w) => {
            for (const t of picked) w.change(t.id, { turn: Math.random() * 360, size: 1 + (Math.random() * 2 - 1) * by });
          })),
        ]),
      ];
    },
  });
  clay.on('pick', () => {});
};
```

`clay.on('pick', …)` is told whenever something else is picked; the panel is asked for again after it.

## A file of your own kind

An importer adds to what the Import buttons take. This one reads a list of places, a line each: model, x, y.

```json places/plugin.json
{
  "id": "ama.places",
  "name": "List of places",
  "version": "1.0.0",
  "api": "1",
  "about": "Import a .csv of models and where they stand.",
  "permissions": ["world:edit"]
}
```

```js places/main.js
export default (clay) => {
  clay.importers.add({
    id: 'csv',
    name: 'List of places',
    ends: ['.csv'],
    async onFile({ name, text }) {
      const rows = text.trim().split('\n').map((l) => l.split(',').map((c) => c.trim()));
      const made = await clay.world.edit(`Import ${name}`, (w) => {
        for (const [asset, x, y] of rows) w.add({ asset, x: Number(x), y: Number(y) });
      });
      clay.say(`${made.length} placed from ${name}`);
    },
  });
};
```

## What it may do

A plugin can do only what its `plugin.json` asks for, and an admin or an owner has allowed:

- `world:read`: see what is placed in the world
- `world:edit`: add, change and remove things in it
- `assets:add`: add models to the project
- `"network": ["api.example.com"]`: send to and read from the sites it names, and no others

Anything else is refused, and the plugin's error says which permission is missing. If a new version asks for more, it waits until that is allowed too.

A plugin runs shut in: it has no page, no files, no network and no storage but what is given to it as `clay`. So there is no `document` or `fetch` in it, and it is one file: put everything into `main.js`. One that does not answer for five seconds is stopped, and the editor goes on.

An admin or an owner can **trust** a plugin. It then runs in the page itself and could reach whatever they can. Trust only what you wrote or have read.

## Adding somebody else's

Press **Add a plugin from its files** over the list, and pick its `plugin.json` and `main.js` together. Nothing runs until **Allow and run** is pressed. Its files are then in the project's folder, under `plugins`, and go wherever the project goes.

## Which parts stay

The **Reference** marks each part. What is **stable** works the same through every version 1. What is on **trial** may still change.
