# Tasks

Four sections. **Stop after each one** — report, `npm run check`, commit, push,
and wait for the go-ahead, per `CLAUDE.md`.

**Where this stands: §1, §2, §3, §4.0, §4.1, §4.1a, §4.2 and §4.2a are done.
§4.2 PASSED on 2026-12-04** — a real wallet's proof judged by the server, the
gate unlocked, trust-log entry 19 written, and the audit anchor confirmed on
chain. **§4.3 is next and spends ~4.43 CCD.**

**Spent so far: 26.58 CCD over six age anchors** — five `CCDVRA` and one
`CCDVAA`, every one read back from the chain. **An age anchor costs ~4.43 CCD,
not the ~5.8 the docs assumed**, so a passing check is **~8.85 CCD** rather than
~11.6; the 5.8 figure was measured on the trust log's larger JSON anchors. Three
of those anchors bought findings (§4.1a, the body limit, §4.2a) and two bought
the pass.

Remaining: §4.2b making the audit anchor visible (proposed, not built), §4.3 the
refusal, §4.4 reading the record and the chain back, §4.5 recording what the
round found.

**Sections 1 to 3 sign nothing and spend nothing.** The three server routes are
stood in, so the browser is exercised with no extension and no network.

**Section 4 spends real CCD — about 11.6 per check — and every task in it is
marked `⚠ SPENDS` and has its own stop.** None of them runs on a go-ahead given
for the task before it. Its preconditions are the operator's: a funded
facilitator, and a testnet identity in the extension whose date of birth is at
least `AGE_MINIMUM_YEARS` ago.

Use the Node in `.nvmrc` (26.13.1) for every command.

## 1. The dependency and the wallet connection

- [x] 1.1 Add the dependencies to `web/package.json`, pinned with no range.
  **Two, not the one the proposal promised**: the helpers declare
  `@concordium/web-sdk` as a *peer*, and
  `requestVerifiablePresentationV1(request: VerificationRequestV1.Type)` takes
  the SDK's class type rather than the JSON the server sends — so `web` needs
  `@concordium/browser-wallet-api-helpers@3.3.0` **and**
  `@concordium/web-sdk@12.1.0`, the same version `server` and `agent` already
  hold. Verified: both exactly pinned, one deduped copy of the SDK across all
  three workspaces, no peer warning, and the lockfile gained exactly one package
  with nothing removed and no existing version moved.
- [x] 1.2 Add `web/src/services/wallet.ts` declaring the connection's shape:
  `absent`, `too-old`, `declined`, `no-answer` with a reason, and the one
  success. **A wallet answering something that is not a presentation folds into
  `no-answer`** rather than becoming a sixth member, because nobody branches on
  which — all of them mean "no usable proof, ask again" — and the reason carries
  the distinction. Verified by a `// @ts-expect-error` pair proving a
  `ProofAnswer` and an `AgeOutcome` are not assignable in either direction, plus
  an exhaustiveness assertion that a sixth member cannot be added without every
  reader being revisited.
- [x] 1.3 Implement presence and capability, reading the injected provider
  through the helpers' API and asking the wallet for nothing. Verify in
  `web/src/services/wallet.test.ts`: no provider answers absent; a provider
  without the anchored entrypoint answers too-old and is distinguishable from
  absent; a provider with it answers able; and in every case no prompt was
  shown, asserted by a stand-in provider that records being called.
- [x] 1.4 Implement putting a request to the wallet, under the browser's own
  deadline. Verify the four failing directions as separate cases: the player
  declines, the wallet throws, the wallet never settles and the deadline ends
  the wait, and the wallet answers something that is not a presentation. Each
  must report its own thing, and **none may report an age**.
- [x] 1.5 Probe that the connection holds no key, signs nothing, reads nothing
  out of a proof, forms no opinion about an outcome, passes on no wallet message,
  and **pulls no WebAssembly into a bundle** — the SDK is imported for types
  only, which matters because `services` ships. A proof handed back is asserted
  to be the very object the wallet produced, by identity rather than equality.
  All seven guards probed by violation against a backed-up copy: all seven fire,
  and the file was restored and checksummed. The production bundle is unchanged
  at 1.02 kB with no WASM in it.

