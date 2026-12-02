# The next changes, in order

## 1. `log-anchor`

The latest hash written to Concordium with `register-data`, together with the
order reference. This is what makes an intact verdict mean more than internally
consistent: until the hash is somewhere its holder cannot rewrite, a rehashed
suffix reads as intact, and the harness says so in those words.

It anchors a record that holds only `server-observed` entries, which is the
right half to pin down first — it is the half that needs no trust in the
browser. The entry vocabulary already names `browser-reported` without writing
it, so nothing here has to be revisited when the second writer arrives.

## 2. Age verification

A real unlock gating other, locked features.

## 3. `browser-reported-log`

**Lower priority: before the real game page only if time allows.** The
browser's half of the trust trail — the append route that stamps the source and
refuses a caller that tries to claim one, the player-action payloads, the
recorder that subscribes to the runtime, and the readout showing both sources.

It also inherits the deferred question of what ties a browser-reported pick to
the server-observed verification that followed it; see
`handoff/obligations.md`. Until this is done the record is a faithful account
of the server's work and **not** a narrative of a round, which is worth saying
out loud rather than discovering from a readout.

## 4. The real game page

The player-facing interface. **`handoff/obligations.md` has one item owed
before it** — orders surviving a page reload, whose precondition
`unique-order-refs` has met.
