# The next changes, in order

## 1. Age verification

A real unlock gating other, locked features. **Planned and split in two**; the
researched facts behind both are in `handoff/concordium.md`, "Age
verification".

1. **`age-proof-unlock`** — **archived on 2026-12-04.** The server half: the
   claims, the request anchored on chain before the wallet sees it, the
   judgement with `@concordium/web-sdk` (already installed), the session gate
   with its expiry and its cap, the trust-log entry, and three routes. Every
   section was probed in the failing direction with the chain stood in, and
   **nothing in it has signed, submitted or spent anything**. What it has never
   met is a real wallet — see `handoff/status.md`.
2. **`age-proof-browser`** — **the active change, part way through its by-hand
   round.** The browser half is built: two pinned dependencies in `web`, the
   wallet port, the age-check service over the three routes, and a harness
   panel with four named waits and a Cancel at each.

   **Done by hand: §4.0 and §4.1.** The extension accepts an anchored request
   and shows it as a zero-knowledge proof of age, as a **date-of-birth range
   only** — no birthdate, no address, no other attribute. Nothing has been
   approved yet, so no proof has been judged. **§4.1a** came out of that round:
   an installed, able wallet answers nothing until the site is connected, which
   cost one anchor, so the browser now connects **before** the server is asked
   to begin. See `handoff/concordium.md` for the evidence.

   **Next is §4.2, the real pass, which spends about 11.6 CCD** — a request
   anchor and, this time, an audit anchor after the pass. It needs a go-ahead of
   its own, as every task in §4 does.

   **§4.3, the refusal, is planned to use the `AGE_MINIMUM_YEARS=120`
   fallback**, because no under-age testnet identity is to hand: at 120 no real
   identity can meet the age, so a real proof is genuinely refused rather than
   a refusal being simulated. §4.3 then restores the setting to 18, restarts,
   and confirms the restore by beginning one further check the server accepts
   the age for — a required setting left at 120 would silently refuse every
   player. **To be confirmed before it runs.**

   About **11.6 CCD spent so far**, on two request anchors, one of them wasted
   by the §4.1a finding.

The split falls where the work stops being provable without a wallet.
Everything in the first change is probed in the failing direction with no chain
and no extension; nothing in the second can be proved any way but by hand in a
browser.

**The precondition is met.** Checked by hand on 2026-12-03:
`typeof window.concordium?.requestVerifiablePresentationV1` is `'function'` in
Chrome against the installed Concordium Wallet for Web. That was the one fact
the documentation could not settle and the one that would have wasted the first
change. What it does not settle is the round trip — a present function can
still refuse or answer a shape we misread — and that is what
`age-proof-browser`'s last section is for.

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