## 2. The age-check service

- [x] 2.1 Add `web/src/services/age-check.ts` over the three archived routes —
  begin, finish, state — with the server URL and a timeout injected, as
  `trust-log.ts` takes them. Verify in `web/src/services/age-check.test.ts`
  against a stood-in `fetch` that each route is called with the method and body
  the server expects, and that the session travels **in the body and never in
  the URL**.
- [x] 2.2 Re-read every answer field by field rather than trusting it, as
  `verification.ts` and `trust-log.ts` do. Verify: a well-formed pass, failure
  and outage each read correctly; a reply that is not an outcome reads as
  unreadable; a pass missing its anchor transaction reads as unreadable rather
  than as a pass; and an unreadable answer is **not** an unlocked feature.
- [x] 2.3 Keep the server unreachable distinct from a check that failed. Verify
  no server listening, a non-JSON reply, a 500 and a timeout all read as
  unreachable, and that none of them is reported as the player being too young.
- [x] 2.4 Ask the server for a feature's locked state rather than deriving it
  from a remembered outcome. Verify a test asserting the state shown comes from
  `/age-check/state`, and the failing direction: a service that has seen a pass
  still answers `locked` when the server says locked, which is what a restarted
  server looks like.
- [x] 2.5 Rebuild the request from JSON in the browser, because the wallet's
  entrypoint takes the SDK's class and not the JSON the server sends. **Load the
  SDK with a dynamic `import()`, only when an age check starts**, so it lands in
  its own chunk rather than in the main bundle. Verify by measuring: the
  production bundle is unchanged, and in a build that does reach the service the
  SDK and its WebAssembly appear in a **separate chunk** and not in the entry.
  **Measured**: production unchanged at 1.02 kB with the same content hash and
  no WASM; and in a build reaching the service, the entry is **0.20 kB** with
  zero matches for the SDK or WebAssembly while a separate `wasm-*.js` chunk
  holds **4,842 kB (1,703 kB gzipped)**. A static import would have put all of
  that in the entry for every visitor. The production build does not reach
  `services` at all yet — `main.ts` is still dev-only wired — so the split is
  proven by a dedicated measurement rather than by the shipped bundle, and that
  distinction is the honest one to record.
- [x] 2.6 Probe that the service invents no session and that **no static value
  import of the SDK can creep into the shipping layer**: a source-level
  assertion over every `web/src/services/*.ts` — the layer, not the two files
  that exist today, since a guard naming its own files is bypassed by adding a
  third — that the SDK is reached only through a dynamic `import()` or an
  `import type`, from exactly one site, plus that nothing builds a session
  reference and nothing fabricates an unlocked state. **Two guards were written
  too broadly and the tests caught both**: `order-ref.ts` legitimately draws
  randomness, because an order reference *is* the browser's to mint and only a
  session reference is not; and `age-check.ts` legitimately contains
  `outcome: 'passed'`, because `asAgeOutcome` rebuilds an outcome it has just
  validated, which is re-reading rather than deciding. Both narrowed, with the
  distinction written down.

## 3. The harness flow

- [x] 3.1 Add the age-check control and the readout. **The step machine went
  into its own module**, `web/src/dev/age-panel.ts`, rather than into
  `round-page.ts`: four waits with a cancel at each is a state machine, and one
  buried in a render function cannot be driven step by step in a test.
  `round-page.ts` mounts it and the session injects the ports. Verified in both
  places — `age-panel.test.ts` drives the machine, `round-page.test.ts` presses
  the real controls.
- [x] 3.2 Show **each wait as its own labelled step**, never a blank or frozen
  panel: preparing the check while the proof library loads, recording the
  request on chain (several seconds), waiting for the player's wallet, and
  checking the proof. Verify every step is reached and shown in order, that no
  state shows nothing at all, and that the step ending in the server saying the
  check could not be begun shows that rather than waiting on.
