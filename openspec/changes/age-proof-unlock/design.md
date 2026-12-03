# Design

## Context

See `proposal.md` — Why. What shapes the approach is what the repo already has
and what the chain already demands.

- **The SDK already does all of it.** `@concordium/web-sdk@12.1.0` is a server
  dependency today, and `@concordium/web-sdk/wasm` exports the whole V1 flow:
  `VerificationRequestV1`, `VerifiablePresentationV1` and
  `VerificationAuditRecordV1`. Confirmed loading under the Node in `.nvmrc`.
  The facts behind every claim here are written up in
  `docs/handoff/concordium.md`, "Age verification".
- **A V1 request cannot exist without an anchor.** The request type carries a
  transaction reference as a required field, and the wallet builds a
  presentation by calling `createFromAnchor`, which verifies that transaction
  is **finalized**. So anchoring is not a feature we are choosing to add; it is
  the protocol, and the ~7 s finalization we measured sits inside the player's
  wait.
- **The register-data path is already built.** `server/src/anchor-node.ts`
  exposes a submitter that builds, signs and submits a `register-data`
  transaction from the facilitator account inside the signing queue, reading
  the nonce under the hold. Age-check anchors are the same transaction kind
  with different bytes.
- **There is no session concept in the server at all.** Routes are
  self-contained; order state is in memory, keyed by a reference the *browser*
  mints. An unlock cannot work that way, so a server-minted session is new
  here.
- **`Network` means two different things.** Ours is `'testnet'`
  (`server/src/config.ts`), the SDK's is `'Testnet'`.

## Goals / Non-Goals

**Goals:**

- Every decision about a proof is made in our process, from evidence, and is
  reachable through a port a test can stand in for — so the whole flow is
  probed in the failing direction with no network and nothing spent.
- The two anchors go out through the queue that already exists, with no second
  path to the facilitator's signing.
- Nothing personal can be recorded, because there is nowhere to put it — not
  as a rule somebody has to remember.

**Non-Goals:**

- Any browser code. The extension call, the dev page and the live round are
  `age-proof-browser`.
- Anything behind an unlocked feature. The lock and the unlock are real; the
  service is not built.
- Persisting an unlock. See "The gate is memory only".
- Mainnet, the Concordium ID app, WalletConnect, and the Docker verifier
  service. All three are ruled out in `docs/handoff/concordium.md`.

## Decisions

### Our process verifies, not a hosted endpoint and not a container

`VerificationAuditRecordV1.createChecked` does the five checks the `age-proof`
spec requires, against a node we already talk to, with a package we already
depend on.

*Alternatives.* The hosted verifier at
`web3id-verifier.testnet.concordium.com/v0/verify` is live but **V0 only**, so
it cannot see an anchor at all — and using it means trusting Concordium's
answer about our own gate. The `credential-verification-service` container does
V1 with anchors, but it **mounts an exported account private key**: a second
secret, a second thing to keep out of the repo, and a second signer on an
account whose signing we have just spent a change serialising. Both are worse
than a function call.

### The anchors are bytes we hand to the existing submitter

`VerificationRequestV1.createAnchor(...)` and
`VerificationAuditRecordV1.createAnchor(...)` are pure: context and claims in,
CBOR bytes out. Those bytes go to `AnchorSubmitter.submit`, and the request is
then built with `VerificationRequestV1.create(context, claims, transactionHash)`
— the same three parts `createAndAnchor` would have assembled.

**`createAndAnchor` and `registerAnchor` are not used, and this is the single
most important decision here.** Both call `grpc.getNextAccountNonce(sender)`
and sign internally. That read happens outside our queue, which is precisely
the race `trust-anchor` spent a requirement forbidding: two transactions built
against the same next nonce, one rejected, and a payment possibly the loser.
The convenience of one call is not worth reopening it. The
`trust-anchor` delta makes the prohibition normative so the next person meets
it as a rule rather than as a comment.

