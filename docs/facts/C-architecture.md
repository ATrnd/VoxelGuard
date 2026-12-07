# C — architecture

Read-only survey, 2026-12-07. Every claim carries a `file:line` or a spec name.
Nothing here was run; no process was started and nothing was spent. Settings are
named, never valued.

---

## 1. Processes and ports

Four long-lived processes, plus one build-time preview that shares the web port.

| Process                                      | Port               | Bind address                                                                            | Setting that configures it                                              | npm script                                                                                              |
| -------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Web dev server (Vite)                        | 5173, `strictPort` | Vite default (all interfaces unless overridden — **unconfirmed**, not pinned in config) | none; hard-coded `web/vite.config.ts:29-30`                             | `npm run dev:web` → `package.json:14`, `web/package.json:7`                                             |
| Vite preview (built pages)                   | 5173, `strictPort` | as above                                                                                | none; hard-coded `web/vite.config.ts:42-43`                             | `npm run preview --workspace @voxel-guard/web` (`web/package.json:9`) — **no root-level script exists** |
| Game server                                  | 8787 default       | `127.0.0.1`, a constant                                                                 | `PORT` (`server/src/config.ts:370`, default `server/src/config.ts:139`) | `npm run dev:server` → `package.json:15`, `server/package.json:7`                                       |
| x402 facilitator (inside the server process) | 8789 default       | `127.0.0.1`, a constant                                                                 | `CCD_FACILITATOR_PORT` (`server/src/config.ts:493`, default `:147`)     | started by the server, `server/src/paying.ts:188-198`                                                   |
| Merchant agent                               | 8788 default       | `127.0.0.1`, a constant                                                                 | `AGENT_PORT` (`agent/src/config.ts:251`, default `:115`)                | `npm run dev:agent` → `package.json:16`, `agent/package.json:7`                                         |

Bind-address constants, and why they are not settings:

- Server and facilitator: `LISTEN_ADDRESS = '127.0.0.1'`, `server/src/http.ts:49`
  (facilitator imports the same constant, `server/src/facilitator.ts:27,176`).
- Agent: `LISTEN_ADDRESS = '127.0.0.1'`, `agent/src/http.ts:16`, used at
  `agent/src/index.ts:35`.
- Spec: `openspec/specs/server-runtime/spec.md` §"The server answers only the
  local machine" (L12); `openspec/specs/merchant-agent/spec.md` §"The agent is a
  separate service, reachable only locally" (L12).

Addresses the processes use to reach each other:

| Setting                                                             | Points at                                       | Read by                                                                                 |
| ------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| `WEB_ORIGIN` (`server/src/config.ts:395`)                           | `http://localhost:5173`                         | server CORS, `server/src/http.ts:70-75`                                                 |
| `VITE_SERVER_URL`, default `http://127.0.0.1:8787`                  | the game server                                 | browser, `web/src/services/server-url.ts:15,37`                                         |
| `AGENT_URL` (`server/src/config.ts:500`, `agent/src/config.ts:264`) | `http://127.0.0.1:8788`                         | server, to buy (`server/src/paying.ts:219`); agent, to name the resource it charges for |
| `AGENT_FACILITATOR_URL` (`agent/src/config.ts:270`)                 | `http://127.0.0.1:8789`                         | agent → facilitator over HTTP, `agent/src/merchant.ts:92`                               |
| `CCD_NODE_ADDRESS` / `CCD_NODE_PORT` / `CCD_NODE_TIMEOUT_MS`        | Concordium testnet gRPC                         | server + agent, same names in both                                                      |
| `CCD_REGISTRY_URL` / `CCD_REGISTRY_TIMEOUT_MS`                      | `https://agent-registry-mcp.concordium.com/mcp` | server + agent                                                                          |

**There is no local registry MCP process.** The registry is a remote https MCP
endpoint reached by `fetch` with JSON-RPC `tools/call`
(`packages/concordium-registry/src/registry.ts:194-195,278-280`); plain http is
refused (`.env.example`, `CCD_REGISTRY_URL` note). Two tools only: `check_badge`
and `get_agent_wallet` (`packages/concordium-registry/src/registry.ts:16,45,53`).

Dev and preview **cannot run at once** — same port, `strictPort` on both
(`web/vite.config.ts:29-43`). The agent and facilitator may start in any order:
the agent listens before it is ready (`agent/src/index.ts:9-12,32-39`).

Node is pinned to 26.13.1 (`.nvmrc`, `package.json:10`). Both server and agent
load `../.env` themselves via `--env-file` (`server/package.json:7-8`,
`agent/package.json:7-8`); no code opens the file (`server/src/index.ts:5-7`).

---

## 2. Every server route

All request bodies are JSON. Every one of these parsers **rejects unexpected
fields rather than ignoring them** — a caller may never smuggle an `outcome`, a
`role`, a `payTo`, a `key` or an `unlocked`. Routing is one function,
`createRequestHandler`, `server/src/http.ts:552-971`.

Two body caps, both required per route with no default (`server/src/http.ts:423`):
`MAX_BODY_BYTES = 4096` (`:85`) and `MAX_PROOF_BODY_BYTES = 65536` (`:104`). The
proof cap exists because a real `VerifiablePresentationV1` came back 413 under
the identifier-sized cap (`server/src/http.ts:87-104`). Spec:
`server-runtime` §"A request body is capped by what its own route could carry"
(L1115).

