# Install Clay

Clay is an app for the Mac, free, with nothing to sign up for.

## You need

A Mac with macOS 13 or later.

There is no installer for Windows or Linux yet. Games you make on a Mac can be exported for Windows all the same.

## Put it on your Mac

1. [Download Clay](/download/). Choose the file for your chip: **Apple menu ▸ About This Mac** says **Chip** for an Apple one and **Processor** for an Intel one.
2. Open the file, and drag Clay onto **Applications**.
3. Open Clay. Your Mac says it could not check who made it, because Clay is not signed with Apple yet. Press **Done**.
4. Open **System Settings ▸ Privacy & Security**, scroll to where it speaks of Clay, and press **Open Anyway**.

You do the last two steps once.

## Where your work is

Each project is a folder in **Documents ▸ Clay**. Copy the folder and you have copied the project. To work on a project that is somewhere else, drop its folder on Clay's icon.

## New versions

Clay looks for a newer version each time it opens, and tells you. Nothing is fetched until you press **Update**. Your projects are not touched.

## Take it off

Drag Clay from **Applications** to the Bin. Your projects stay in **Documents ▸ Clay** until you delete them yourself.

## From the code

Clay's code is [on GitHub](https://github.com/bargestd/clay). To run it from there you need [Node](https://nodejs.org) 22.12 or later and [Rust](https://rustup.rs).

```bash
git clone https://github.com/bargestd/clay
cd clay
npm install
npm run build:host
npm run host
```

The last line prints an address. Open it in a browser, and you have the editor.

> Some of the editor's pictures are not in the code on GitHub yet, so a few of the library's models look plain in a Clay you build yourself. The app you download has them all.
