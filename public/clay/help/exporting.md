# Exporting a game

Exporting makes a game out of your project: for the web, the Mac or Windows. Whoever plays it does not need Clay.

## Making one

1. Stand where the game should begin. The view you have now is the first thing players see.
2. Open **Clay ▸ Builds**.
3. Switch on what it is for.
4. Press **Export** beside it. Clay saves first, then builds.

The game is in the folder `builds` in your project. On the same page you can give it an **Icon** and a **Loading picture**.

## For the web

`builds/web` is a folder of plain files. Put it on any web server, in a folder of its own if you like, and share the address. It plays on computers and phones.

It has to come from a web server. Opened straight from the folder, a browser will not start it.

## For the Mac

`builds/mac` has an app of about 270 MB. It can be made only on a Mac. It is not signed, so Apple warns whoever opens it the first time. They allow it in **System Settings ▸ Privacy & Security**.

## For Windows

`builds/windows` has a folder of about 380 MB with a program in it. It can be made on any computer. The first time, Clay fetches 159 MB from Electron's page on GitHub. Send the whole folder, not just the program. Windows may warn whoever opens it, since it is not signed.

## What players get

- They look round by dragging, and move with the keys, or with a stick on the screen of a phone.
- **Esc**, or the menu button, pauses. The menu has settings, keys they can change, and photo mode.
- The game picks a quality for their computer the first time. They can choose another.

Scripts run as they do when you press Play. Your scripts' text is in the game's folder, so keep passwords and other secrets out of them.

## Xbox and PlayStation

Clay cannot build for them yet.