CORS: one origin, never `*`, and only when that origin asked
(`server/src/http.ts:70-75`); preflight answers `GET, POST, OPTIONS` +
`content-type` (`:566-573`).

| Method | Path                                | What it does                                                                                                       | Request                                                    | Response                                                                                                                                         | Cap       | Writes trust log                                                                       | Signs / spends                                                                                                   | Source                                              | Spec requirement                                            |
| ------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| POST   | `/verify`                           | Server's own badge verdict on a claimed token, via the registry                                                    | `{claimedToken: string\|null}` exactly (`:115-153`)        | `VerificationResult` (`verdictFor`, `badge-check.ts:144`); 400 `{error}`; 413                                                                    | 4096      | **yes** — `verification` entry after the answer (`:599`, `recording.ts:64`)            | no                                                                                                               | `server/src/http.ts:578-602`                        | server-runtime L259, L278, L305; `agent-badge-check`        |
| POST   | `/pay`                              | Pays one order: ledger guard, re-verify, payee from registry, cap + balance, then x402 buy from the agent          | `{order, claimedToken, amountAtomic}` exactly (`:211-249`) | `PaymentOutcome`; 503 when paying is unwired; 400; 413                                                                                           | 4096      | **yes** — `payment` entry, then `delivery kept/not-kept` (`:633`, `paying.ts:120-126`) | **yes** — player account signs the EUDemo transfer; facilitator signs the fee at `/settle`; then a record anchor | `server/src/http.ts:604-670`                        | server-runtime L325, L352, L370, L403, L429; `x402-payment` |
| POST   | `/payment-status`                   | Reads the ledger, and the chain only when the ledger is not final. Submits nothing                                 | `{order}` exactly (`:259-288`)                             | `PaymentOutcome`; 503; 400; 413                                                                                                                  | 4096      | no                                                                                     | no                                                                                                               | `server/src/http.ts:672-697`                        | server-runtime L448, L498                                   |
| POST   | `/delivery`                         | Answers what was bought for an order, with two relative paths. Buys nothing, never reaches the agent               | `{order}` exactly (`:383-412`)                             | `DeliveryAnswer` `{outcome:'delivered', delivery:{deliveryRef, viewPath, downloadPath}}` or `{outcome:'failed', reason}` (`delivery.ts:104-128`) | 4096      | no                                                                                     | no                                                                                                               | `server/src/http.ts:699-725`                        | server-runtime L556, L586, L644; `delivery`                 |
| GET    | `/delivery/view?delivery=<ref>`     | Serves the markdown form inline                                                                                    | query param `delivery` (`delivery.ts:38`)                  | 200 `text/markdown; charset=utf-8`; 404 `{error}`; 503 `{error}`; 503 when unwired                                                               | n/a       | **yes** — `delivery served`/`refused` (`:900-904`)                                     | no                                                                                                               | `server/src/http.ts:883-907`, `delivery.ts:151-157` | server-runtime L613                                         |
| GET    | `/delivery/download?delivery=<ref>` | Serves the JSON form as an attachment                                                                              | same                                                       | 200 `application/json`, `content-disposition: attachment; filename="voxel-guard-report-<ref>.json"` (`:467-472`, `delivery.ts:158-163`)          | n/a       | **yes** — same pair                                                                    | no                                                                                                               | `server/src/http.ts:883-907`                        | server-runtime L613                                         |
| GET    | `/log`                              | The hash-chained record, its verdict and its on-chain standing, together and never separately                      | none                                                       | `{...LogView, anchor}`; `anchor:{outcome:'none'}` when unwired; 503 when unreadable (`:917-923`)                                                 | n/a       | no                                                                                     | no                                                                                                               | `server/src/http.ts:909-937`                        | server-runtime L661, L736; `trust-log`                      |
| POST   | `/anchor`                           | Anchors the record's head on demand: register-data from the fee account                                            | **carries nothing**; `''` or `{}` only (`:488-512`)        | `AnchorWriting`; 503 when unwired; 400; 413                                                                                                      | 4096      | no                                                                                     | **yes** — facilitator account signs a register-data transaction and pays a CCD fee                               | `server/src/http.ts:850-876`                        | server-runtime L801, L833, L852; `trust-anchor`             |
| POST   | `/age-check/begin`                  | Mints a session, builds the range claim, writes the request anchor, waits for finalisation, hands back the request | **carries nothing**; `''` or `{}` only (`:743-746`)        | `{session, request}`; 429 over the in-flight cap; 503 refused/unwired; 400; 413                                                                  | 4096      | no                                                                                     | **yes** — facilitator signs a register-data request anchor (`CCDVRA`)                                            | `server/src/http.ts:727-770`                        | server-runtime L877, L979; `age-proof` L56, L83             |
| POST   | `/age-check/finish`                 | Looks the session up, judges the presentation against the request the server issued, records the judgement once    | `{session, presentation}` exactly (`:337-372`)             | `AgeOutcome`; 404 unknown session; 409 already judged; 503 unwired; 400; 413                                                                     | **65536** | **yes** — `age-verification` entry after the answer (`:816`)                           | **yes, on a pass only** — facilitator signs the audit anchor (`CCDVAA`)                                          | `server/src/http.ts:772-819`                        | server-runtime L904, L1071; `age-proof` L111, L131, L197    |
| POST   | `/age-check/state`                  | Whether this session may use the gated feature                                                                     | `{session}` exactly (`:299-327`)                           | `{state:'locked'\|'unlocked'}`; `locked` also when age checking is unwired (`:826`); 400; 413                                                    | 4096      | no                                                                                     | no                                                                                                               | `server/src/http.ts:821-848`                        | server-runtime L953; `age-gate`                             |
| GET    | `/health`                           | Up, and which network                                                                                              | none                                                       | `{up:true, network}` (`answers.ts:29-31`)                                                                                                        | n/a       | no                                                                                     | no                                                                                                               | `server/src/http.ts:939-942`                        | server-runtime L95                                          |
| GET    | `/status`                           | Health plus one read-only look at the chain                                                                        | none                                                       | `{up:true, network, chain}` (`answers.ts:38-40`); 500 only if the chain client breaks its contract                                               | n/a       | no                                                                                     | no                                                                                                               | `server/src/http.ts:944-959`                        | server-runtime L114, L133                                   |
| —      | any POST-only path reached by GET   | 405 `{error:'method not allowed'}`                                                                                 | —                                                          | —                                                                                                                                                | —         | no                                                                                     | no                                                                                                               | `server/src/http.ts:186-195,961-967`                | server-runtime L12                                          |
| —      | anything else                       | 404 `{error:'not found'}`                                                                                          | —                                                          | —                                                                                                                                                | —         | no                                                                                     | no                                                                                                               | `server/src/http.ts:969`                            | —                                                           |

