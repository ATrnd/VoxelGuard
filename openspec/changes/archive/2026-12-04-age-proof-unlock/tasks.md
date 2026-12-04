# Tasks

Seven sections. **Stop after each one** — report, `npm run check`, commit, push,
and wait for the go-ahead, per `CLAUDE.md`.

**Nothing in this change signs, submits or spends.** Every section stands the
chain in, as the record's anchors already do in their tests. The first real
transaction belongs to `age-proof-browser`, behind a go-ahead.

Use the Node in `.nvmrc` (26.13.1) for every command.

## 1. The vocabulary

- [x] 1.1 Add `packages/shared-types/src/age-proof.ts` declaring
  `AgeSessionRef` (branded, so no other identifier can stand in for it),
  `AgeOutcome` as the three-result union (`passed` with `anchorTransaction` and
  `recordHash` | `failed` with `reason` | `unavailable` with `reason`) and
  `GateState` (`locked` | `unlocked`), data only, exported from the package
  index. Verify `npm run typecheck` passes and the package's existing
  `AssertRecordable` proof covers every new shape.
- [x] 1.2 Add compile-time proofs that `failed` and `unavailable` have nowhere
  to put a transaction or a record hash, that the outcome names exactly its
  three results so a fourth cannot be added without every reader's switch being
  revisited, and that an `AgeSessionRef` accepts neither a bare string nor the
  package's other branded identifier, in both directions. Written as failing
  type aliases over the package's `AssertTrue` idiom, not `// @ts-expect-error`,
  because the package ships no JavaScript. Verify by violating each and
  confirming `tsc --noEmit` fails on each. (`OrderRef` is branded in
  `web/src/game` and this package depends on nothing, so incompatibility with
  it follows from the brand mechanism and is documented rather than asserted
  here.)
- [x] 1.3 Add a compile-time proof that `AgeOutcome` has no field a date of
  birth, an attribute value, an account address or a credential identifier
  could be placed in — an exact-keys assertion over the union's members, so
  adding one breaks the build. Verify by adding a `dob` field and confirming
  `tsc --noEmit` fails.
- [x] 1.4 Add the age-check entry to `packages/shared-types/src/trust-log.ts`:
  an `age-verification` payload carrying `outcome` and, on a pass,
  `anchorTransaction` and `recordHash` — with **no** session reference, date of
  birth, attribute value or address, and no field one could go in. Verify the
  server's existing assertion that its runtime list of entry kinds matches the
  type still compiles, and add a compile-time proof that the payload has
  nowhere to put a session reference.
- [x] 1.5 Follow the new payload kind where the compiler sends it. Adding it to
  `LogPayload` breaks three exhaustive narrowings, which is the type doing its
  job: `server/src/log.ts`'s `PAYLOAD_KINDS` list, the branch in
  `server/src/tamper-log.script.ts`, and `web/src/dev/round-page.ts`, which
  narrowed to deliveries **by elimination**. Give the readout its own line —
  naming the anchor transaction and record hash on a pass, and saying "could
  not be checked" rather than "failed" for an outage — and narrow by kind
  rather than by elimination. Verify `npm run typecheck` passes across every
  workspace and that new cases in `web/src/dev/round-page.test.ts` cover all
  three outcomes plus the absence of anything personal in the line.
- [x] 1.6 Probe every compile-time proof in section 1 by violating it against a
  copy of the package, not by editing tracked files. Verify all eight fire with
  `TS2344`: `failed` gaining a transaction, `unavailable` gaining a record
  hash, a fourth outcome result, the outcome gaining a `dob`, the session
  losing its brand, the session's brand colliding with another identifier, and
  the age entry gaining a session reference or an attribute value.

## 2. The claims, and what may never be asked

- [x] 2.1 Add `server/src/age-claims.ts` with a pure builder from a minimum age
  and a list of identity-provider indices to the SDK's subject claims, using
  `VerificationRequestV1.claimsBuilder().addAccountOrIdentityClaims(...)` with
  `addMinimumAge(age)` and `new IdentityProviderDID(network, index)`. Verify in
  `server/src/age-claims.test.ts` that the built claims are exactly one range
  over `dob` and nothing else, and that the issuers are the configured ones.
