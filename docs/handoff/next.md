# The next changes, in order

## 1. `browser-reported-log`

The browser's half of the trust trail, and the second of the three log changes.
The append route that stamps the source and refuses a caller that tries to
claim one, the player-action payloads, the recorder that subscribes to the
runtime, and the readout showing both sources. It also has to answer what ties
a browser-reported pick to the server-observed verification that followed it —
see the deferred question in `handoff/obligations.md`.

## 2. `log-anchor`

The latest hash written to Concordium with `register-data`, together with the
order reference. This is what makes an intact verdict mean more than
internally consistent: until the hash is somewhere its holder cannot rewrite, a
rehashed suffix reads as intact.

## 3. Age verification

A real unlock gating other, locked features.

## 4. The real game page

The player-facing interface. **`handoff/obligations.md` has a phase of work
owed before it** — now one item, orders surviving a page reload, whose
precondition `unique-order-refs` has just met.