**Contradiction with the brief:** the route is `/age-check/state`, not
`/age-check/status` — `AGE_STATE_ROUTE = '/age-check/state'`,
`server/src/http.ts:183`, and the browser agrees (`web/src/services/age-check.ts:119`).
All three age routes are POST on purpose: a session reference must not land in
an access log, a referrer or a shoulder view (`server/src/http.ts:174-180`).

### The facilitator's own routes (same process as the server, port 8789)

| Method   | Path         | What it does                                                               | Request                                 | Response                                                                                             | Cap      | Signs / spends                          | Source                              |
| -------- | ------------ | -------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- | ----------------------------------- |
| GET      | `/supported` | Advertises `exact` on the testnet CAIP-2 id                                | none                                    | `facilitator.getSupported()`                                                                         | n/a      | no                                      | `server/src/facilitator.ts:117-120` |
| POST     | `/verify`    | Verifies a payment payload. Signs nothing, so it does not take the queue   | `{paymentPayload, paymentRequirements}` | library verify result; 400                                                                           | **none** | no                                      | `server/src/facilitator.ts:140-142` |
| POST     | `/settle`    | Signs the fee, submits, waits for finalisation — all inside one queue hold | same                                    | library settle result; a thrown settle is still answered 200 with our own `errorReason` (`:151-164`) | **none** | **yes** — `CCD_FACILITATOR_SIGNING_KEY` | `server/src/facilitator.ts:144-148` |
| POST     | other        | 404                                                                        | —                                       | `{error}`                                                                                            | —        | no                                      | `server/src/facilitator.ts:150`     |
| non-POST | other        | 405                                                                        | —                                       | `{error}`                                                                                            | —        | no                                      | `server/src/facilitator.ts:123-126` |

Finalisation is required, timeout 60 000 ms, set explicitly
(`server/src/facilitator.ts:51,58-63`). **Gap:** `readBody` here has no byte
cap at all (`server/src/facilitator.ts:73-85`), unlike every route on 8787. It
is loopback-only and unauthenticated.

### The merchant agent's own routes (port 8788)

| Method | Path                      | What it does                                                                                                                                                                               | Request                                                                | Response                                                                                                                                                                                   | Cap                       | Writes trust log                  | Signs / spends                                                         | Source                                                               |
| ------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- | --------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| any    | `/health`                 | Ready, or not ready and why. Always answers                                                                                                                                                | none                                                                   | 200 `{ready:true}`; 503 `{ready:false, reason}`                                                                                                                                            | n/a                       | no (the agent keeps no trust log) | no                                                                     | `agent/src/serve.ts:46-54`; `NOT_READY_STATUS=503` `:32`             |
| GET    | `/report?order=<ref>`     | The paid resource. Unpaid → 402 + requirements in the `PAYMENT-REQUIRED` header; paid → verify, refuse a missing order, settle through the facilitator, then check the chain, then deliver | `PAYMENT-SIGNATURE` header; `order` query param (`merchant.ts:63,130`) | 402 + requirements; 400 `{error: NO_ORDER_REASON}`; 404; settlement failure passed through; 503/409/400 from `deliver`; 200 `{order, transaction, markdown, json}` (`merchant.ts:203-208`) | n/a (headers, not a body) | no                                | **no key at all** — settling is delegated to the facilitator over HTTP | `agent/src/merchant.ts:115-210`, gated by `agent/src/serve.ts:56-65` |
| any    | `/report` while not ready | Refused with a reason, deliberately **not** 402                                                                                                                                            | —                                                                      | 503 `{error, ready:false}`                                                                                                                                                                 | n/a                       | no                                | no                                                                     | `agent/src/serve.ts:57-60`, `:24-32`                                 |
| any    | anything else             | 404 `{error:'no such resource'}`                                                                                                                                                           | —                                                                      | —                                                                                                                                                                                          | —                         | no                                | no                                                                     | `agent/src/serve.ts:67`                                              |

