# Proposal

## Why

The MVP scope names "age verification as a real unlock that gates other, locked
features", and nothing in the repo does it. Everything the server verifies
today is about an *agent* — a badge, a token, a wallet — and a player is never
asked to prove anything about themselves. So the one claim the game most wants
to make about a player is the one it cannot make at all.

A Concordium range proof over `dob` is the right shape for it. The player's
wallet proves "born on or before this date" and the birthdate never leaves the
device; the server gets a yes, not a value it would then have to be trusted
with. That makes the unlock honest rather than ornamental: a locked feature is
locked because the server says so, and it opens because a proof the server
checked itself came back good.

## What Changes

- The server asks the player's wallet for **one statement and nothing else**: a
  range proof over `dob` built by the SDK's `addMinimumAge(18)`. No attribute
  is revealed, and the request is refused before it is anchored if any
  statement in it would reveal one.
- Before the request reaches the wallet, the server writes a **request anchor**
  (`CCDVRA`) to Concordium with a `register-data` transaction. This is not
  optional bookkeeping: a V1 request carries its anchor transaction, and the
  wallet refuses a request whose anchor is not finalized. The request is handed
  to the browser only once the chain has finalized that transaction.
- The **server decides**, with `VerificationAuditRecordV1.createChecked` from
  `@concordium/web-sdk` — already a server dependency at 12.1.0. It checks five
  things: the contexts match, the presentation verifies against the node, every
  credential is active, the request anchor is on chain, and the proven claims
  are the claims that were asked for. The browser is told passed or failed and
  cannot be the one to say so.
- A presentation whose **proven statements include a revealed value** is
  refused even if it verifies. Asking for no reveal is not the same as refusing
  one that arrives, and only the second is a guarantee.
- After a pass, the server writes an **audit anchor** (`CCDVAA`) carrying the
  hash of the audit record and no personal data.
- Both anchors go out through the **queued submitter the record's anchors
  already use**, signed by the facilitator. The SDK's own `createAndAnchor` and
  `registerAnchor` are deliberately not used: each reads the account's next
  nonce and signs internally, outside the queue, which is exactly the race the
  queue exists to prevent.
- An **age-check session** is minted by the server, never by the browser, and
  the unlock is held against it. A browser that picks its own session
  reference, or presents one it was never given, gets nothing.
- **Age-restricted features report locked** until a proof passes against the
  session asking. Their actual service calls are not built by this change: the
  lock and the unlock are real, what sits behind them is not yet.
- The trust log gains one **server-observed** entry: the outcome, the request
  anchor's transaction, and the hash of the audit record. Never the record
  itself, no date of birth, no attribute value, no account address.

**Not breaking.** No existing entry's shape, hash or position changes; no
existing route changes; a server that is never asked for an age check behaves
exactly as it does today, with every age-restricted feature locked.

**Nothing in this change signs or spends.** The submitter is injected and stood
in throughout, as the record's anchors already are in tests. The first real
transaction belongs to the follow-up change below, behind a go-ahead.

### Split out of this change, deliberately

The browser half is its own change, `age-proof-browser`: the one new dependency
(`@concordium/browser-wallet-api-helpers` pinned at 3.3.0, in `web`), the call
to the extension's injected `requestVerifiablePresentationV1`, the dev-page
control and readout, and the by-hand live round that actually signs and spends
about 11.6 CCD per check. Splitting there is not arbitrary — it is the line
where the work stops being provable without a wallet. Everything before it can
be probed in the failing direction with no chain and no extension; nothing
after it can be proved any other way than by hand in a browser.

## Capabilities

### New Capabilities

- `age-proof`: the player's age proved to the server without a birthdate — what
  is asked for, what may never be asked for, the request anchored on chain
  before the wallet sees it, who decides the outcome and on what evidence, what
  a passed proof is and is not evidence of, and what the server may keep.
- `age-gate`: what a locked feature is, how a session comes to hold an unlock,
  and the ways an unlock can never be obtained — including by a browser
  claiming one.

### Modified Capabilities

- `trust-log`: the record's vocabulary SHALL include an age verification the
  server performed, carrying its outcome, the request anchor's transaction and
  the audit record's hash — and SHALL have nowhere to put a birthdate, an
  attribute value or an account address.
- `trust-anchor`: anchors that are **not** the record's head SHALL share the one
  queue over everything the fee-paying account signs, and SHALL NOT enter the
  record's anchor index or change its standing. Two kinds of anchor now exist
  and a reader must not be able to mistake one for the other.
- `server-runtime`: the server SHALL offer a request that begins an age check
  and one that finishes it, SHALL mint the session reference itself, SHALL
  answer whether a session is locked, and SHALL require the settings an age
  check needs.
- `shared-types`: the shapes of an age-check session, of an age proof's
  outcome, of a gate's state and of the new log entry SHALL be defined once in
  the shared vocabulary, because the server writes them and the browser reads
  them.
- `dev-round-page`: the harness's log readout SHALL describe every payload kind
  the record's vocabulary allows, SHALL tell an age check that reached no
  judgement apart from one that failed, and SHALL show nothing personal. Added
  during section 1 rather than planned: the readout narrowed to deliveries *by
  elimination*, so a fourth payload kind broke its compile — correctly, and the
  fix is a behaviour worth writing down rather than a line quietly added.

## Impact

- **New, in the server**: the claims builder and its refusal, the request
  anchoring and the wait for finalization, the judgement wrapping
  `createChecked`, the reveal check over the proven statements, the audit
  anchoring, and the session gate. All of it behind injected ports, so none of
  it reaches the chain in a test.
- **Touched**: `server/src/http.ts` (two new requests, one new answer),
  `server/src/config.ts` and `.env.example` (the settings an age check needs),
  `server/src/recording.ts` (one new entry), `packages/shared-types`.
- **Not touched**: `server/src/anchor-node.ts`, whose queued submitter is
  reused exactly as it is; `server/src/log-chain.ts`, whose hashing is
  unchanged; `server/src/anchor-index.ts` and `anchor-standing.ts`, which stay
  about the record's head alone; every existing route and entry shape.
- **Dependencies**: none new in this change. `@concordium/web-sdk@12.1.0`
  already ships the whole V1 flow at `@concordium/web-sdk/wasm`, confirmed
  loading under the Node in `.nvmrc`. The browser's one new dependency belongs
  to `age-proof-browser`.
- **It will spend real CCD — later.** Two `register-data` transactions per
  check, about 11.6 CCD at the fee measured on 2026-12-03. Nothing in this
  change submits one.
- **It publishes nothing about a player.** The anchored bytes are a type, a
  version and a hash. The log entry adds a transaction and a hash. No
  birthdate, no attribute value, no account address, and no value that unlocks
  anything the server holds.
- **The facilitator gains a third signer.** The queue already makes that safe
  and this change uses it rather than working around it — but it sharpens the
  dedicated-anchor-account fix already owed in `docs/handoff/obligations.md`,
  which should now be read as covering these anchors too.
