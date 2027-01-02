# Your first project

An empty floor becomes a small game: one thing in it, a script that turns it, and a folder you can put on the web. It takes about ten minutes, and you need not know how to program.

You need Clay. If you do not have it yet, [get it here](/download/).

## 1. Make a project

Open Clay. Type a name where it says **Name of the new project**, and press **New project**.

![Clay's first page, with My world typed as the name of the new project](first-1-start)

Your project opens: a floor, a sky and a sun. In the desktop app it is a folder in **Documents ▸ Clay**, and everything you make is in that folder.

## 2. Look round

| To | Do this |
|---|---|
| Turn round | drag |
| Move across | drag with the right button |
| Go nearer, or back | turn the wheel |

## 3. Put something in it

1. In the strip of tools at the left of the view, press the last one, **Place Asset**. The library opens.
2. Pick **Water Tower**, and press **Place**.
3. Click on the floor. There it stands. Press <kbd>Esc</kbd> when you have enough of them.

![The library, with the water tower picked](first-2-assets)

Put it somewhere else with <kbd>M</kbd>, turn it with <kbd>R</kbd>, stretch it with <kbd>S</kbd>. <kbd>⌘ Z</kbd> takes back what you did last.

## 4. Make it do something

1. Press **+** in the top bar and choose **Scripts**.
2. Press **+** over the list. Call it `spin`, leave **Turning** picked, and press **Create**.
3. Save it with <kbd>⌘ S</kbd>.

![A new script, named spin, that starts as Turning](first-3-new-script)

This is all of it:

```js spin.js
import { Script, prop } from 'clay/script';

export default class Spin extends Script {
  static props = { speed: prop.number(45, { min: -360, max: 360, unit: 'degrees a second' }) };

  update(dt) {
    this.thing.turn += this.props.speed * dt;
  }
}
```

Now put it on the tower. Go back to your world with its tab in the top bar, click the tower, and at the right, under **Scripts**, choose `spin` beside **Add**.

## 5. Play

Press **Play**. The tower turns. Change **speed** at the right while it plays, and it turns faster.

![The tower turning while the project plays, with its speed at the right](first-4-playing)

Press **Stop**, and all is back where it was. Playing never changes your project.

## 6. Give it to somebody

Open **Clay ▸ Builds** and press **Export** beside **Export for the web**. Clay saves, and makes the folder `builds/web` in your project: about 8 MB for this one. Put that folder on any web server, and whoever has its address can play.

> It has to come from a web server. Opened straight from the folder, a browser will not start it.

## Where to go next

- [Scripts](/docs/scripts/): doors that open, lamps that flicker, a score.
- [Plugins](/docs/plugins/): tools of your own in the editor.