### `begin` waits for finalization; it does not hand out a request early

The wallet refuses a request whose anchor is not finalized, so handing one out
early converts our wait into a wallet error the player cannot act on. `begin`
submits, releases the queue, then polls `getBlockItemStatus` under its own
deadline — exactly the shape `server/src/anchoring.ts` already uses for the
record's anchor — and answers only once finalized.

*Alternative.* Answer immediately and let the browser retry until the wallet
stops refusing. Rejected: it pushes a chain detail into the browser and makes
the failure mode a confusing wallet dialog instead of a clear server answer.

*Consequence.* `begin` is a slow route, about 7 s on testnet. That is the
player's wait and it belongs in the UI copy, which is `age-proof-browser`'s
problem.

### The session is minted by the server, and it is not an order reference

A reference the browser chose would let any caller name another session and ask
whether it is unlocked — or worse, be handed one. So `begin` mints it:
`age-<UTC stamp>-<ten random base32>`, the idiom `web/src/services/order-ref.ts`
already proved, with the same fifty bits of randomness doing the work and the
stamp there only for legibility. It lives in the server because that is the
only party allowed to mint it, and it is a **distinct branded type** so it can
never be passed where an order reference is expected or vice versa.

### One session, one attempt, one anchor

A session is judged once. An attempt *is* a request, and a request is anchored
once — so a retry is a new `begin` with a new reference rather than a second
proof against an old one. This also closes replay: a presentation cannot be
submitted twice to flip an outcome, and a failure cannot be overwritten by
another try, nor a pass by a failure.

### The context carries the session; the anchored bytes carry only a hash

`VerificationRequestV1.createSimpleContext(nonce, connectionId, resourceId,
contextString)` gets a fresh 32-byte random nonce for freshness, the session
reference as the connection id, a fixed resource id naming the age-restricted
resource, and a short human-readable string the wallet shows the player.

The session reference is therefore inside the hashed request but **not** inside
the anchored bytes, which carry a type, a version and a hash. That is the same
reasoning `log-anchor` settled: a hash commits to a value without publishing
it, and publishing a reference that unlocks something on a permanent public
chain is the thing to avoid.

### The cutoff is the SDK's, reads the clock itself, and reads it in local time

`addMinimumAge(age)` becomes `addRange(dob, MIN_DATE, getPastDate(age, 1))`, and
`getPastDate` builds its bound from `new Date()`. Two things follow that are
worth stating rather than discovering.

**There is no clock to inject**, so `ageClaims` is pure in everything but the
day it runs on, and a test that pins the boundary has to pin the system time.
That is what `age-claims.test.ts` does, and asserting the boundary is worth
more than keeping the test clock-free: it is the one number in the change that
decides whether a real person is let through.

**The range is `[lower, upper[`** — `isStringAttributeInRange` returns
`upCmp < 0`, and its own doc comment says so. The `+1 day` inside
`getPastDate(age, 1)` is exactly what makes a holder who turns the minimum age
*today* fall inside an exclusive bound. Checked against
`canProveAtomicStatement` in both directions rather than reasoned about, because
an off-by-one here is a person wrongly refused.

**The bound is built from local time, not UTC.** `order-ref.ts` went out of its
way to stamp in UTC and said why; this cannot, because the arithmetic is inside
the library. The day the cutoff lands on therefore follows the server's
timezone. Recorded in `docs/handoff/obligations.md` rather than worked around:
computing our own cutoff would mean our arithmetic having to agree with the
wallet's forever, which is a worse bargain than one day of skew at one boundary
for one local player.

### The request says what it is for, and that is a protocol field

`createSimpleContext` takes a context string, and the wallet shows it to the
player beside the statement. Leaving it out is allowed and would show the player
a bare range over a date with nothing saying who asked or why.