`deliver` is the agent's second gate, after settlement: 400 no order, 409 the
chain says this transaction did not pay this agent, 503 unable to establish or
produce (`agent/src/deliver.ts:40-115`). Spec:
`openspec/specs/merchant-agent/spec.md` §"The agent establishes its own payment
on the chain" (L148), §"A request names the order, and nothing that decides
anything" (L122), §"One report per order, byte for byte" (L216).

---

## 3. Keys and signing

Two Concordium accounts, both held by the **server process only**, both named by
setting and never by value.

| Role                    | Account setting           | Key setting                            | Held in                                                                      | Signs                                                                                                                                         |
| ----------------------- | ------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Payer (the player)      | `CCD_PLAYER_ACCOUNT`      | `CCD_PLAYER_SIGNING_KEY` (secret)      | `server/src/paying.ts:202-206`, `server/src/payer.ts:130-157`                | the EUDemo transfer, as the x402 `exact` client payload                                                                                       |
| Facilitator (fee payer) | `CCD_FACILITATOR_ACCOUNT` | `CCD_FACILITATOR_SIGNING_KEY` (secret) | `server/src/paying.ts:188-198`; anchors at `server/src/anchor-node.ts:80-81` | the payment's transaction fee at `/settle`; **and** every `register-data` transaction: record anchors, age request anchors, age audit anchors |

| Transaction type                                                   | Signing account | Where                                                             |
| ------------------------------------------------------------------ | --------------- | ----------------------------------------------------------------- |
| EUDemo payment (`exact` scheme)                                    | player          | `server/src/payer.ts:135-141`                                     |
| Payment fee + submission                                           | facilitator     | `server/src/facilitator.ts:144-148`                               |
| Trust-log anchor (`register-data`, JSON, 164–167 bytes)            | facilitator     | `server/src/anchor-node.ts:80-104` via `server/src/anchor.ts:137` |
| Age **request** anchor (`register-data`, CBOR `CCDVRA`, ~61 bytes) | facilitator     | `server/src/age-proof.ts:248`                                     |
| Age **audit** anchor (`register-data`, CBOR `CCDVAA`)              | facilitator     | `server/src/age-anchoring.ts:126`                                 |

The facilitator account never holds EUDemo and needs no allow-list entry — it
sponsors the fee and nothing else (`server/src/facilitator.ts:10-13`;
`x402-payment` §"The fee payer holds none of the paid asset" L97).

### The shared account and its nonce queue

One account signs payments **and** every anchor, so two concurrent signings
would be built against the same next nonce and the chain would accept one. The
queue exists to stop a payment losing that race.

- Implementation: `createSigningQueue`, `server/src/signing-queue.ts:42-49` —
  one tail promise, followed on both settlements so a thrower does not strand
  the work behind it.
- **One instance**, created beside the account it protects at
  `server/src/paying.ts:170`, handed out rather than constructed by callers
  (`server/src/paying.ts:156-163`).
- Given to the facilitator at `server/src/paying.ts:196`; to the record's anchor
  writer at `server/src/index.ts:69`; to the age request anchors at
  `server/src/index.ts:106`; to the age audit anchors at
  `server/src/index.ts:116`.
- **Deliberately asymmetric** (`server/src/signing-queue.ts:20-31`): a
  settlement holds the queue for its whole duration including the 60 s
  finalisation wait, because `@x402/concordium` signs, submits and waits inside
  one indivisible call; an anchor releases it at submission, because the nonce
  is spent there and holding it through a wait would let a notarisation delay a
  payment. The nonce itself is read inside the hold
  (`server/src/anchor-node.ts:85-88`).
- The SDK conveniences `VerificationRequestV1.createAndAnchor` and
  `registerAnchor` are **not used**: they read the nonce and sign on their own
  behalf, outside the queue (`server/src/age-proof.ts:17-24`;
  `docs/handoff/concordium.md:269-272`). `age-proof.source.test.ts` holds that.

### Who holds nothing

- **The merchant agent holds no Concordium key and no account.** Its settings
  have no field one could be put in (`.env.example`, "the merchant agent"
  section); it reaches the facilitator only over HTTP
  (`agent/src/merchant.ts:92`); spec `merchant-agent` §"The agent holds no key
  to the chain" (L90). Its payment wallet is not a setting either — it asks the
  registry about its own `AGENT_TOKEN_ID` (`agent/src/own-wallet.ts:89-104`),
  so there is one source of truth for where it is paid.
- **The browser never holds a key.** It asks the server to pay exactly as it
  asks the server to verify (`.env.example`, "paying" section). The only
  key-shaped thing the browser touches is the player's wallet **extension**,
  which it asks for a presentation and never for a key
  (`web/src/services/wallet.ts:293`).
- **The agent holds one secret, and only one:** `ANTHROPIC_API_KEY`, optional.
  It is the only process that sees it; absent means no AI summary, which is not
  a failure (`.env.example`; `agent/src/summary.ts:55,125`). Model
  `claude-haiku-5-5`, effort `medium`, max tokens 2048
  (`agent/src/summary.ts:55,58,67`). Only the report's own chain figures are
  sent.
- Config refusals name settings and have nowhere to hold a value
  (`server/src/config.ts:129-131`, `server/src/index.ts:33-36`;
  `agent/src/config.ts:105-107`, `agent/src/index.ts:22-26`). The startup line
  may mention only the port and the network (`server/src/index.ts:149-151`), and
  for the agent also its token id (`agent/src/index.ts:36-38`).

