# Importing models

Bring in models from Blender or any other program.

## What Clay takes

A `.glb` file, or a `.gltf` with everything inside it, 64 MB at most. If your program makes a `.gltf` with other files beside it, export one `.glb` instead. From Blender: **File ▸ Export ▸ glTF 2.0**, with the format **glTF Binary**.

## Bringing one in

1. In the list at the left, open **Project**.
2. Press **+** beside **Files**, and pick the file.
3. It is in **Assets** now, under your project's own. Place it like any other.

You can also open **Drive**, choose **Open a folder**, and take files from there. Nothing in the folder is part of your project until you import it.

## Its own copy, or the original

- **Embed**, what you get unless you choose, keeps a copy in your project. If the original changes, Clay tells you there is a newer one, and you decide.
- **Link** follows the original. Save it in Blender, and it changes in Clay.

If you work with others or move your project to another computer, use Embed. A linked file is found only on the computer that has it.

## Good to know

- One metre in your program is one metre in Clay.
- Rename a file in Clay and everything you placed of it stays.
- A model with very many triangles slows the game. Bring them down in your program first, or with **Remesh** in the [model editor](/docs/building-models/).
- Plugins can teach Clay other kinds of files. See [Plugins](/docs/plugins/#a-file-of-your-own-kind).