So there is one sentence, built from the configured minimum age rather than
hardcoded: *"Voxel Guard asks you to prove you are N or older"*. It is **not** an
invented screen or a layout — `CLAUDE.md`'s rule is about those, and the
unwritten UI specs still are. But it *is* text a player reads, so it is called
out here rather than buried: the plainest true sentence, naming who is asking
and what for, and the obvious thing to change if the wording should be
different.

### Refusing disclosure in both directions, with our own check

Two separate guards, because they stop different things:

- **Outbound**, before anything is anchored: the claims we build are scanned
  for `RevealAttribute` and the request is refused if one is present. Since we
  build the claims with `addMinimumAge(18)` this should be unreachable — which
  is exactly why it is asserted rather than assumed.
- **Inbound**, after verification: `createChecked` returns the *proven*
  request, and a disclosed attribute appears in proven statements as
  `{type: 'AttributeValue', attributeTag, attributeValue}`. Any such statement
  makes the outcome failed, and the value is never read out of it.

**`noRevealRequestedStatements` is not the tool for this**, and the name
invites the mistake. It is a *wallet-side* helper that throws while building a
presentation; it is not a verifier's check and nothing in our process should
reach for it.

### Three outcomes, because an outage is not a young player

`passed` carries the request anchor's transaction and the audit record's hash.
`failed` and `unavailable` carry a reason and have nowhere to put either. The
third is not tidiness: `createChecked` returns a failure for an unreachable
node just as it does for a bad proof, and reporting "you are not old enough"
because a node timed out would be a lie told to a player. The shared shape
makes the two unmixable.

### The gate is memory only

An unlock is a fact about a session, and a session does not outlive the
process. Persisting one would mean deciding when it expires, what a restart
does to it, and how it is revoked — a design with its own change. A restart
locking everything is the safe direction to fail in, and it is stated in the
spec rather than discovered.

This is deliberately *not* coupled to the owed "orders do not survive a page
reload" item in `docs/handoff/obligations.md`. That one is about not losing
something the player paid for; this one is about not keeping something that
grants access.

### A cap on unjudged checks, because `begin` spends

Each `begin` costs about 5.8 CCD. With no caller identity there is nothing to
rate-limit per player, so the guard is a plain count: the server refuses to
begin while a configured number of its own checks are unjudged. It is three
lines in the gate, which already holds the sessions, and it is the difference
between a stuck browser costing a few CCD and costing the facilitator's whole
balance.

*Not a full defence*, and not claimed as one — a caller that judges each check
before beginning the next still spends. Properly bounding it needs a caller
identity, which this server does not have and does not need for one local
player. Recorded as owed.

### A new `AGE_*` setting family

`AGE_MINIMUM_YEARS`, `AGE_IDENTITY_PROVIDERS`, `AGE_ANCHOR_TIMEOUT_MS` and
`AGE_MAX_CHECKS_IN_FLIGHT`. Not `CCD_*`: the minimum age and the in-flight cap
are policy, not chain configuration, and folding them into the chain family
would misfile them. The anchor timeout is **its own setting rather than a reuse
of `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`** because the two waits differ in kind
— the record's anchor is fire-and-forget and can afford 60 s, whereas a player
is watching this one.

`AGE_IDENTITY_PROVIDERS` is a list of indices, turned into DIDs with
`new IdentityProviderDID(network, index)`. An empty list is refused at startup:
a check accepting no issuer can only ever fail, and failing every player with a
valid identity is worse than not starting.

### One mapping for the two meanings of "network"

A single function from our `'testnet'` to the SDK's `'Testnet'`, in one place,
asserted by a test. A string that is nearly right is the kind of thing that
fails only against the real chain, which is the most expensive place to find
it.

### The routes, and why the session is never in a URL

`POST /age-check/begin`, `POST /age-check/finish`, `POST /age-check/state`.

`state` is a POST although it reads, because the session reference would
otherwise sit in a URL — and from there in access logs, in a referrer header,
and in anybody's shoulder view. `POST /payment-status` is already this shape
for the same reason, so this follows the server's own precedent rather than
inventing one.