- [x] 2.2 Probe the cutoff in both directions: a holder exactly the minimum age
  passes the range and one a day younger does not, asserted with
  `canProveAtomicStatement` against the range the builder produced. Verify both
  cases, so the boundary is a proven number rather than trust in the SDK
  helper. **The clock cannot be injected** — `addMinimumAge` calls
  `getPastDate`, which reads `new Date()` itself — so the system time is pinned
  with `vi.setSystemTime` instead, and the local-time consequence is recorded in
  `docs/handoff/obligations.md`.
- [x] 2.3 Add the outbound disclosure refusal: a pure check over built claims
  that refuses any `RevealAttribute` statement and any statement naming an
  attribute other than `dob`, with a reason. Verify it refuses a hand-built
  claims list containing a `RevealAttribute`, refuses one naming
  `countryOfResidence`, and accepts what 2.1 builds. (That the refusal happens
  with **nothing submitted** cannot be asserted yet — there is no submitter
  until §3 — so it is asserted there, against the real call order. What is
  provable here is that the check answers a reason rather than throwing, so a
  caller can refuse before anchoring.)
- [x] 2.4 Add the context builder: `createSimpleContext` with a fresh 32-byte
  random nonce, the session reference as the connection id, a fixed resource id
  and the human-readable string the wallet shows. Verify the nonce differs
  between two calls, that both the nonce source and the session are injected
  rather than reached for, and that the context carries no account address.
- [x] 2.5 Add the one mapping from our `Network` (`'testnet'`) to the SDK's
  (`'Testnet'`), in one place. Verify a test asserts the mapped value against
  the SDK's own type, so a nearly-right string fails here rather than against
  the real chain.

## 3. The request, anchored through the queue

- [x] 3.1 Add `server/src/age-proof.ts` declaring the port: `begin` answering a
  session reference and the request to put to the wallet, and `judge` answering
  an `AgeOutcome`. Data and types only at this stage. Verify `npm run
  typecheck` passes and that `http.ts` could depend on this file without
  reaching anything that knows a node exists.
- [x] 3.2 Build the request anchor as bytes — `VerificationRequestV1.createAnchor(context, claims)` —
  and submit them through the existing `AnchorSubmitter` from
  `server/src/anchor-node.ts`, unchanged. Verify in
  `server/src/age-proof.test.ts` with a stood-in submitter that the bytes
  submitted decode with `VerificationRequestV1.decodeAnchor` to type `CCDVRA`,
  version 1, and a hash equal to `computeAnchorHash` of the same context and
  claims.
- [x] 3.3 Probe that the anchored bytes carry nothing personal and nothing that
  unlocks anything: a test reading the submitted bytes as bytes and asserting
  the session reference, the resource id and any account address are absent,
  even though the request they hash does carry the session. Verify the test
  asserts absence over the actual submitted bytes, not over a rebuilt copy.
- [x] 3.4 Probe that **nothing signs outside the queue**:
  `server/src/age-proof.source.test.ts` reads every `age-*.ts` as text — with
  comments stripped, so `age-proof.ts` naming the calls to explain why it
  declines them is not read as calling them — and asserts it calls neither
  `createAndAnchor` nor `registerAnchor`, signs nothing itself, reads no nonce,
  and holds no node client. The positive half is asserted too, because absence
  alone would also pass for a module that signed by hand. Verified by
  reintroducing each in turn against a backed-up copy: all four fire, and the
  file was restored and checksummed afterwards.
- [x] 3.5 Add the wait for finalization: poll the submitted transaction under
  `AGE_ANCHOR_TIMEOUT_MS`, following the shape `server/src/anchoring.ts`
  already uses, and build the request with
  `VerificationRequestV1.create(context, claims, transactionHash)` only once
  finalized. Verify with a stood-in chain — finalizes then the request is
  handed out naming that transaction; accepted but not finalized and no request
  has been handed out; deadline passed and the answer says the check could not
  be begun with no request handed out; a transaction that is final but not a
  data registration refused; a node that blinks once retried rather than losing
  an anchor already paid for; and a node that always throws given up on. Plus
  the queue's two properties: it is released before the wait, and two checks are
  never submitted at once.