- [x] 3.2a Start loading the proof library **when the age panel opens**, so the
  first click waits less. Verify that opening the panel loads the library and
  **begins no session and spends nothing** — no route is called — and that a
  click arriving before the load finishes still shows the preparing step rather
  than skipping it.
- [x] 3.2b Offer a **Cancel** control at every step **before the proof is
  sent**, and not after. **One thing the plan did not foresee**: a cancel
  reports what has been spent *at the moment it is pressed*, and the flow then
  carries on far enough to learn more — a `begin` already in flight may come
  back successful, which means the anchor is final. So a spend claim is
  **sharpened** and never softened (`nothing` → `possibly` → `yes`), because the
  one direction that would be a lie is telling somebody a fee was not spent
  after telling them it might have been. Three values rather than two, since
  two would have to lie about the middle one. Verify it is offered while preparing, while the request
  is being recorded and while the wallet is being waited on; that cancelling
  stops the flow and submits nothing even if the wallet answers afterwards; and
  that it is **not** offered once the proof has gone to the server. The
  cancelled message SHALL say the session is abandoned and will expire on its
  own, and SHALL say that a request anchor already written **is not undone** —
  the one claim the UI must never make.
- [x] 3.3 Show the feature's state before and after, so the unlock is visible as
  a change. Verify locked on a fresh harness, unlocked after a pass, locked
  after a failure, and locked after an outage — with the outage saying the check
  could not be run rather than that the player is too young.
- [x] 3.4 Show each way a wallet can say no, in its own words. Verify: no
  extension says so and begins no check; an extension too old says so; a
  declined request says declined and shows no outcome; a wallet that did not
  answer says that. None may read as a failed age check.
- [x] 3.5 Probe that the harness shows nothing about the player: a test asserting
  that after a pass nothing shown matches a date, an attribute value, an account
  address or a credential identifier. Verify it reads what the harness renders,
  not the outcome it was handed.
- [x] 3.6 Write the by-hand steps into `web/src/dev/README.md` — the extension,
  the testnet identity and its date of birth, what each control does, the ~7 s
  wait, what a pass and a failure look like, and **what it costs per attempt**.
  Verify the steps read correctly against the built harness, and that the cost
  and the two operator preconditions are stated before the first instruction.

## 4. The by-hand round — ⚠ every task here SPENDS real CCD

**Stop before each task below.** Each needs its own go-ahead; a go-ahead for one
is not a go-ahead for the next. About **11.6 CCD per check** (a request anchor
and, on a pass, an audit anchor), and a session is judged once, so **every retry
is a new check and a new fee**.

- [x] 4.0 ⚠ **Preconditions, spending nothing — met and confirmed on
  2026-12-04.** The facilitator holds **19,927.86 CCD**, read by
  `npm run preflight:anchor`, which budgets **5 anchors** and is far more than
  §4.2 and §4.3 together need. All five `AGE_*` settings are **set** — reported
  by name and status, never by value: `AGE_MINIMUM_YEARS`,
  `AGE_IDENTITY_PROVIDERS`, `AGE_ANCHOR_TIMEOUT_MS`, `AGE_SESSION_TTL_MS`,
  `AGE_MAX_CHECKS_IN_FLIGHT`. The operator confirms a testnet identity in the
  extension with a date of birth more than 18 years ago.

  **The pre-flight's one `NOT ready` line is about the merchant agent**, which
  no age check involves — it is the paid round's precondition, not this one. The
  record stands at 18 entries, `intact`, anchored up to 18 with nothing beyond.

  **4.3 will be run the fallback way**: `AGE_MINIMUM_YEARS` raised to **120 for
  that round only**, since no second, too-young identity is to hand. No real
  identity can meet 120, so the refusal is genuine rather than simulated. 4.3
  owns restoring it to 18 and confirming the restore; see there.
