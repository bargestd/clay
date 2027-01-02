# Trigger areas

An area is a shape on the ground that notices who comes in and who goes out. Use one to greet the player, to start something, or to change the camera.

## Drawing one

1. Choose **Trigger Area** in the toolbox, under **Scene**.
2. Click round its edge. **Enter** or a double-click closes it.
3. Give it a name in the list.

It is seen in the editor only, never in the game.

## Who it notices

In Properties, switch on those it should notice. In a project of your own that is **The player**: whoever plays. **Down to** and **Up to** say how low and how high it reaches.

## Making something happen

Under **Scripts** in Properties, put on a script made for an area. The ready one called **An area** says a welcome, and a goodbye. How to write your own is in [Scripts](/docs/scripts/#an-area-who-came-in-who-went-out).

## The camera in it

Turn on **Sets the camera**. While the player is in the area the view can be wider or closer, and can shake. **Takes** is how many seconds the change lasts. Out of the area, the camera is as it was.
