# Concordium facts

Testnet only. Every setting named here is documented in `.env.example`, which
is the authoritative list; the requirements are in `openspec/specs/x402-payment`
and `openspec/specs/agent-badge-check`. **Public addresses only below — no key,
ever.**

## The registry

- `https://agent-registry-mcp.concordium.com/mcp`, over MCP, the default for
  `CCD_REGISTRY_URL`. Plain http is refused. Timeout 15000 ms, longer than the
  node's, because a badge check fetches the agent's card over the internet
  before answering.
- Two questions, and they are separate: **`check_badge`** by token id gives the
  verdict and the owner; **`get_agent_wallet`** by that same token id gives the
  CIS-8004 payment-routing wallet. The payee is only ever the second answer —
  see `handoff/decisions.md`.

## The node

`grpc.testnet.concordium.com:20000`, 5000 ms timeout (`CCD_NODE_*`).

## EUDemo

- A PLT with **6 decimals**; `1000000` atomic units is 1 EUDemo.
- Its token id is spelled **`EUDemo`** by the registry, the chain and x402
  alike (`EUDEMO_ASSET` in `server/src/price.ts`).
- The one service costs **0.25 EUDemo** = `250000` atomic units.
- `CCD_PAYMENT_CAP_ATOMIC=1000000` is a backstop against a wrong price, not a
  limit the demo runs up against.

## x402

- The **merchant** is the agent: it states its own price and establishes its own
  payment on the chain before delivering. It holds no key and no account, so its
  settings have no field one could be put in.
- The **facilitator** belongs to the server, holds the fee-paying key, and
  listens on a fixed loopback port (`CCD_FACILITATOR_PORT=8789`) because an x402
  resource server asks a facilitator what it supports before serving anything.
  `AGENT_FACILITATOR_URL` must point at it. Start order does not matter: the
  agent retries and reports itself not ready on `/health` until it connects.
- Ports: server 8787, agent 8788, facilitator 8789, web dev server 5173. All on
  127.0.0.1, and that address is deliberately not a setting.

## Accounts and identities (public)

- Player, EUDemo is paid from it —
  `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`
- Facilitator, pays the chain fee in CCD and holds **no** EUDemo —
  `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`
- Legit merchant agent, **token id 1309** (`AGENT_TOKEN_ID`), registry address
  `JyP9USAPxy4jtXQMrtKT9`, payment wallet
  `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` — which here **equals**
  its owner, which is why a fixture must have wallet ≠ owner.

## Anchoring the record

- The trust log's latest hash is written with a **register-data** transaction,
  signed by the **facilitator** account above — the one that already holds CCD
  and no EUDemo, because a register-data fee is paid in CCD.
- `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`, optional, default 60000 — the same wait
  a settlement gets. A register-data transaction was observed finalising in
  about 7 s.
- Because the facilitator also settles payments, **everything that account
  signs goes through one queue**, so two transactions never claim the same
  nonce. An anchor releases the queue after submitting; a settlement holds it
  to the end, because the library will not let that call be divided. Moving
  anchors to their own account is owed before production — see
  `handoff/obligations.md`.
- The anchored bytes are at most 167 of the 256 a transaction may carry: a
  version, a position and two hashes. **No order reference and no address.**
- **An anchor costs about 5.8 CCD.** Measured by hand on 2026-12-03: the fee
  account went 19966.644427 → 19936.742820 CCD over four anchors and one
  settlement. Not sponsored, so it is the facilitator's own fee.

## Anchors written for real

All on 2026-12-03, by hand, from the harness. Each `prev` is the one above it,
which is the chain of anchors read from the chain alone.

- `986c98fc…feeb9` — the first, at entry 12. Names no predecessor.
- `1d6d90f1…4bbb3` — at entry 13, `prev` = `986c98fc…feeb9`. Decoded on
  ccdexplorer to confirm it.
- `7f16efdd…2e326` — **written with nobody pressing anything**, after the paid
  round below settled.
- `293c9345…b3f49` — at entry 18, pressed after the report was viewed and
  downloaded, to pin the three entries the automatic anchor could not reach.

The paid round that triggered the third: order
`ord-20261203-105006-yuzfgjujcz`, payment `f0476a73…20059`, 250000 EUDemo to
agent 1309's wallet.

## Payments made for real

`3fd36b2f…13605` (from the dev page) and `775fcf9f…e946` (a by-hand live
check): both finalized, each one `TokenTransfer` of 250000 EUDemo from the
player to agent 1309's own wallet.