- [x] 4.1 ⚠ **SPENT ~11.6 CCD across two attempts — one of them wasted, and
  that waste is the finding.** Run by hand on 2026-12-04.

  **The extension does accept an anchored request**, which was the one fact the
  documentation could not settle. It showed a "Proof of identity" request from
  `localhost`: a zero-knowledge proof of age 18 or older, shown only as a
  date-of-birth range, with no birthdate, no account address and no other
  attribute. Cancelled on the page without approving, so nothing was judged and
  no audit anchor was written.

  **The finding: an installed, able wallet answers nothing until the site is
  connected.** The first attempt recorded the anchor, paid the fee, and then
  waited for a prompt that never opened — no console error, and from the page's
  side indistinguishable from a wallet that did not answer. `localhost:5173` had
  never been connected. `window.concordium.requestAccounts()` by hand fixed it.
  `requestVerifiablePresentationV1` being a function says nothing about whether
  this origin may call it, which is why §1's capability check did not catch it.

  Recorded in `docs/handoff/concordium.md`. Fixed in 4.1a below, browser side
  only — the server was right and is untouched.
- [x] 4.1a **The fix, spending nothing.** The browser connects to the wallet
  **before** the server is asked to begin, so an unconnected or declined wallet
  can never cost an anchor. `connect your wallet` is its own labelled step; a
  declined connection is reported as a connection declined and **never** as an
  age result. Verified: a test asserts **no begin request is sent until the
  wallet is connected**, that a declined connection sends none at all and spends
  nothing, that it is not called a cancel and not called a failure, and that an
  already-connected site is not prompted again. `getMostRecentlySelectedAccount`
  answers without prompting and `requestAccounts` throws when declined, so both
  halves are browser-side.
- [x] 4.2 ⚠ **SPENT ~8.85 CCD. PASSED on 2026-12-04, on the third attempt.**
  A real wallet's proof was approved, judged by the server, and the gate
  unlocked. **This is the thing the whole change exists to demonstrate**, and it
  is now observed rather than built.

  The page showed `step: passed — the server judged the proof and it holds` and
  `age-restricted features: unlocked`. **Trust-log entry 19**, `server-observed`:
  `age check — passed, anchor d1cc708a…51ad, record 412173a0…2384`, with no date
  of birth, attribute value, address or session reference in it. The chain reads
  `intact` at 19 entries, anchored up to 18.

  **The audit anchor was written, and the server did not say so where anybody
  could see it.** Read back from the chain rather than from the server's claim:
  `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db`, a
  `CCDVAA` v1 anchor **14 s after** the request anchor, whose hash is
  `412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` —
  **exactly** entry 19's record hash. Entry 19's own `anchor` field is the
  **request** anchor (`CCDVRA`), which is what `age-proof.ts:419` puts there, so
  nothing in the log or the API answer ever names the audit anchor. See §4.2b.

  **Not captured: the presentation's size in bytes.** The network panel was not
  read before the request was gone, so `age-proof-body-limit`'s 65,536 still
  rests on a lower bound of 4,096 rather than on a measurement. **Still owed** —
  cheapest to take on §4.3's pass-confirming check.

  **Attempt 1: `413 Payload Too Large`.** The first time a real wallet signed
  anything for this project, and the server refused it unread. The extension
  reported "Proof of identity request successful"; `POST /age-check/finish` never
  reached the judge. **Spent one request anchor, ~4.42 CCD, no audit anchor.**

  **The finding: the server's body cap was smaller than a real presentation.**
  `readBody` capped every route at 4,096 bytes — ample for one token address or
  one order reference, and never a size anybody chose for a zero-knowledge
  proof. The proof route had simply inherited it. **No test caught it because
  every stand-in presentation was a few hundred bytes**: the right shape at the
  wrong magnitude, and magnitude was the one property no case asserted.

  **The browser was right and is not changed.** The page showed "the server
  reported a problem" and unlocked nothing, which is the correct reading of a
  413 — a problem of ours, never a statement about the player's age.

  Fixed in its own change, **`age-proof-body-limit`** (server only, per the rule
  that a finding in work outside this change is recorded here and fixed
  elsewhere). Recorded in `docs/handoff/concordium.md`.

  **Attempt 2: the extension refused to prompt at all.** The previous attempt's
  wallet window was still open, showing its own success, and the extension threw
  `Another prompt is already open` for everything asked after it. Fixed in §4.2a.
  **One request anchor, ~4.43 CCD** — see §4.2a for why that was spent when the
  page said nothing had been.
