# Tasks

Four sections. **Stop after each one** — report, `npm run check`, commit, push,
and wait for the go-ahead, per `CLAUDE.md`.

**Sections 1 to 3 sign nothing and spend nothing.** The three server routes are
stood in, so the browser is exercised with no extension and no network.

**Section 4 spends real CCD — about 11.6 per check — and every task in it is
marked `⚠ SPENDS` and has its own stop.** None of them runs on a go-ahead given
for the task before it. Its preconditions are the operator's: a funded
facilitator, and a testnet identity in the extension whose date of birth is at
least `AGE_MINIMUM_YEARS` ago.

Use the Node in `.nvmrc` (26.13.1) for every command.

## 1. The dependency and the wallet connection

- [ ] 1.1 Add `@concordium/browser-wallet-api-helpers` at exactly `3.3.0` to
  `web/package.json` — pinned, no range, as `three` and `@concordium/web-sdk`
  are. Verify `npm ls @concordium/browser-wallet-api-helpers` resolves one copy
  at 3.3.0, that its peer on `@concordium/web-sdk ^12.0.2` is satisfied by the
  12.1.0 already installed with no warning, and that `npm run check` still
  passes with nothing else in the lockfile moved.
- [ ] 1.2 Add `web/src/services/wallet.ts` declaring the connection's shape: the
  four things it can answer — no extension, an extension too old for the
  anchored entrypoint, a player who declined, a wallet that did not answer —
  plus the one success. Data and types only. Verify `npm run typecheck` passes
  and that none of the four is an `AgeOutcome`, so a wallet's refusal can never
  be passed where an age verdict is expected.
- [ ] 1.3 Implement presence and capability, reading the injected provider
  through the helpers' API and asking the wallet for nothing. Verify in
  `web/src/services/wallet.test.ts`: no provider answers absent; a provider
  without the anchored entrypoint answers too-old and is distinguishable from
  absent; a provider with it answers able; and in every case no prompt was
  shown, asserted by a stand-in provider that records being called.
- [ ] 1.4 Implement putting a request to the wallet, under the browser's own
  deadline. Verify the four failing directions as separate cases: the player
  declines, the wallet throws, the wallet never settles and the deadline ends
  the wait, and the wallet answers something that is not a presentation. Each
  must report its own thing, and **none may report an age**.
- [ ] 1.5 Probe that the connection holds no key and reads nothing out of a
  proof: a source-level assertion over `web/src/services/wallet.ts` that it
  names no signer, no key and no attribute tag, and a test that a proof handed
  back is byte-for-byte what the wallet produced. Verify both, and verify the
  source guard fires when a `dob` read is introduced.

## 2. The age-check service

- [ ] 2.1 Add `web/src/services/age-check.ts` over the three archived routes —
  begin, finish, state — with the server URL and a timeout injected, as
  `trust-log.ts` takes them. Verify in `web/src/services/age-check.test.ts`
  against a stood-in `fetch` that each route is called with the method and body
  the server expects, and that the session travels **in the body and never in
  the URL**.
- [ ] 2.2 Re-read every answer field by field rather than trusting it, as
  `verification.ts` and `trust-log.ts` do. Verify: a well-formed pass, failure
  and outage each read correctly; a reply that is not an outcome reads as
  unreadable; a pass missing its anchor transaction reads as unreadable rather
  than as a pass; and an unreadable answer is **not** an unlocked feature.
- [ ] 2.3 Keep the server unreachable distinct from a check that failed. Verify
  no server listening, a non-JSON reply, a 500 and a timeout all read as
  unreachable, and that none of them is reported as the player being too young.
- [ ] 2.4 Ask the server for a feature's locked state rather than deriving it
  from a remembered outcome. Verify a test asserting the state shown comes from
  `/age-check/state`, and the failing direction: a service that has seen a pass
  still answers `locked` when the server says locked, which is what a restarted
  server looks like.
- [ ] 2.5 Probe that the service invents no session: a source-level assertion
  that nothing in `web/src/services/age-check.ts` builds a reference, plus a
  test that the session it carries is the one the server answered with. Verify
  the guard fires when a minted reference is introduced.

## 3. The harness flow

- [ ] 3.1 Add the age-check control and the readout to
  `web/src/dev/round-page.ts`: begin, the wallet prompt, the outcome the server
  judged, and the feature's locked state. Verify in
  `web/src/dev/round-page.test.ts` a whole flow against stood-in wallet and
  service — begun, approved, judged, and the feature shown unlocked.