## Age verification (researched 2026-12-03)

Every fact below was read from the current docs or from the installed package,
not from memory. Two of them have since been **confirmed against the real
chain and a real wallet** — see the by-hand section at the end of this file,
which supersedes the "nothing has been run yet" this section used to say.

- **Two proof generations, and the wallet decides which.** Read from
  `@concordium/verification-web-ui@0.2.1`'s own
  `dist/constants/walletconnect.constants.js`:
  `request_verifiable_presentation_v1` is the **Concordium ID app**,
  `request_verifiable_presentation` (V0, no anchor) is **Concordium Wallet
  (CryptoX)**. The **Concordium Wallet for Web** extension speaks both over its
  injected API — `requestVerifiablePresentation` and
  `requestVerifiablePresentationV1` — and switches testnet/mainnet in Network
  Settings.
- **We take V1 from the extension.** No WalletConnect, no project id, no phone.
  CryptoX has testnet deep-link schemes (`cryptoxtestnet`,
  `cryptox-wc-testnet`) and the ID app's registry entry has **no testnet
  variant**, so the ID app's testnet support is unconfirmed; the extension
  avoids the question entirely.
- **The whole V1 flow is already installed.** `@concordium/web-sdk@12.1.0`
  exports it from `@concordium/web-sdk/wasm` — loaded under Node 26.13.1 and
  confirmed present: `VerificationRequestV1` (`claimsBuilder`,
  `createSimpleContext`, `createAnchor`, `computeAnchorHash`, `decodeAnchor`,
  `verifyAnchor`), `VerifiablePresentationV1` (`verifyWithNode`, `verify`,
  `revealRequestedStatements`, `noRevealRequestedStatements`) and
  `VerificationAuditRecordV1` (`createChecked`, `createAnchor`, `verifyAnchor`).
  No new server dependency.
- **`createChecked` is the server's judgement**, in five steps: the contexts
  match, the presentation verifies against the node, every credential is
  `Active`, the request anchor is registered on chain, and the proven claims
  match the claims that were asked for.
- **Two `register-data` transactions per check.** The request anchor is CBOR
  `{type: 'CCDVRA', version: 1, hash: <32 bytes>, public?}`, written **before**
  the request reaches the wallet; the audit anchor is `CCDVAA`, written after a
  pass. Both carry a hash and no personal data. At the measured 5.8 CCD per
  register-data that is **about 11.6 CCD per age check**, which agrees with the
  docs' ~€0.02 per anchor.
- **`createAndAnchor` and `registerAnchor` are not used.** Both read
  `getNextAccountNonce` and sign internally, outside the signing queue — the
  nonce race the queue exists to prevent. The anchors go out as bytes from
  `createAnchor()` through the existing queued submitter.
- **The wallet refuses a request whose anchor is not `Finalized`**, so the
  player waits for finalization (about 7 s, measured) before the wallet
  prompts.
- **`dob` is mandatory on every Individual ID**, ISO8601 `YYYYMMDD`, so a test
  identity carries one. On testnet the identity provider is a mock and the
  attributes are self-entered. Accounts created with the **legacy backup file**
  cannot generate ZK proofs at all.
- **The statement is a range proof, built by the SDK**: `addMinimumAge(18)`, so
  no date arithmetic of ours. Nothing is ever revealed.
- Testnet identity-provider DIDs are `did:ccd:testnet:idp:0` through `:3`;
  the testnet chain id is `ccd:4221332d34e1694168c2a0c0b3fd0f27`.
- **Not used, and why.** The hosted verifier
  `https://web3id-verifier.testnet.concordium.com/v0/verify` is live but **V0
  only**, and trusting it means trusting Concordium to verify. The
  `concordium/credential-verification-service` Docker image does V1 with
  anchors but **mounts an exported account private key** — a second key we do
  not need, since the SDK does the same work in our own process.
- **The one new dependency** is in the browser:
  `@concordium/browser-wallet-api-helpers@3.3.0`, whose peer range is
  `@concordium/web-sdk ^12.0.2` against our 12.1.0.
  `requestVerifiablePresentationV1` arrived in its 3.2.0.