## 4. The judgement

- [x] 4.1 Add `server/src/age-proof-node.ts`: the real implementation holding
  its own `ConcordiumGRPCNodeClient` — built once, for the reason
  `anchor-node.ts` gives — and calling
  `VerificationAuditRecordV1.createChecked(id, request, presentation, grpc, network)`.
  Verify it is the only file in the change that imports a node client, asserted
  by a source-level test.
- [x] 4.2 Map the result to an `AgeOutcome`, in `server/src/age-judging.test.ts`.
  **A straight mapping is wrong and this is the heart of the section**:
  `createChecked` answers the same shape for a bad proof and for a node it could
  not reach, because its anchor check and claims check each catch their own
  network errors. So the node is asked whether it is answering *before* judging
  and *again* after any rejection, under our own deadline. Not answering either
  time, slower than the deadline, or a throw of any kind maps to `unavailable`;
  only a rejection the node was demonstrably present for maps to `failed`. A
  pass carries the request anchor's transaction and
  `VerificationAuditRecordV1.computeAnchorHash`. Verify the same library
  rejection produces `failed` with the node up and `unavailable` with it down —
  the one assertion a straight mapping would fail.
- [x] 4.3 Probe the judgement in the failing direction, one case per check
  `createChecked` makes: an altered presentation, a credential the chain reports
  as not active, a request whose anchor the chain does not hold, and a
  presentation proving a different statement. Verify each comes out `failed`,
  none comes out `passed` or `unavailable`, and each is still told apart from
  the same cause with a dead node. **What this proves is ours and not the
  library's**: that the server calls each of these a failure rather than an
  outage. That the library *detects* them needs a real wallet and a real node,
  which is the by-hand round in `age-proof-browser`.
- [x] 4.4 Add the inbound disclosure refusal: scan the statements the
  presentation *proved* — `type: 'AttributeValue'`, which is what a disclosure
  arrives as, not the `RevealAttribute` a request asks with — and make the
  outcome `failed`, without reading the value. Verify the outcome is `failed`,
  that neither the value nor even the tag survives into it, and that it carries
  no transaction or record hash. **Today the library would also reject this** as
  a statement mismatch against our range-only request; the check stays because
  the guarantee should not rest on another library's comparison staying exactly
  this strict, and `disclosedIn` is tested independently of it.
- [x] 4.5 **Moved to §6 and §7, where issued requests are remembered.** Judging
  is handed the request, so there is no "request the server did not issue" for
  it to detect — the lookup that makes that case possible is the gate's, and the
  refusal with nothing asked of the chain belongs to the route. Recorded here
  rather than quietly dropped; the `age-proof` spec does not say which section
  owns it. **Done in §6.0 and §7.4**: the gate answers `unknown` for a session
  it never began, and `POST /age-check/finish` refuses on that lookup before
  the chain is asked anything — asserted by a stand-in that would throw if it
  were.

## 5. The audit anchor, and the record

- [x] 5.1 Write the audit anchor after a pass, in `server/src/age-anchoring.ts`:
  bytes from `VerificationAuditRecordV1.createAnchor(record)` through the same
  `AnchorSubmitter`, inside the same queue. **The §4 seam had to grow a field**
  — it returned only the record hash, and rebuilding the CBOR from that would
  have been a second implementation of the library's encoding, so the checker
  now returns the library-encoded bytes too and a test asserts the two agree.
  Verify the bytes decode to type `CCDVAA` with version 1 and the record's hash,
  that nothing is submitted for a `failed`, a disclosed or an `unavailable`
  outcome, that over-long bytes are refused before the fee is committed to, and
  that the submitted bytes carry no attribute value and no address.
- [x] 5.2 Probe that anchoring never decides the outcome: a submitter that
  throws, and a queue that throws before returning a promise, both leave the
  outcome `passed` with the failure reported through the sink; the judgement
  answers while an anchor is still in flight, so a player never waits on a
  notarisation; and a server with nothing wired to anchor with still judges
  correctly. (The unlock is §6's, so it is asserted there — there is no gate
  yet to be left unlocked.)
