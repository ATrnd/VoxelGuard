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

   **Done by hand: §4.0 through §4.2a. §4.2 PASSED on 2026-12-04** — a real
   wallet's proof judged by the server, the gate unlocked, trust-log entry 19
   written with no personal data, and the audit anchor confirmed on chain
   carrying exactly that entry's record hash. The proof is shown as a
   **date-of-birth range only**: no birthdate, no address, no other attribute.

   **Three findings, each bought with an anchor.** §4.1a: an able wallet answers
   nothing until the site is connected, so the browser now connects **before**
   the server is asked to begin. `age-proof-body-limit`: a real presentation is
   larger than the 4 KiB cap every route shared. §4.2a: the extension refuses a
   second window while one is open, and now says so with the remedy.

   **Next is §4.3, the refusal, at ~13.3 CCD** in two separately-stopped halves:
   the `AGE_MINIMUM_YEARS=120` fallback confirmed in §4.0 (~4.43, no audit
   anchor, since a failure writes none), then the setting restored to 18 and the
   restore confirmed with a **full pass** rather than a begin (~8.85) — only a
   judgement proves the restore, because the minimum age is applied when the
   proof is checked. That pass also captures the presentation's size, owed since
   §4.2. Then §4.4 reads the record and chain back, and §4.5 records it.

   **An age anchor costs ~4.43 CCD, not the ~5.8 assumed** — measured over six —
   so a passing check is ~8.85 rather than ~11.6. **26.58 CCD spent so far.**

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

## 2. `age-anchor-visibility`

**Small, server-only, and deferred out of `age-proof-browser` on 2026-12-04 —
it runs once that change is archived.** §4.2 proved the audit anchor is written
correctly and that **nobody can find it**: the operator watched the server and
saw nothing, and it took reading the facilitator's account history off the chain
to confirm `79843c2e…66db` carried entry 19's record hash.

Nothing is broken, which is why this is deferred rather than urgent. What is
missing is reporting. **The decision is already made** — two parts, both
additive, neither touching a shape:

1. **Label the reported line** so a watching operator sees it and does not read
   it as an error. It goes out through `console.error`, unprefixed, well after
   the page already said `passed` — **14 s on §4.2's pass and 72 s on §4.3's**.
   That spread is the argument for part 2: there is no interval an operator can
   learn to wait, so "nothing appeared" is never evidence.
2. **List recent audit anchors from `preflight:anchor`**, with the record hash
   each carries. This is the half that makes an anchor findable _afterwards_
   rather than only at the moment it is written.

**Explicitly rejected**: putting the transaction in the trust-log entry or in
`AgeOutcome`. Those field lists are fixed by the same compile-time proofs that
keep personal data out, and widening them for an operator's convenience is how
those proofs stop meaning anything. The deeper discovery problem — an audit
anchor has no back-link, unlike the record's anchors — stays recorded in
`handoff/obligations.md` and is not what this change is for.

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

`log-anchor` left it nothing to revisit: the entry vocabulary already named
`browser-reported` without writing it, and an anchor pins a hash over whatever
an entry's source says — so the second writer adds a writer and changes no
shape the anchors have already committed to.

## 4. The real game page

The player-facing interface. **`handoff/obligations.md` has one item owed
before it** — orders surviving a page reload, whose precondition
`unique-order-refs` has met.
