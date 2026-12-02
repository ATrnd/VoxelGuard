# The next changes, in order

## 1. Unique order references

**Promoted from owed work because it now costs something every time.** Order
references restart at `order-1` each session, so a live round must press Pay
once for every order the ledger already holds before one goes through. That was
one wasted press in `agent-delivery` and two in `hash-chain-log`, and it grows
by one per live round. A player meeting it would see their first purchase
refused for a reason they cannot act on.

The generator is three lines; the work is the test refactor. See
`handoff/obligations.md`, "Owed before the real game page".

## 2. `browser-reported-log`

The browser's half of the trust trail, and the second of the three log changes.
The append route that stamps the source and refuses a caller that tries to
claim one, the player-action payloads, the recorder that subscribes to the
runtime, and the readout showing both sources. It also has to answer what ties
a browser-reported pick to the server-observed verification that followed it —
see the deferred question in `handoff/obligations.md`.

## 3. `log-anchor`

The latest hash written to Concordium with `register-data`, together with the
order reference. This is what makes an intact verdict mean more than
internally consistent: until the hash is somewhere its holder cannot rewrite, a
rehashed suffix reads as intact.

## 4. Age verification

A real unlock gating other, locked features.

## 5. The real game page

The player-facing interface. **`handoff/obligations.md` has a phase of work
owed before it**, and item 1 above is the first of it.
