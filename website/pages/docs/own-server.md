# A company's own server

Run Clay on a server of your own, under a name of your own. Your people open it in a browser, with nothing to install, and your work never leaves your machines.

> This is for somebody who looks after servers. It runs on a Mac today. It has not been tried on Linux yet, and there is no ready-made package: you build it from the code.

## What you need

- A machine that stays on.
- A name for it, such as `clay.example.com`, and a certificate for that name.
- On that machine: [Node](https://nodejs.org) 22.12 or later, and [Rust](https://rustup.rs).

## Build it

```bash
git clone https://github.com/bargestd/clay
cd clay
npm install
npm run build:host
cd wasm
cargo build --profile native -p clay-host
cd ..
```

Some of the library's pictures are not in the code on GitHub yet, so a few of its models look plain on a server you build yourself.

## Start it

```bash
./wasm/target/native/clay-host --share --far=0.0.0.0:443 --cert=/etc/clay/cert.pem --cert-key=/etc/clay/key.pem --name=clay.example.com
```

It prints an address for this machine alone. That one is the owner's. Everybody else comes in at `https://clay.example.com`, with an invitation.

A system may keep port 443 for its administrator. Choose another, such as `--far=0.0.0.0:8443`, if it does. Every option is in [clay-host commands](/docs/clay-host/).

## Get in as the owner

The owner works as if at the server itself. From your own computer, open a tunnel:

```bash
ssh -L 5280:localhost:5280 you@clay.example.com
```

Then open the address the server printed. Make a project, press **Share**, and invite people. Invite yourself as well, as **Owner**, and you need the tunnel no more.

## Keep it running

- Have your system start the command when the machine starts.
- Give it a key of your own with `--key`, or the owner's address changes each time it starts. Treat the key as you would a password.
- Copy the `projects` folder somewhere else every day.
- When the certificate is renewed, start it again.

## Bring it up to date

Tell everybody, so that they have saved and left. Then:

```bash
git pull
npm install
npm run build:host
cd wasm
cargo build --profile native -p clay-host
```

Start it again, and have people load the page again.

## What goes over the network

Everything between people and your server is encrypted. Clay itself sends nothing to us or to anybody else. Two things reach outside, and only when you ask for them: sign-in with Google, if you set it up, and the first export of a Windows game, which fetches a file from GitHub.
