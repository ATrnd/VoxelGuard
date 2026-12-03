# The next changes, in order

## 1. Age verification

A real unlock gating other, locked features.

## 2. `browser-reported-log`

**Lower priority: before the real game page only if time allows.** The
browser's half of the trust trail — the append route that stamps the source and
refuses a caller that tries to claim one, the player-action payloads, the
recorder that subscribes to the runtime, and the readout showing both sources.

It also inherits the deferred question of what ties a browser-reported pick to
the server-observed verification that followed it; see
`handoff/obligations.md`. Until this is done the record is a faithful account
of the server's work and **not** a narrative of a round, which is worth saying
out loud rather than discovering from a readout.

`log-anchor` left it nothing to revisit: the entry vocabulary already named
`browser-reported` without writing it, and an anchor pins a hash over whatever
an entry's source says — so the second writer adds a writer and changes no
shape the anchors have already committed to.

## 3. The real game page

The player-facing interface. **`handoff/obligations.md` has one item owed
before it** — orders surviving a page reload, whose precondition
`unique-order-refs` has met.