- [x] 5.3 Add the recorder for an age check in `server/src/recording.ts`,
  appending a `server-observed` `age-verification` entry after the answer has
  gone out. Verify in `server/src/recording.test.ts` that a pass records the
  outcome, the anchor transaction and the record hash; that a failure records
  its reason with no record hash; and that an unrecordable log leaves the
  outcome, the unlock and the answer untouched.
- [x] 5.4 Probe the entry for personal data by reading the written line back
  from the file rather than the payload that was handed in. **A naive
  `/\d{8}/` over the whole line was wrong** — an entry's `prev` and `hash` are
  hex and carry digit runs by chance — so the assertion is over the payload
  with its two legitimate hex values removed, plus the stronger one: the
  payload's keys are *exactly* the four a pass may have and the three a failure
  may have, so the entry has no field personal data could be put in at all.
- [x] 5.5 Probe that the age anchors stay out of the record's own anchoring:
  writing an age check's audit anchor leaves the anchor index byte-for-byte
  unchanged and its latest anchor exactly as it was; an empty index stays empty
  (`value: null`, which means nothing anchored and not an index that could not
  be read); and the one queue is shared, so an age anchor and a record anchor
  are never signed at once.

## 6. The gate

- [x] 6.0 Carry over §4.5: `server/src/age-gate.ts` remembers the request each
  session was begun with, so a proof answering a request the server did not
  issue has something to be refused against. Verify a session the gate never
  began looks up `unknown`; that recording a judgement for one is refused rather
  than silently creating it; that the request handed back names the session it
  was begun with and not another session's; and that an unknown reference is
  answered **identically** to a begun-but-unjudged one, so nothing leaks which
  references exist. (The route-level refusal with nothing asked of the chain is
  §7.4, which is where the chain is reachable.)
- [x] 6.1 Add `server/src/age-session-ref.ts` minting
  `age-<UTC stamp>-<ten random base32>`, shaped as a factory as
  `web/src/services/order-ref.ts` is, with the clock and the randomness
  injected. Verify `server/src/age-session-ref.test.ts` asserts the format, ten
  random characters from the base32 alphabet, that two mints differ, and the
  unbiased `byte & 31` distribution the order-reference tests already assert.
- [x] 6.2 Add `server/src/age-gate.ts` holding sessions in memory: a session
  begun, a session judged once, and the lock state. Verify in
  `server/src/age-gate.test.ts` that an unjudged session is locked, a passed
  one unlocked, a failed one locked, an `unavailable` one locked, and a
  reference never minted locked rather than refused.
- [x] 6.3 Probe the gate in the failing direction: a second proof for a judged
  session is refused and the outcome already reached stands, in both directions
  — a failing proof cannot undo a pass and a passing proof cannot undo a
  failure; and one session's pass does not unlock another. Verify each as its
  own test.
- [x] 6.4 Add the in-flight cap: refuse to begin while `AGE_MAX_CHECKS_IN_FLIGHT`
  begun checks are unjudged, saying too many are in flight and submitting
  nothing. Verify three cases — at the cap it is refused with nothing
  submitted, judging one frees room, and a fresh gate begins.
- [x] 6.5 Probe that an unlock is never written down: a freshly built gate — a
  restart — reports a passed session `locked` and `unknown`, and a source
  assertion over `age-gate.ts` shows no file handling and no reach for the
  record at all, so there is no path by which an unlock could be persisted.
  Probed by violation against a backed-up copy: adding `node:fs`, reaching for
  `./log.js`, holding a node client and reading a nonce all fire.
- [x] 6.6 Carry over the deferred half of §5.2: **an audit anchor that fails or
  throws leaves the session unlocked.** Three cases, wiring the real gate to the
  real judging and the real anchoring — a submitter that rejects, one that throws
  outright, and nothing wired to anchor with at all. Each ends `unlocked`, with
  the failure reported through the sink. The player proved their age; a
  notarisation that did not go out is the server's problem, not theirs.

## 7. The settings, the routes, and the wiring