- [ ] 3.2 Show the wait for the request anchor as a wait, in those words. Verify
  three cases: waiting while the anchor has not finalised, the wait ending in a
  request put to the wallet, and the wait ending in the server saying the check
  could not be begun — with the harness showing that rather than waiting on.
- [ ] 3.3 Show the feature's state before and after, so the unlock is visible as
  a change. Verify locked on a fresh harness, unlocked after a pass, locked
  after a failure, and locked after an outage — with the outage saying the check
  could not be run rather than that the player is too young.
- [ ] 3.4 Show each way a wallet can say no, in its own words. Verify: no
  extension says so and begins no check; an extension too old says so; a
  declined request says declined and shows no outcome; a wallet that did not
  answer says that. None may read as a failed age check.
- [ ] 3.5 Probe that the harness shows nothing about the player: a test asserting
  that after a pass nothing shown matches a date, an attribute value, an account
  address or a credential identifier. Verify it reads what the harness renders,
  not the outcome it was handed.
- [ ] 3.6 Write the by-hand steps into `web/src/dev/README.md` — the extension,
  the testnet identity and its date of birth, what each control does, the ~7 s
  wait, what a pass and a failure look like, and **what it costs per attempt**.
  Verify the steps read correctly against the built harness, and that the cost
  and the two operator preconditions are stated before the first instruction.

## 4. The by-hand round — ⚠ every task here SPENDS real CCD

**Stop before each task below.** Each needs its own go-ahead; a go-ahead for one
is not a go-ahead for the next. About **11.6 CCD per check** (a request anchor
and, on a pass, an audit anchor), and a session is judged once, so **every retry
is a new check and a new fee**.

- [ ] 4.0 ⚠ **Preconditions, spending nothing.** Report the facilitator's CCD
  balance, that `AGE_MINIMUM_YEARS` and `AGE_IDENTITY_PROVIDERS` are set (by
  name and status, never by value), and that the operator has a testnet identity
  in the extension with a date of birth at least the minimum age ago. Verify by
  reporting all three to the operator and **stopping for a go-ahead** — nothing
  below runs until each is confirmed.
- [ ] 4.1 ⚠ **SPENDS ~5.8 CCD. The smallest possible round trip.** Begin one age
  check and look at what comes back: does the server anchor, does it finalise,
  and does the extension accept the request at all. Nothing is approved yet.
  Verify by reporting the request anchor's transaction, whether the extension
  showed a prompt, and — if it refused the request — exactly how, since that is
  the one fact the documentation could not settle.
- [ ] 4.2 ⚠ **SPENDS ~11.6 CCD. The real pass.** Approve the request in the
  extension with an identity old enough, and let the server judge it. Verify by
  reporting the outcome, the request anchor's transaction, the audit anchor's
  transaction from the server's own output, the record hash, and that the
  age-restricted feature went from locked to unlocked in the harness.
- [ ] 4.3 ⚠ **SPENDS ~5.8 CCD. The refusal, which is the more important half.**
  Begin a check and approve it with an identity a day too young, or decline it,
  and confirm the gate stays locked for the right reason — `failed`, not
  `unavailable`. Verify by reporting which of the two it was and that the
  feature is still locked; a gate that never refuses anybody has not been
  tested.
- [ ] 4.4 ⚠ **SPENDS nothing beyond what 4.2 and 4.3 already did.** Read the
  trust record and the chain back: the `age-verification` entries are there and
  `server-observed`, the record still reads `intact`, the log entry carries no
  date of birth, attribute value, address or session reference, and the anchored
  bytes on chain decode to `CCDVRA` and `CCDVAA`. Verify by reporting each,
  reading the chain rather than the server's claim about it.
- [ ] 4.5 Record what the round found in `docs/handoff/` — `concordium.md` for
  the transactions and the real per-check cost, `status.md` for the age check
  now being demonstrated rather than only built, and `obligations.md` for
  anything the round turned up. **If the round found something wrong in the
  archived server half, record it as a finding and do not fix it here** — that
  is a separate change. Verify each file reads against what happened, not
  against what was expected.

## Workflow follow-up

- Archive this change once `npm run check` passes, the by-hand round in section
  4 has been run and reported, and the work has been reviewed. Unlike
  `age-proof-unlock`, this change's by-hand browser step is the whole of section
  4 — so archiving it before that round has run would record as demonstrated the
  one thing it exists to demonstrate.
- After archiving, `docs/handoff/next.md` moves on to the two items that were
  always behind the age check: `browser-reported-log`, and the real game page
  with the owed order-persistence item before it.