---

## 4. One full round, step by step

Browser module → runtime call → HTTP route → external party → trust log → chain.
The composition root is `web/src/game-page.ts`; it is the only kind of file that
may import both `scene` and `services` (`web/src/game-page.ts:1-10`).

1. **Player opens the page.** `web/index.html:36-37` loads
   `/src/game-page.ts`. The root builds the runtime with four real ports —
   nothing is touched at construction (`web/src/game-page.ts:150-158`) — then
   the scene (`:185-206`), the card (`:316-341`), the card flow (`:350-504`),
   the delivery panel (`:520-538`) and the service window (`:625-742`).
   No route is called. No external party. Nothing logged, nothing on chain.
2. **Gate.** The scene reports the click and nothing more
   (`web/src/game-page.ts:191`); the page decides whether anything opens and
   turns the gate busy (`:657`). `scene/gate-portal.ts`, `scene/gate-pointer.ts`
   draw it. No route.
3. **Service window.** `createServiceWindow`,
   `web/src/ui/service-window.ts`; the four tiles come from `GAME_SERVICES`
   (`web/src/game/services.ts:102-138`) and only "Market data report" is
   available (`:109`). No route.
4. **Service chosen.** `onServiceChosen` (`web/src/game-page.ts:674-738`):
   `runtime.requestRound()` → `runtime.chooseService(id)`
   (`web/src/services/round-runtime.ts:239-260`). Both are pure state
   transitions. No route.
5. **The cast of three arrives.** `buildCastPlan` sizes it from the service's
   own agent count (`web/src/game-page.ts:687`;
   `web/src/game/services.ts:63`), then one `runtime.agentArrives(agent)` per
   entry (`:720`, `round-runtime.ts:262-268`) and `castOfferFor` records the
   price off to the side so a price cannot be read off a robot (`:731`,
   `game-page.ts:171-179`). Gate turns amber (`:736`). No route.
6. **Pick an agent.** `onAgentSelected` → `flow.select` →
   `runtime.pickAgent(id)` (`web/src/game-page.ts:196-199,368-374`;
   `round-runtime.ts:270-272`). This step was once skipped and every Verify came
   back `out-of-order`; the order is fixed by
   `openspec/specs/round-steps/spec.md`. No route.
7. **Verify.** `flow.verify` → `runtime.verifyAgent`
   (`web/src/game-page.ts:375-383`; `round-runtime.ts:316-369`) → the
   verification port `POST /verify` (`web/src/services/verification.ts:195`,
   timeout `SERVER_TIMEOUT_MS = 20000`, `services/server-url.ts:18`) →
   `server/src/http.ts:578-602` → `createBadgeCheck`
   (`server/src/badge-check.ts:214`) → **registry MCP** `check_badge` over https
   (`packages/concordium-registry/src/registry.ts:45`).
   **Trust log:** one `verification` entry with the claimed token, the outcome
   and the checks, written after the answer (`server/src/http.ts:599`,
   `recording.ts:64-74`). **Chain:** nothing. The verdict is the server's own;
   a player can never send one in (`server/src/http.ts:106-114`).
8. **Pay.** `flow.pay` → `runtime.payAgent(id, amount)`
   (`web/src/game-page.ts:445-462`; `round-runtime.ts:371-488`) → the payment
   port `POST /pay` (`web/src/services/payment.ts:156`, timeout
   `PAYMENT_TIMEOUT_MS = 120000`, `services/server-url.ts:28`) →
   `server/src/http.ts:604-670`. Inside the server:
   - guards in order — ledger readable, not already attempted, re-verify through
     the registry, payee from the registry, amount well-formed and equal to the
     server's own `MARKET_DATA_REPORT_ATOMIC = '250000'`
     (`server/src/price.ts:122`), under `CCD_PAYMENT_CAP_ATOMIC`, balance
     sufficient, then recorded in the ledger **before** submission
     (`server/src/payment.ts:276-333`; `x402-payment` L193, L226);
   - `buy(payer, reportUrlFor(AGENT_URL, order))`
     (`server/src/paying.ts:213-243`, `:64-70`) — a real HTTP round trip to the
     **agent**: bare `GET /report?order=…` → 402 + `PAYMENT-REQUIRED` header →
     `createPaymentPayload` under spend controls → second `GET` carrying
     `PAYMENT-SIGNATURE` (`server/src/payer.ts:200-278`). The second fetch is
     the dividing line: nothing after it may be `refused`
     (`server/src/payer.ts:194-199`);
   - the agent verifies, refuses a missing order before settling, then settles
     through the **facilitator** `POST /settle`
     (`agent/src/merchant.ts:132-185`), which signs the fee and submits to the
     **node**, waiting for finalisation inside the signing queue;
   - the agent then asks the **node** whether that transaction really paid it
     (`agent/src/deliver.ts:81-115`, `agent/src/payment-check.ts:95`), produces
     the report from node reads (`agent/src/figures.ts:230-310`) with an
     optional **Anthropic** summary (`agent/src/summary.ts:244-294`), and
     answers `{order, transaction, markdown, json}`;
   - the server keeps that report against the order
     (`server/src/paying.ts:98-130`).
     **Trust log:** a `payment` entry, then a `delivery kept`/`not-kept` entry
     (`server/src/http.ts:633`; `server/src/paying.ts:120-126`). **Chain:** the
     EUDemo transfer, plus — after the answer has gone out and after the record
     has caught up — one `register-data` **record anchor**
     (`server/src/http.ts:634-667`, `server/src/anchoring.ts:54`). The anchor
     waits for `recorder.drained()` first; without that it pinned a head one entry
     short and the first real round missed the payment it was meant to notarise
     (`server/src/http.ts:636-649`).
