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
2. **`age-proof-browser`** — not yet proposed, and **next**. The browser half:
   the one new dependency (`@concordium/browser-wallet-api-helpers` pinned at
   3.3.0, in `web`), the call to the extension's injected
   `requestVerifiablePresentationV1`, the dev-page control and readout, and the
   by-hand live round that spends about 11.6 CCD per check.

   It inherits one thing worth knowing before it starts: **beginning a check
   waits for its request anchor to finalise**, about 7 s on testnet, because the
   wallet refuses a request whose anchor is not final. That wait is the
   protocol's and not ours, and the UI copy for it is this change's problem.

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