- **The extension really does expose it — checked by hand on 2026-12-03.** In
  Chrome, against the installed Concordium Wallet for Web,
  `typeof window.concordium?.requestVerifiablePresentationV1` is `'function'`.
  This was the one fact the documentation could not settle, and it is now
  settled: the V1 entrypoint exists on the wallet a player actually has.
  **It is the presence of a function and not a round trip** — whether the
  extension answers a real anchored request with a usable presentation, from a
  real testnet identity, is still unproven and waits on the full by-hand round.

## The age check, put to a real wallet (2026-12-04, by hand)

First time a real Concordium wallet has been asked for a proof by this project.
**Two request anchors were spent getting here**, and the first was wasted — see
the finding below, which is the reason it was.

**What the extension showed, on the second attempt.** A "Proof of identity"
request from `localhost`, described as a zero-knowledge proof of **age 18 or
older**, shown only as a **date-of-birth range**. No birthdate, no account
address, and no other attribute. That is the thing the whole design rests on and
it is now observed rather than inferred. The request was cancelled on the page
without being approved, so no audit anchor was written and no proof was judged.

**The finding: an installed, able wallet still answers nothing until the site is
connected.** The first attempt recorded the request anchor, paid its fee, and
then waited for a prompt that never opened. The page reported "the wallet did
not answer"; the browser console showed no error at all. The cause was that
`localhost:5173` had never been connected to the wallet. Running
`window.concordium.requestAccounts()` by hand and approving returned an account,
after which the request opened normally.

Why it was not caught earlier: `requestVerifiablePresentationV1` being a
function says nothing about whether this origin may call it, and from the page's
side an unconnected wallet is indistinguishable from one that did not answer.

**What it cost and what changed.** One anchor's fee, about 5.8 CCD, for nothing.
The browser now connects **before** the server is asked to begin a check, so an
unconnected or declined wallet cannot cost an anchor; a declined connection is
reported as a connection declined and never as an age result. The server was not
touched — `getMostRecentlySelectedAccount` answers without prompting and
`requestAccounts` throws when declined, so both halves are browser-side.

## A real proof, refused by our own server (2026-12-04, by hand)

§4.2, attempt 1. **The first time a real wallet has built and approved a proof
for this project** — and it never reached the judge. The extension reported
"Proof of identity request successful"; `POST /age-check/finish` answered **413
Payload Too Large**. **One request anchor, about 5.8 CCD. No audit anchor, no
outcome, nothing unlocked.**

**The finding: the server's body cap was smaller than a real presentation.**
`readBody` capped every route at **4,096 bytes**, which is ample for the bodies
it was written for — one token address, one order reference, one session
reference — and was never a size anybody chose for a zero-knowledge proof. The
proof route inherited it. A `VerifiablePresentationV1` carries the echoed
request, the credential DIDs, the commitments and the range proof itself,
hex-encoded, and is larger than that.

**Why no test caught it.** Every stand-in presentation in the suite is a few
hundred bytes — the right _shape_ at the wrong _magnitude_, and magnitude was
the one property no case asserted. That is the transferable lesson: a stand-in
differing from the real thing only in size will pass everything and fail on the
first real attempt.

**What is known about the real size, and what is not.** Only that it exceeds
4,096 bytes. A 413 says the body passed the cap, not how far past it went. The
cap is now **65,536 bytes on `/age-check/finish` alone**, with every other route
left at 4,096 — reasoned from the protocol's structure with roughly an order of
magnitude of headroom, and bounded above by the fact that the body is buffered
before anything authenticates. **The real figure is still owed**: §4.2's retry
reports it from the browser's network panel, and a real size anywhere near
65,536 is a finding rather than a tidy-up.

**The browser was right.** The page showed "the server reported a problem" and
unlocked nothing — the correct reading of a 413, which says nothing whatever
about a player's age. Fixed server-side in `age-proof-body-limit`; the only
browser change is a test pinning 413 by name, because that answer arrives
through a catch-all branch rather than a case written for it.

**A second number the round pinned down.** The extension displayed the range's
late end as **`Dec 05 2008`**, with the minimum age at 18 and the check made on
2026-12-04. That is the bound being **exclusive**: a holder born 2008-12-04
meets 18, and one born 2008-12-05 does not. A date shown in a UI is ambiguous
between the last date that qualifies and the first that does not — one person on
one day — so it is now asserted against the displayed string rather than against
the SDK's source.

**Running total for the age check: three request anchors, about 17.4 CCD, no
audit anchor yet.** One wasted by the §4.1a finding, one spent cancelling on
purpose to see what the wallet shows, one spent buying this finding.