An unminted reference is answered **locked** rather than refused, so that a
caller cannot learn which references exist by watching which ones produce an
error.

### Where the code goes

- `server/src/age-claims.ts` — pure. Claims from a minimum age, the context,
  and the outbound disclosure refusal. No I/O, no clock of its own.
- `server/src/age-proof.ts` — the port: `begin` and `judge`, both injected, so
  `http.ts` never reaches the chain.
- `server/src/age-proof-node.ts` — the real one, holding the gRPC client and
  calling the SDK. Named and shaped after `anchor-node.ts`, and the only file
  in the change that knows a node exists.
- `server/src/age-gate.ts` — the sessions, the unlock, the single-judgement
  rule and the in-flight cap.
- `server/src/age-session-ref.ts` — the minting.

## Risks / Trade-offs

- **About 11.6 CCD per age check, two transactions.** → The VRA is not
  optional; the VAA is, and it is what makes a pass checkable by anyone outside
  this repo, which is the whole point of anchoring. The cap on unjudged checks
  bounds the obvious waste. Nothing in this change submits anything.
- **A third signer on the facilitator account.** → The queue already makes it
  safe and this change uses it rather than going around it, but it does sharpen
  the dedicated-anchor-account fix owed in `docs/handoff/obligations.md`, which
  should now be read as covering these anchors too.
- **A player waits about 7 s on `begin` before the wallet even prompts.** → It
  is the protocol's wait, not ours, and it is better spent as a clear server
  wait than as a wallet refusal. The UI copy for it belongs to
  `age-proof-browser`.
- **~~The extension may not implement `requestVerifiablePresentationV1`.~~
  Confirmed by hand on 2026-12-03**: in Chrome, against the installed
  Concordium Wallet for Web,
  `typeof window.concordium?.requestVerifiablePresentationV1` is `'function'`.
  So the entrypoint this whole change is built around exists on the wallet a
  player actually has, and the risk that every task here was wasted is closed.

  **What that finding does not yet establish**, and the distinction matters: it
  is the presence of a function, not a round trip. Whether the extension
  returns a usable V1 presentation for a real anchored request, against a real
  testnet identity, with a statement it accepts, is still unproven and can only
  be proven by the full by-hand round in `age-proof-browser`. A present
  function can still refuse, time out, or answer a shape we misread. →
  Mitigated only by that round; nothing here should be read as more settled
  than it is.
- **A verified proof says nothing about who holds the credential.** → Correct
  and intended: two players sharing one identity both pass. An age gate is a
  claim about an attribute, never an identity, and the spec says so rather than
  letting a reader assume more.
- **The in-flight cap is not a defence against a determined caller.** → Stated,
  not hidden; bounded properly only by a caller identity this server does not
  have. Recorded as owed.
- **A failure to write the audit anchor leaves a pass with no on-chain audit.**
  → The outcome still stands and the failure is reported separately, because
  refusing a pass the server actually verified would be a worse lie than a
  missing notarisation. Same trade the record's anchoring already makes.

## Migration Plan

Nothing to migrate. No existing shape, route, entry or hash changes; a server
never asked for an age check behaves exactly as it does today with every
age-restricted feature locked. Rollback is reverting the change — there is no
state written that a reverted server would trip over, because the gate is
memory only and the anchors are on a chain nothing reads unless asked.

## Open Questions

- **Whether a pass should be anchored with a public hint** — the anchors accept
  optional public info, and putting, say, the resource id in the VAA would let
  an outsider tell age-check anchors apart without decoding. Deferred: it
  changes no shape here and can be added later, and anything put there is
  permanent, so it wants its own think.
- **What an unlock should do about a reload** once the real game page exists.
  The answer today is "lock again", which is right for a gate and may be
  unpleasant for a player who just proved their age. It cannot be settled
  before the page exists.