- [x] 7.1 Add **five** settings to `server/src/config.ts`, split by kind rather
  than all required as first planned. The two an operator must choose —
  `AGE_MINIMUM_YEARS`, `AGE_IDENTITY_PROVIDERS` — are required and refuse to
  start, because a server that chose an age or an issuer would enforce a policy
  nobody asked for. The three *limits* — `AGE_ANCHOR_TIMEOUT_MS`,
  `AGE_MAX_CHECKS_IN_FLIGHT` and the new `AGE_SESSION_TTL_MS` — are optional and
  fall back to **finite** values, because an absent setting is the likeliest
  case and is the one where falling back to unbounded would be worst. Verified
  in `server/src/age-config.test.ts`: each required one absent, a minimum age
  out of range, an empty and a malformed provider list, every limit absent
  answering finite and non-zero, a limit out of range refused rather than
  defaulted, and no refusal carrying a value.
- [x] 7.2 Add all four to `.env.example` with placeholders and the reasoning
  each needs — in particular why the anchor timeout is its own setting and not
  a reuse of `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`. Verify the existing test
  that every setting the server reads appears in the tracked example file still
  passes.
- [x] 7.3 Add `POST /age-check/begin` to `server/src/http.ts`, answering the
  minted session and the request, and ignoring anything the body proposes.
  Verify in `server/src/http.test.ts`: a plain begin answers a session and a
  request; a body naming a session of the caller's choosing is answered with
  the server's own; a chain that will not finalize answers that the check could
  not be begun with no session handed out; and the cap is reported as such.
- [x] 7.4 Add `POST /age-check/finish`, judging the proof and answering the
  outcome. Verify: a good proof answers `passed`; a body with no proof is
  refused saying what was missing and with nothing asked of the chain; a
  session the server never minted is refused with nothing asked of the chain; a
  claimed outcome of `passed` on a proof that does not hold still answers
  `failed`; and a session finished twice is refused.
- [x] 7.5 Add `POST /age-check/state`, answering locked or unlocked for a
  session, and never putting the session in a URL. Verify: an unjudged session
  is locked, a passed one unlocked, and a reference never minted is answered
  **identically** to a minted-but-unjudged one, so nothing leaks which
  references exist.
- [x] 7.6 Wire the parts in `server/src/index.ts` the way the anchor parts are
  wired — one optional `AgeParts`, sharing the facilitator's signing queue and
  the record's submitter — and check the whole flow end to end with the chain
  stood in. Verified in `server/src/age-http.test.ts`: a
  begin-then-finish-then-state round that unlocks, a server with no age parts
  wired answering `locked` rather than an error, and the chain and registry
  stand-ins **throwing** rather than answering, so a route that reached for
  either would fail loudly. `npm run check` passes with nothing signed,
  submitted or spent anywhere in the suite.
- [x] 7.7 Record the change in `docs/handoff/` — `status.md` gains an
  "in progress" section saying the server half is built and **not archived**,
  with the capability table and test count recounted (it was a change behind);
  `obligations.md` gains the in-flight cap not being a defence against a
  determined caller; `next.md` says what is built and what
  `age-proof-browser` inherits. Each reads against what was built rather than
  what was planned.

## Workflow follow-up

- `age-proof-browser` is the next change and is **not** part of this one: the
  one new dependency (`@concordium/browser-wallet-api-helpers` pinned at
  3.3.0, in `web`), the call to the extension's injected
  `requestVerifiablePresentationV1`, the dev-page control and readout, and the
  by-hand live round that signs and spends.
- **Its precondition is already met**: on 2026-12-03,
  `typeof window.concordium?.requestVerifiablePresentationV1` was confirmed by
  hand to be `'function'` in Chrome against the installed Concordium Wallet for
  Web. What remains unproven there is the round trip, not the entrypoint.
- Archive this change once `npm run check` passes and the work has been
  reviewed. **This change has no by-hand browser step, and that is the point of
  the split**: it adds no browser surface, so there is nothing a browser could
  show that a test does not. The step `CLAUDE.md` requires falls to
  `age-proof-browser`, where it is the whole of the last section and where a
  stand-in and the real wallet can genuinely disagree.