9. **Deliver.** A successful payment starts its own delivery in the background
   (`round-runtime.ts:482-484,589-623`) → `POST /delivery`
   (`web/src/services/delivery.ts:141`) → `server/src/http.ts:699-725` →
   `createDeliveryService` reading the very store the paying side wrote into
   (`server/src/index.ts:141`, `server/src/delivery.ts:102-128`). No external
   party — the agent is not reachable from that module at all
   (`server/src/delivery.ts:1-8,96-101`). The relative paths become absolute
   handles in the browser (`web/src/services/delivery.ts:110-133`).
   **Trust log:** nothing. **Chain:** nothing.
10. **Report read / downloaded.** `flow.openReport` → `panelSnapshotFor` →
    `panel.open` (`web/src/game-page.ts:478-500`).
    - _Read:_ the panel fetches its own `viewHandle`
      (`web/src/ui/delivery-panel.ts:384`,
      `web/src/services/report-text.ts:84`) → `GET /delivery/view?delivery=…` →
      200 `text/markdown`.
    - _Download:_ the panel sets an `<a href>` to `downloadHandle`
      (`web/src/ui/delivery-panel.ts:295`) and the browser GETs
      `/delivery/download?delivery=…`; the `content-disposition` header is the
      only thing making it save, because the handle is cross-origin and the
      `download` attribute is inert (`server/src/http.ts:467-472`).
      **Trust log:** one `delivery served` or `delivery refused` entry per GET,
      written after the bytes go out (`server/src/http.ts:900-904`;
      `recording.ts:129-135`). **Chain:** nothing.
11. **Finish round.** The delivery panel's Finish round is the single call to
    `runtime.endRound()` on this page (`web/src/game-page.ts:526-536`;
    `round-runtime.ts:284-312`). It is all-or-none, computed on a working copy;
    the panel closes only if the runtime accepted. The subscriber then sees the
    finished phase, resets the card flow and sends everyone home
    (`web/src/game-page.ts:259-280,232-236`). No route, no log entry, no chain.

