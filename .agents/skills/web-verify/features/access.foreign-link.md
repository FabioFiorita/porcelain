# access.foreign-link

A pairing link whose installation id is not this server's is refused after the web reads the real server's health: the not-paired page says the link was made for a different installation, and no device is paired.

## How to get to it (user POV)

- Open a pairing link (`/pair#c=<code>&e=<installation id>`) made by another Porcelain installation.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`access-foreign-link.e2e.ts` opens a link made for another installation and checks the refusal and that no device was paired. By hand, open `/pair#c=not-for-this-server&e=00000000-0000-4000-8000-000000000000`.

Not in the test: in a browser that was already paired, `/` still opens the workspace after the refusal.

### Observable proof

Record health plus refusal with zero pairing POSTs and no new `$C server devices` entry.

## Gotchas

- Quote URLs containing `&`/`#`. Both c/e must be nonempty; otherwise expect “That link carried no pairing code.”
- A paired browser also renders foreign-link refusal; use the alert/network/device readback, not just the not-paired heading.
- Testing the right-installation/wrong-code variant needs this fixture's environment ID from health.
