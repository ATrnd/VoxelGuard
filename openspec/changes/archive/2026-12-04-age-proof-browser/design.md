# Design

## Context

See `proposal.md` — Why. What shapes the approach is what is already archived
and what can only be found in a browser.

- **The server half is done and is not to be touched.** `age-proof-unlock`
  archived three routes (`/age-check/begin`, `/finish`, `/state`), a gate that
  starts locked and expires, a judgement made in our own process, and two
  anchors through the queued submitter. This change consumes all of it as it is.
- **The entrypoint exists, and that is all that is known.** Confirmed by hand on
  2026-12-03: `typeof window.concordium?.requestVerifiablePresentationV1` is
  `'function'` in Chrome against the installed Concordium Wallet for Web. That is
  the presence of a function, not a round trip. Whether it answers an anchored
  request with a usable presentation, against a real testnet identity, is the
  thing this change finds out.
- **`begin` is slow by protocol.** The wallet's `createFromAnchor` refuses a
  request whose anchor is not finalised, so the server waits for finalisation —
  about 7 s on testnet — before it will hand a request out.
- **The web layers are enforced by lint.** `services` may import `services`,
  `game`, `shared` and `shared-types`; `dev` may import all of those plus
  `services`. External npm packages are open to every layer except `three`. So
  the wallet connection belongs in `services`, beside `payment.ts` and
  `verification.ts`, and the harness drives it from `dev`.
- **The browser holds no key.** It never has, and nothing here changes that:
  every transaction an age check causes is the server's.

## Goals / Non-Goals

**Goals:**

- A real proof, from a real wallet, judged by the archived server, with a
  locked feature visibly becoming unlocked.
- Sections 1 to 3 exercised with no extension and no network, so the only thing
  that needs a browser and a wallet is section 4.
- Every way a wallet can say no told apart, because each is a different thing to
  tell somebody and none of them is an answer about a player's age.

**Non-Goals:**

- Any change to `server/`. If the live round finds something wrong there, that
  is a **finding to report**, not a fix to fold into this change.
- Any player-facing UI. The harness is a development tool; the real game page is
  still unwritten and `CLAUDE.md` forbids inventing its layout.
- WalletConnect, the Concordium ID app, and mobile. Ruled out in
  `docs/handoff/concordium.md` and not reopened here.
- Making the ~7 s wait shorter. It is the chain's.

## Decisions

### The live checks reuse `VG_ALLOW_LIVE_PAYMENT`

An age check spends about 11.6 CCD in fees and moves no token. There is a
precedent and it is exactly this case: `server/src/anchor.network.test.ts`
spends ~5.8 CCD on a register-data transaction and reuses the EUDemo gate, with
the reason written down — *"Spending CCD and spending EUDemo are both
spending."* The same reasoning holds here, so **no third gate is invented.**

*Alternative.* A `VG_ALLOW_LIVE_AGE_PROOF`, so an operator could allow one kind
of spending and not the other. Rejected: the distinction an operator actually
cares about is "may this run spend my testnet balance", and three variables for
one question is three things to get wrong. Also `CLAUDE.md` names the existing
two gates, and a third would have to be documented everywhere the other two are.

### The wallet connection answers four things, not two

`present | absent` is not enough. The four cases are: **no extension**, an
extension that is **too old** for the anchored entrypoint, a player who
**declined**, and a wallet that **did not answer**. Each needs a different
sentence, and collapsing any pair of them produces a lie:

- absent and too old collapsed → "install a wallet" told to somebody who has one
- declined and did not answer collapsed → "you declined" told to somebody who
  was never shown a prompt
- any of them collapsed into the age outcome → a player told their proof failed
  because their extension is old

So the connection's shape names all four, and none of them is an `AgeOutcome`.
That is the same reasoning the server's three-result outcome rests on, applied
one layer out.

### The browser re-reads the server's answer field by field

`verification.ts` and `trust-log.ts` already do this, and the note in
`trust-log.ts` says why: a reply that is not shaped like a record must read as
"could not be read" rather than as an empty one. Here the stake is higher — an
answer misread as a pass would unlock something — so an outcome that does not
parse is reported unreadable, and unreadable shows **locked**.

### The locked state is asked for, never remembered

The harness shows a feature's state by asking `/age-check/state`, not by
remembering the outcome it saw. Remembering would make the browser the authority
on something the server owns, and it would survive a server restart that locked
everything — showing unlocked against a server that says locked.

### The ~7 s wait is shown, not hidden

A control that does nothing for seven seconds is indistinguishable from a broken
one, and the person pressing it is also the person who has to judge whether the
change works. So the harness shows that it is waiting for the chain, and says so
in those words — the wait is the chain's and naming it that way is the honest
description.

### Section 4 stops before every task

The project's rule is a stop after each section. For section 4 that is not
enough: each of its tasks spends real CCD and one of them needs the operator at
a wallet prompt. So **each task in section 4 is marked and has its own stop**,
and none of them runs on the strength of a go-ahead given for the one before.

### What the by-hand round needs from the operator

Two preconditions are not the repo's to satisfy, and both are named rather than
discovered at the prompt:

- a **funded facilitator** — about 11.6 CCD per check, and the account's balance
  is visible on any explorer;
- a **testnet identity in the extension** whose date of birth is at least
  `AGE_MINIMUM_YEARS` ago. On testnet the identity provider is a mock and the
  attributes are self-entered, so this is a form to fill in rather than a
  document to produce.

A third is worth stating because it is the interesting one: the round should be
run **twice** if possible, once with an identity old enough and once with one a
day too young, because the second is the only way to see the gate refuse
somebody for the right reason.

## Risks / Trade-offs

- **The extension may not answer an anchored request at all**, despite offering
  the function. → This is the change's purpose, not a risk to mitigate. It is
  also why section 4's first task is the smallest possible round trip: begin,
  put the request, and look at what comes back, before anything else is built on
  top of it.
- **A failed live round may be the server's fault, and the server is
  archived.** → Then the finding is reported and a separate change fixes it.
  Folding a server fix into this change would hide that the archived capability
  was wrong about something.
- **Each attempt costs about 11.6 CCD and a session is judged once**, so a retry
  is a new check and a new fee. → Stated in the tasks so the cost of iterating
  is known before iterating, and the facilitator's balance is checked first.
- **The player's identity is real to them even on testnet.** → Nothing the
  browser does reads an attribute out of a proof, and the harness shows nothing
  about the holder; both are asserted rather than intended.
- **A wallet prompt cannot be automated**, so section 4 is irreducibly by hand
  and its result is a report rather than a test. → That is what a by-hand step
  is, and `CLAUDE.md` already requires one per change. What sections 1 to 3 can
  cover, they cover.

## Migration Plan

Nothing to migrate. The one new dependency is additive and pinned; no server
route, entry shape or spec changes; a browser with no extension behaves as it
does today and shows every age-restricted feature locked. Rollback is reverting
the change — the server half stands on its own, as it does now.

## Open Questions

- **Whether the real game page shows a locked feature at all, or hides it.**
  Showing a lock invites the question; hiding it means a player never learns the
  feature exists. That is a UI decision, the UI specs are unwritten, and
  `CLAUDE.md` forbids guessing one — so the harness shows the state plainly and
  the page decides later.
- **Whether a passed check should survive a page reload.** It cannot today: the
  session reference lives in the page and the gate expires. Bound up with the
  owed "orders do not survive a page reload" item, and better settled with it
  than ahead of it.
