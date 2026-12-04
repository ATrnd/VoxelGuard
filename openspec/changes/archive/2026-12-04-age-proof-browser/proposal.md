# Proposal

## Why

`age-proof-unlock` built the whole server half and left one thing undone, which
is also the only thing that can prove the rest: **no age proof has ever been
produced by a real wallet.** The gate is real, the judgement is real, the
anchors are real — and nothing in the repo can open the gate, because nothing
can produce a proof. Every path was probed against stand-ins, which is thorough
and is not the same as demonstrated.

So this change is the browser's half and the by-hand round together. They are
one change because neither is worth anything alone: a browser that can ask a
wallet but has never been pointed at a real one proves nothing, and a by-hand
round needs a browser to run in.

## What Changes

- **One new dependency**: `@concordium/browser-wallet-api-helpers`, pinned at
  `3.3.0`, in `web`. Its peer range is `@concordium/web-sdk ^12.0.2` against the
  12.1.0 already installed, and `requestVerifiablePresentationV1` arrived in its
  3.2.0.
- A **wallet connection** in `web/src/services`: whether an extension is there
  at all, whether it offers the V1 entrypoint, and what each way of saying no
  looks like — not installed, installed but older, present and refused by the
  player, present and silent. Each is a different thing to tell somebody and
  none of them is a failed age check.
- An **age-check service** over the three routes the server already offers:
  begin, put the request to the wallet, finish, ask the state. It carries a
  proof and **decides nothing** — the outcome it shows is the one the server
  answered, re-read field by field as `verification.ts` and `trust-log.ts`
  already do their answers.
- The **dev page** gains the flow end to end: a control that begins a check, the
  wait for the request anchor made visible rather than looking like a hang, the
  wallet's prompt, the outcome the server judged, and an age-restricted feature
  shown locked before and unlocked after.
- A **by-hand round** in which a real proof is approved in the Chrome extension
  against a real testnet identity. This is the section that signs and spends.

**Not breaking.** No server route, entry shape or spec changes; the server half
is archived and untouched. A browser with no extension behaves as it does today
and reports every age-restricted feature locked.

### What signs and spends, and where it stops

Sections 1 to 3 touch no chain: the three routes are stood in, so the browser is
exercised with nothing submitted. **Section 4 is the only one that spends**, and
it spends about **11.6 CCD per check** — a request anchor before the wallet is
asked and an audit anchor after a pass, both `register-data` from the
facilitator.

Every task in section 4 is marked, and **a stop sits before each one**: nothing
there runs without a go-ahead given for that task. Two of its preconditions are
the operator's and not the repo's: a funded facilitator, and a testnet identity
in the extension whose date of birth is at least the configured minimum age ago.

## Capabilities

### New Capabilities

- `wallet-connection`: the browser's link to a Concordium wallet extension —
  whether one is present, what it is able to do, and what each refusal means.
  Separate from `age-proof` because it is about a wallet rather than about an
  age: the same connection is what a future change would ask to sign anything
  else, and the ways it can be absent or decline have nothing to do with how old
  anybody is.

### Modified Capabilities

- `age-proof`: the browser SHALL carry a proof between the wallet and the server
  and SHALL decide nothing about it — not the outcome, not whether a feature is
  unlocked, not whether a proof is worth submitting. The server already owns
  every judgement; this says out loud that the half now being built adds no
  second opinion.
- `dev-round-page`: the harness SHALL offer an age check end to end, SHALL show
  the wait for the request anchor as a wait, and SHALL show an age-restricted
  feature's locked state before and after — so that the thing the change exists
  to demonstrate is visible rather than inferred from a log line.

## Impact

- **New, in `web/src/services`**: the wallet connection and the age-check
  service, both behind ports a test can stand in for, so sections 1 to 3 run
  with no extension and no network.
- **Touched**: `web/src/dev/round-page.ts` and its test, `web/src/dev/README.md`
  (the by-hand steps), `web/package.json`, `package-lock.json`.
- **Not touched**: the whole of `server/`. The three routes, the gate, the
  judgement and the anchors are archived and this change consumes them as they
  are. If something in the server needs changing, that is a finding worth
  reporting rather than a change to fold in quietly.
- **Dependencies**: exactly one, pinned, in `web`. The server needs nothing new.
- **It spends real CCD, in section 4 only.** About 11.6 per check. The existing
  `VG_ALLOW_LIVE_PAYMENT` gate is the wrong one — it guards EUDemo payments —
  so whether these checks get a gate of their own is settled in `design.md`.
- **What it may discover.** The server's judgement has only ever met stand-ins,
  so this is the first chance for the library, the extension and the chain to
  disagree with what the tests assume. A finding there is the change working,
  not the change failing.