- [x] 4.2a **The prompt that could not open. Browser side only, spending
  nothing.** The console said `Uncaught Error: Another prompt is already open`;
  the page said only "the wallet did not answer the request to connect". True,
  and useless: the remedy was a window the player could see, and nothing told
  them to close it.

  `prompt-open` is now **its own member** of both `WalletConnection` and
  `ProofAnswer`, recognised on both paths and reported as an instruction rather
  than a description — the only stop in the panel that gives one, because it is
  the only one with a remedy the player controls. **A departure from §1.2's
  rule** that everything unusable folds into `no-answer`, and the departure is
  the point: a caller cannot branch on a reason string, and this is the one
  answer where a caller should.

  Verified: recognised when connecting (**spending nothing**, because connecting
  precedes `begin`) and when the proof prompt is blocked (**admitting the anchor
  is spent**, since by then it is final); told apart from a decline, since no
  prompt was ever shown; not called a cancel; **never an age result**; and no
  proof submitted. The extension's own words are matched but **never passed
  on**. §1.2's exhaustiveness guard did its job — adding the member broke both
  the member list and `whyNotAProof`'s switch, which is how every reader got
  revisited — and both guards were probed by disabling the matcher, against a
  checksummed copy.

  **The 20:06:00 anchor.** A request anchor was spent during this episode even
  though the page reported a connection failure, which a blocked `connect`
  cannot cause — `begin` comes after it. **The operator's best recollection,
  recorded as recollection rather than as a confirmed sequence: two presses
  after a restart** — the first past connecting, anchored, then blocked at the
  **proof** prompt; the second blocked at **connect**, spending nothing, and its
  message the one remembered. That fits the chain and what was seen, and it is
  why both paths needed handling rather than one.
- **4.2b, making the audit anchor visible, is DEFERRED out of this change** —
  to a small change of its own after this one is archived. Decided 2026-12-04.
  The recommendation (label the reported line, and list recent audit anchors
  from the pre-flight) is settled and written down in
  `docs/handoff/obligations.md`; what is deferred is building it. It is not a
  blocker for §4.3 or §4.4: the anchor is written correctly and is readable from
  the chain, which is how §4.4 reads it. Carried in `handoff/next.md`.
- [ ] 4.3 ⚠ **SPENDS ~13.3 CCD, in two separately-stopped halves. The refusal,
  which is the more important half.** Begin a check with an identity that cannot
  meet the age, approve it, and confirm the gate stays locked for the right
  reason — `failed`, not `unavailable`. A gate that never refuses anybody has not
  been tested.

  **Run the `AGE_MINIMUM_YEARS=120` fallback**, confirmed in §4.0: raise it to
  120 in `.env` for this round only and restart. No real identity can meet 120,
  so a real proof is **genuinely refused** rather than a refusal being simulated
  — which is the point, and why this beats declining the prompt. **~4.43 CCD**:
  a request anchor, and no audit anchor, because a failure writes none.

  **Then restore it to 18, restart, and confirm the restore with a full pass —
  not a begin.** Report the setting by name and status, and carry one further
  check all the way to `passed` and `unlocked`. **~8.85 CCD**, and it is worth it
  for two reasons rather than one: a required setting left at 120 would silently
  refuse every player, and **a begin alone would not prove 18 was restored** —
  only a judgement does, since the minimum age is applied when the proof is
  checked and not when the request is built.

  **Capture the presentation's size from the Network tab on that pass** — the
  `POST /age-check/finish` request's size in bytes. Owed since §4.2, where it
  was missed; `age-proof-body-limit`'s 65,536-byte cap still rests on a lower
  bound of 4,096 rather than a measurement, and this is the cheapest pass left
  to take it on.

  The restore is part of this task and not a tidy-up afterwards, because this is
  the only place the setting is ever 120. Verify by reporting which way it was
  run, the refusal's outcome and reason, that the feature stayed locked, the
  confirmed restore with its passing check, and the proof size.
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