Rules that hold across the round: every recording happens **after** the answer
and `note` returns `void` so nobody can await it
(`server/src/recording.ts`, `server-runtime` §"Failing to record never changes
the answer" L716); an unconfirmed settlement is `pending` and never `failed`
(`web/src/services/round-runtime.ts:419-451`; `x402-payment` L164); anything a
previous run left in flight is settled by **reading** the chain before the
server listens, never by submitting again (`server/src/index.ts:132`).

---

## 5. The age proof, step by step

Five named waits, because a single spinner over all five says nothing
(`web/src/services/age-flow.ts:1-20,58-105`): `preparing`, `connecting`,
`recording`, `wallet`, `checking`. Cancel is offered up to and including
`wallet`, never after (`:107-112`).

1. **The locked card.** The Age-restricted shop tile is not available
   (`web/src/game/services.ts:123-127`) and carries the 18+ lock,
   `AGE_RESTRICTED_SHOP_ID` (`:73`). The lock lives in `ui`
   (`web/src/ui/age-lock.ts`, `age-lock-view.ts`, `age-lock-maths.ts`) and may
   not reach a server, so its ports are built in the composition root
   (`web/src/game-page.ts:567-574,625-655`). **The first press expands and does
   nothing else** — `ageFlow.open()` starts the proof library downloading, calls
   no route, mints no session and spends nothing
   (`web/src/game-page.ts:629-643`; `age-flow.ts:314-329`).
2. **Connect wallet.** Its own control, so a player can connect without paying
   for an anchor (`age-flow.ts:224-232,331-369`) → `createWalletPort`
   (`web/src/services/wallet.ts:221`). Ability is checked first — `absent`,
   `too-old`, `prompt-open`, `declined`, `no-answer` are all answers, not
   throws. Detection 2000 ms, prompt 180 000 ms
   (`web/src/services/wallet.ts:132,135`). **Connecting happens before the
   server is asked anything**, and that order is load-bearing: a by-hand round
   paid for an anchor and then waited for a prompt that never opened
   (`age-flow.ts:71-78,402-406`).
3. **`POST /age-check/begin`.** `ageFlow.begin()` → `checks.begin()`
   (`web/src/services/age-check.ts:117,262`) → `server/src/http.ts:727-770`.
   The in-flight cap is asked **before anything is anchored**, because beginning
   costs a fee (`:750-753`, 429). Then `age.proof.begin()`
   (`server/src/age-proof.ts:218-265`): mint the session
   (`age-gate.ts:160`, `age-session-ref.ts`), build the claims
   (`age-claims.ts`, one `addMinimumAge` range statement over `dob`), **ask
   whether anything would be disclosed and refuse unanchored if so**
   (`age-proof.ts:226-229`; `age-proof` spec L37), build the anchor bytes, refuse
   if over `MAX_REGISTER_DATA_BYTES` (256) before committing to a fee
   (`:238-241`).
4. **The request anchor is written and finalised.** `queue(() =>
submitter.submit(bytes))` — facilitator account, inside the shared queue,
   released at submission (`age-proof.ts:246-252`). Then polling for
   finalisation every `AGE_ANCHOR_POLL_MS = 1000` (`:49`) up to
   `AGE_ANCHOR_TIMEOUT_MS` (default 30 000, `config.ts:439`). A node that blinks
   is retried; only the deadline ends the wait (`:191-216`). Failures are named
   without a node's words: `NOT_SUBMITTED`, `TIMED_OUT`, `NOT_DATA`, `TOO_LONG`
   (`:156-159`). **A refusal hands back no session**, so no half-begun check can
   be held (`:60-68`). This is ~7 s on testnet and it is the chain's wait, not
   ours — and it is not optional: the wallet refuses a request whose anchor is
   not finalised (`age-proof.ts:1-16`; `docs/handoff/concordium.md:273-275`).
5. **`requestVerifiablePresentationV1`.** Step `wallet`
   (`age-flow.ts:448-460`) → `web/src/services/wallet.ts:293`, the extension's
   V1 entrypoint (presence confirmed by hand 2026-12-03,
   `docs/handoff/concordium.md:294-298`). Answers are values:
   `proof`, `declined`, `absent`, `too-old`, `prompt-open`, `no-answer`
   (`age-flow.ts:533-552`). A proof that arrives after Cancel is dropped rather
   than submitted (`age-flow.ts:450-454`).
6. **`POST /age-check/finish`.** `checks.finish(session, proof)`
   (`age-check.ts:118`) → `server/src/http.ts:772-819`, read to the 64 KiB
   proof cap. The gate is looked up **before the chain is asked anything**, so
   an unknown session costs nothing: 404 unknown, 409 already judged
   (`:796-807`). Then `age.proof.judge(found.request, presentation)`.
7. **`createChecked`'s five checks.** `VerificationAuditRecordV1.createChecked`,
   `server/src/age-proof-node.ts:66-72` — the only file in the age check that
   knows a node exists. The five, per `docs/handoff/concordium.md:257-260`:
   1. the contexts match;
   2. the presentation verifies against the node;
   3. every credential is `Active`;
   4. the request anchor is registered on chain;
   5. the proven claims match the claims that were asked for.
      The library's own message is never passed on — it can carry a block hash, a
      credential identifier or an address (`age-proof-node.ts:74-79`). A **sixth
      check is ours**: `disclosedIn` over the proven statements refuses a
      presentation that disclosed a value even when it verified, and never reads
      the value — only the tag, and not even that reaches the reason
      (`age-proof.ts:302-309,403-410`; `age-proof` spec L176).
      The mapping that must never call an outage a failure is in
      `createAgeJudging` (`age-proof.ts:348-423`): node silent before or after ⇒
      `unavailable`; slower than `CCD_NODE_TIMEOUT_MS` ⇒ `unavailable`; threw ⇒
      `unavailable`; rejected **with the node still answering** ⇒ `failed`;
      checked and nothing disclosed ⇒ `passed`. The node is asked a second time
      after any rejection, and the benefit of the doubt goes to the player. The
      four genuinely-invalid cases are pinned in
      `server/src/age-judging.test.ts:342-359`.
8. **The audit anchor.** Only after a pass is decided, `void` so it cannot
   unmake one (`age-proof.ts:350-360,415`) → `createAgeAnchoring`
   (`server/src/age-anchoring.ts:89-183`): facilitator account, shared queue,
   **waits for no finalisation** because nothing the server says depends on it
   (`:18-23`). The hash is read back out of the bytes that were registered, not
   taken from the caller (`:76-87`), and written to its own index file — never
   the record's, because a standing is decided from anchors of the record's head
   alone (`server/src/index.ts:120-122`,
   `age-anchor-index.ts:49`, `.age-anchors.jsonl`). Failures are reported on the
   server's error stream with the `[voxel-guard/server]` prefix, because the
   line arrives 14–72 s after the page already said `passed` (`:60-67`).
   Spec: `age-proof` L197, L343, L372, L406, L424.
9. **The gate unlocked.** `age.gate.judged(session, outcome)` then the answer
   (`server/src/http.ts:813-814`). The gate is **in memory and nowhere else**,
   so a restart locks everything (`server/src/age-gate.ts:1-25`;
   `age-gate` spec L186). A session is judged **once**: the first judgement
   stands, which closes replay in both directions
   (`age-gate.ts:177-191`; spec L128). Only a pass unlocks (`:192-202`).
10. **Expiry and cap.** `AGE_SESSION_TTL_MS` default 900 000 ms / 15 min
    (`config.ts:197,453`); `AGE_MAX_CHECKS_IN_FLIGHT` default 8
    (`config.ts:187,446`). Expired sessions are **swept**, not merely hidden, on
    every read and every write — no timer, because a timer is a reason for an
    idle process to stay awake (`age-gate.ts:124-147`). Expired checks do not
    count toward the cap, so an abandoned one cannot wedge it (`:148-157`).
    Being judged does **not** extend the lifetime (`:186-189`). The cap is a
    plain count and explicitly **not** a defence against a determined caller —
    recorded as owed in `docs/handoff/obligations.md`. Every limit falls back to
    a finite value on purpose (`server-runtime` L1033).
11. **`POST /age-check/state`.** `refreshGate()` after a verdict, and the lock
    comes from the server, never from the outcome just seen
    (`age-flow.ts:473-475,490-499`) → `server/src/http.ts:821-848`. A reference
    the gate never minted answers `locked`, exactly as a minted-but-unjudged or
    expired one does, so a caller cannot learn which references exist by
    watching which answer differently (`:842-845`; `age-gate.ts:166-175`).
12. **What is recorded.** Two anchor types on chain per passing check —
    `CCDVRA` request anchor before the wallet, `CCDVAA` audit anchor after the
    pass, both a hash and no personal data, ~4.43 CCD each and ~8.85 per passing
    check as measured (`docs/handoff/concordium.md:261-268`). One trust-log
    entry: `age-verification`, carrying the outcome and, on a pass, the anchor
    transaction and the record hash (`recording.ts:154-166`,
    `server/src/http.ts:816`). It holds **no personal data and names no
    session** (`trust-log` spec L367, L393) — the audit record's id is the
    constant `'age-check'`, deliberately not the session, because the session is
    the one value that unlocks something (`age-proof-node.ts:29-38`). A disclosed
    value produces **no** audit anchor: there is nothing there worth notarising
    (`age-proof.ts:404-410`).

---

## 6. Layer boundaries

Authoritative file: **`eslint.config.mjs`**. Do not restate the rules from here;
read lines 8-123 for `web/src` and 246-283 for the agent.

Elements (`eslint.config.mjs:109-118`):

`game`, `services`, `assets`, `shared`, `scene`, `ui`, `dev`, and
`shared-types` (the workspace package `packages/shared-types`, named as an
element rather than treated as external so `default: 'disallow'` does the
denying — `eslint.config.mjs:19-30`).

Who may import whom (`eslint.config.mjs:31-44`; every layer may import itself;
anything unlisted is denied by `default: 'disallow'`):

| From           | May import                                   |
| -------------- | -------------------------------------------- |
| `shared`       | `shared`                                     |
| `game`         | `game`, `shared`, `shared-types`             |
| `assets`       | `assets`, `shared`                           |
| `services`     | `services`, `game`, `shared`, `shared-types` |
| `scene`        | `scene`, `game`, `assets`, `shared`          |
| `ui`           | `ui`, `game`, `assets`, `shared`             |
| `dev`          | all seven layers + `shared-types`            |
| `shared-types` | `shared-types`                               |

Two entry categories, ordered so the first match wins
(`eslint.config.mjs:101-108`):

- `dev-entry` — `web/src/dev-page.ts` **only**. Gets all seven layers
  (`:60-63`).
- `entry` — every other top-level `web/src/*.ts`, the game page's root among
  them. Gets every layer **but `dev`** (`:10-12,65-68`), because
  `openspec/specs/dev-round-page/spec.md` requires the real interface cannot
  reach the harness. The narrower policy is the one a file added later falls
  into.

No layer's allow list contains `dev`; the only module permitted to import it is
`web/src/dev-page.ts`, behind `import.meta.env.DEV` (`eslint.config.mjs:14-18`).

Externals (`eslint.config.mjs:120-139`): `checkAllOrigins: true`, so externals
are opened first, then `three` is denied, then carved back out for `scene` and
`assets` alone — written deny-then-allow so a layer added later is denied
`three` until named.

Two single-file rules:

- `web/src/dev/round-page.ts` may not import fake services or `services` at all
  — the round page talks to the game only through `RoundRuntime`, and building
  the runtime is `round-session.ts`'s job alone (`eslint.config.mjs:142-165`).
- `agent/src/**/*.ts` may not import `**/web/**`, `**/server/**`,
  `@voxel-guard/web` or `@voxel-guard/server`: the agent is an independent party
  and code imported from the counterparty is the counterparty's word
  (`eslint.config.mjs:246-283`). It may speak `@voxel-guard/shared-types` and
  npm packages. `@concordium/web-sdk` is unaffected — the patterns match a path
  segment that is exactly `web`. Spec: `merchant-agent` §"The agent shares no
  code with the game" (L74).

`boundaries/no-unknown-dependencies` and `no-unknown-files` are both errors
(`eslint.config.mjs:124-125`), so a new file outside the element map fails lint
rather than falling into a default.

---

## Gaps and things not confirmed

- **`/age-check/status` does not exist**; the route is `/age-check/state`
  (`server/src/http.ts:183`, `web/src/services/age-check.ts:119`).
- **The facilitator reads request bodies with no byte cap**
  (`server/src/facilitator.ts:73-85`), unlike every route on 8787. Loopback-only
  and unauthenticated.
- **No root-level `preview` script.** `dev:web`, `dev:server`, `dev:agent` exist
  (`package.json:14-16`); preview must be run through the workspace
  (`web/package.json:9`).
- **Vite's bind address is not pinned** in `web/vite.config.ts` — only the port
  is. Whether it listens on loopback or all interfaces is Vite's default and
  **unconfirmed** here.
- The agent's `/health` and `/report` answer on **any** method; only the
  x402 resource is registered as `GET /report` (`agent/src/merchant.ts:101`),
  and a non-GET would fall through the library as no-payment-required ⇒ 404
  — **unconfirmed**, not read from a test.
- Nothing in this document was executed. Fee figures, finalisation times and the
  wallet's V1 entrypoint are quoted from `docs/handoff/concordium.md`, which
  records by-hand measurements.
