# Two of you, or more

Work in the same world at the same time. The project stays on one machine, the host, and the others join it. There is no account to make.

Working together is new. It was tried with two Clays on one Mac, and not yet between two real machines. If something does not work, [tell us](https://github.com/bargestd/clay/issues).

## Before you start

- Everybody needs the same version of Clay.
- The machine with the project has to be on, with the project open, while others work.
- You should all be on the same network, at home or in an office. Across the internet, see "Across the internet" below.

## Invite somebody

On the machine that has the project:

1. Open the project and press **Share**.
2. Turn on **Other machines**. Do this before you invite.
3. Type a name, choose what they may do, and press **Invite**.
4. Copy the address it shows, and send it to them. It is shown once, and lets in whoever has it, so send it to them alone.

On theirs:

1. Open Clay, to the page with their projects.
2. Press **Join**, and paste the address.

You see each other in the world from then on, and everything is saved as you work.

## What each may do

- **Viewer**: looks round, and changes nothing.
- **Builder**: builds, and puts scripts that are there on things.
- **Admin**: writes scripts and plugins too, invites viewers and builders, and settles who holds what.
- **Owner**: everything, and decides who is an admin or an owner.

Whoever is at the machine that has the project is always an owner. Change what somebody may do under **Share ▸ People**.

## Who works where

The first to change something in a block holds it. Until they let it go, only they change what is in it. Nobody undoes anybody else's work that way.

- **Share ▸ Blocks** shows who holds what. Let yours go there when you are done.
- To change something in a block somebody else holds, ask for it. What you made waits under **Waiting** for their yes.
- A road or a river can cross many blocks, so it is held by itself.
- If somebody is away for half an hour, others may take over what they held. Admins and owners may at any time.
- A change that was refused is not lost. It is kept for you under **Waiting**.

## When something goes wrong

Clay keeps the world as it was every ten minutes while you work. **Share ▸ Backups** lists them, and **Bring back** returns to one, for everyone. What you have now is kept first. **Share ▸ History** says who had which block, and when.

## Sign in with Google

If you would rather invite people by their Google address, or a whole company at once as `@example.com`, press **Set up** beside **Sign in with Google**. Your company makes its own sign-in with Google, and Clay walks you through it. This has not yet been tried against Google itself.

## Across the internet

Others reach the host at port 5281, encrypted. On one network that works by itself. From outside, your router or firewall has to let that port through to the host. A private network (a VPN) that all of you are on needs no change to the router. For a team that is always apart, a [server of your own](/docs/own-server/) is better.
