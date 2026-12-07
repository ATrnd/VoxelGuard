# A — Concordium features this project uses

Analyser A, read-only. Every row carries its source: `file:line`, a spec name,
or `docs/handoff/<file>`. Testnet only (`CCD_NETWORK=testnet`, refused
otherwise — `server/src/config.ts`). Settings are named, never valued.
Addresses, token ids and transaction hashes below are public chain facts.

## 0. Index

| #   | Feature                                                 | Real?                                                 |
| --- | ------------------------------------------------------- | ----------------------------------------------------- |
| 1   | Agent Registry / CIS-8004 badge check over MCP          | real, live registry                                   |
| 2   | EUDemo PLT transfer, 6 decimals, atomic units           | real, 7+ settled transfers                            |
| 3   | x402 with a fee-sponsoring facilitator                  | real, sponsorship read off chain                      |
| 4   | V1 verifiable presentation age proof                    | real wallet, real pass; `failed` branch stand-in only |
| 5   | `CCDVRA` / `CCDVAA` / trust-log `register-data` anchors | real, 9+ measured anchors                             |
| 6   | Node reads pinned to a block                            | **partly** — only `agent/src/figures.ts` pins         |
| 7   | Concordium Wallet for Web, injected API, V1 entrypoint  | real, by hand                                         |

---

## 1. Agent Registry / CIS-8004 badge check (MCP)

**What the project does.** Establishes an agent's role (legit / villain /
stranger / unavailable) and, separately, where a legit agent is paid. The
browser never decides a verdict (`openspec/config.yaml` core rules).

| Item                       | Detail                                                                                                                                                                                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint                   | `https://agent-registry-mcp.concordium.com/mcp`, default of `CCD_REGISTRY_URL`; plain `http` refused (`.env.example`)                                                                                                                                           |
| Protocol                   | MCP JSON-RPC 2.0 over `fetch`, hand-rolled, no MCP SDK. `initialize` → `notifications/initialized` → `tools/call`. Preferred version `2025-06-18`, server's negotiated version kept (`packages/concordium-registry/src/registry.ts:22`, `:219-261`, `:264-315`) |
| Framing                    | JSON **or** `text/event-stream`; both handled (`registry.ts:98-123`)                                                                                                                                                                                            |
| Session                    | `mcp-session-id` + `mcp-protocol-version` headers; one 404 session-recovery retry (`registry.ts:168-181`, `:325-353`)                                                                                                                                           |
| Tool 1                     | `check_badge` with `{ id: <token address>, network }` (`registry.ts:356-357`)                                                                                                                                                                                   |
| Tool 2                     | `get_agent_wallet` with `{ token_id: <decimal string>, network }` (`registry.ts:358-359`)                                                                                                                                                                       |
| Payload                    | tool result `content[0].text` is itself JSON, parsed (`registry.ts:303-314`)                                                                                                                                                                                    |
| Never throws               | every failure is a value from a closed reason set (`registry.ts:30-35`)                                                                                                                                                                                         |
| Verdict order              | `on_chain_agent_found === false` → stranger; `card_fetched === false` → **unavailable**; `badge_valid === true` → legit; else villain (`server/src/badge-check.ts:144-169`)                                                                                     |
| Claim shape guard          | base58, 15–30 chars; a numeric id or a 50-char account is refused before the registry is asked (`badge-check.ts:69-76`)                                                                                                                                         |
| Non-boolean checks dropped | registry sends `badge_embedding: "extension"`; only booleans become checks (`badge-check.ts:99-103`)                                                                                                                                                            |
| Token id                   | taken from the registry's own `token_id`, never from the request, so a payee cannot be redirected (`badge-check.ts:201-212`, `:44-52`)                                                                                                                          |
| Payee                      | `get_agent_wallet` only; `agent_wallet === null` is a real `no-wallet`; the **owner is not even parsed** (`server/src/payee.ts:1-21`, `:58-73`)                                                                                                                 |
| Agent's own wallet         | same tool, keyed by `AGENT_TOKEN_ID`, asked per payment, not cached, not a setting (`agent/src/own-wallet.ts:1-30`, `:89-104`)                                                                                                                                  |
| Browser side               | `POST /verify` (`server/src/http.ts:578`), port at `web/src/services/verification.ts`; any non-answer becomes `unavailable`                                                                                                                                     |

**Settings:** `CCD_REGISTRY_URL`, `CCD_REGISTRY_TIMEOUT_MS` (15000, longer than
the node's because a badge check fetches the card over the internet),
`CCD_NETWORK`, `AGENT_TOKEN_ID`.

**Specs:** `openspec/specs/agent-badge-check/spec.md`,
`openspec/specs/agent-verification/spec.md`.

**Tests:** `packages/concordium-registry/src/registry.test.ts`,
`server/src/badge-check.test.ts`, `server/src/payee.test.ts`,
`agent/src/own-wallet.test.ts`, `web/src/services/verification.test.ts`;
**live:** `server/src/badge-check.network.test.ts`,
`agent/src/agent-card.network.test.ts` (excluded from `npm run check` by
`server/vitest.config.mjs:14`).

**Proof.** No transaction — a badge check signs and submits nothing
(`agent-badge-check` spec, "Nothing is written"). Its evidence is the live
network test and the by-hand rounds in `docs/handoff/status.md`.

---

## 2. EUDemo PLT transfer (6 decimals, atomic units)

| Item                      | Detail                                                                                                                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token id spelling         | **`EUDemo`** — the registry, the chain and x402 all spell it this way (`server/src/price.ts:30`, `agent/src/price.ts:21`, type `EudemoAsset` in `packages/shared-types/src/price.ts`)                                                   |
| Decimals                  | 6; `1000000` atomic = 1 EUDemo (`server/src/price.ts:33,36`, `agent/src/price.ts:24`)                                                                                                                                                   |
| Price of the one service  | `250000` atomic = 0.25 EUDemo (`server/src/price.ts:122`, `agent/src/price.ts:35`)                                                                                                                                                      |
| Amounts as text           | atomic units as strings, compared as `bigint` — `JSON.stringify` throws on `bigint` and a `number` cannot hold every atomic amount (`server/src/price.ts:105-112`, `agent/src/chain.ts:40-47`)                                          |
| Money strings impossible  | `Price` has no shape a string can occupy; `'$1.00'` would silently resolve to USDR and **not** throw — measured, `server/src/x402-gate.test.ts`, reasoning in `server/src/price.ts:1-23` and `packages/shared-types/src/price.ts:10-23` |
| Transaction type on chain | `accountTransaction` / `tokenUpdate` carrying a `TokenTransfer` event (`TransactionKindString.TokenUpdate`, `TransactionEventTag.TokenTransfer` — `agent/src/chain.ts:200-251`)                                                         |
| Transfer read back        | payee + amount + token id parsed out of the finalized summary; an undecodable event is `unreadable`, never an empty list (`agent/src/chain.ts:208-250`)                                                                                 |
| Balance read              | `getAccountInfo(...).accountTokens` matched on id; absent = holds 0, including an allow-list token never added (`server/src/chain.ts:283-289`)                                                                                          |
| Token metadata read       | `getTokenInfo(TokenId.fromString('EUDemo'), <block>)`, module state CBOR-decoded for `paused/mintable/burnable/allowList/denyList/governanceAccount` (`agent/src/figures.ts:266-289`)                                                   |
| Cap                       | `CCD_PAYMENT_CAP_ATOMIC` in atomic units, checked before anything is signed, never printed (`.env.example`)                                                                                                                             |

**Settings:** `CCD_PAYMENT_CAP_ATOMIC`.

**Spec:** `openspec/specs/x402-payment/spec.md` ("A price is stated as an
explicit amount and asset").

**Tests:** `server/src/price.test.ts`, `server/src/x402-gate.test.ts`,
`agent/src/payment-check.test.ts`, `server/src/chain.test.ts`;
**live:** `server/src/payment.network.test.ts` (gated `VG_ALLOW_LIVE_PAYMENT=yes`).

**Real transactions (from `docs/handoff/concordium.md`).** All `TokenTransfer`
of `250000` atomic EUDemo, player
`4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG` → agent 1309's wallet
`3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1`:

| when             | transaction                                                        | note                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| —                | `3fd36b2f…13605`                                                   | from the dev harness page (short form only in handoff)                                                                                                                         |
| —                | `775fcf9f…e946`                                                    | by-hand live check (short form only)                                                                                                                                           |
| 2026-12-03       | `f0476a73…20059`                                                   | order `ord-20261203-105006-yuzfgjujcz` (short form only)                                                                                                                       |
| 2026-12-06       | `236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce` | **first payment from the player-facing page**, order `ord-20261206-203405-wsczeocerh`; `Finalized` in block `a2fd437ea3a50fa591843654fc154a5a63b1bd23b88d09a21390fdee7640c89c` |
| 2026-12-07 07:53 | `b54c90c12035aec352e813cd89118e45d4d6bb04ef977f2cdec38b04c1aa3986` | order `ord-20261207-075344-ugfypohxvn`                                                                                                                                         |
| 2026-12-07 08:05 | `65d82d808bd32d83a1e4bb873c70baec02473974919a76a3148ec45faa130da4` | order `ord-20261207-080525-tdns67mspt`                                                                                                                                         |
| 2026-12-07 09:22 | `4d59344092d3131598581801bf893a9ca6ccebcdac151cbf04540f951f7d9887` | order `ord-20261207-092243-epcy7kossy`                                                                                                                                         |
| 2026-12-07 09:27 | `89f75f89565eafff4aeeef6c8c2aea3cb5a35da58a7b51a2978fd5e44ad91fea` | order `ord-20261207-092729-4to5cigjwz`                                                                                                                                         |

---

## 3. x402 payment with a fee-sponsoring facilitator

Three parties, three processes, over HTTP — never by internal call.

| Role                       | Where                                                       | Key held                            | Code                                                                     |
| -------------------------- | ----------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------ |
| Payer                      | server process                                              | **player's** signing key            | `server/src/payer.ts:130-157`                                            |
| Facilitator                | server process, own HTTP listener on `CCD_FACILITATOR_PORT` | **fee-paying** key; holds no EUDemo | `server/src/facilitator.ts:54-167`, wired `server/src/paying.ts:188-198` |
| Merchant (resource server) | the **agent** process                                       | **no key, no account**              | `agent/src/merchant.ts:90-211`                                           |

| Item                  | Detail                                                                                                                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Library               | `@x402/core` + `@x402/concordium`, both `2.32.0`                                                                                                                                                                                                            |
| Network id            | `CONCORDIUM_TESTNET_CAIP2` — the literal testnet CAIP-2 id, **not** the `ccd:*` wildcard, because `getSupported` echoes the exact registration string (`server/src/facilitator.ts:30-42`)                                                                   |
| Scheme                | `exact`, per-role exports: `@x402/concordium/exact/client` (payer), `/exact/server` (merchant), `/exact/facilitator` (facilitator)                                                                                                                          |
| Round trip            | `GET /report?order=…` → `402` + `PAYMENT-REQUIRED` header → `createPaymentPayload` → `GET` again with `PAYMENT-SIGNATURE` → `200` + `PAYMENT-RESPONSE` (`server/src/payer.ts:200-278`)                                                                      |
| Header names          | `PAYMENT-SIGNATURE`, `PAYMENT-REQUIRED`, `PAYMENT-RESPONSE` — ours, **measured** against the library's own resource server, not guessed; `X-PAYMENT` was wrong (`server/src/payer.ts:41-61`)                                                                |
| Spend controls        | `allowedAssets` names `EUDemo` with `maxAmountPerPayment = CCD_PAYMENT_CAP_ATOMIC`; `spendControls: false` never used. Default `@x402/core` allows USDR only (`server/src/payer.ts:143-156`)                                                                |
| Facilitator endpoints | `GET /supported`, `POST /verify`, `POST /settle`; loopback only (`server/src/facilitator.ts:110-167`)                                                                                                                                                       |
| Finalization          | `requireFinalization: true`, `finalizationTimeoutMs = 60_000` set explicitly (`server/src/facilitator.ts:51-64`)                                                                                                                                            |
| Signing queue         | one queue in front of everything the fee account signs; `/settle` holds it for its whole duration because the library signs+submits+waits in one call, `/verify` does not take it (`server/src/facilitator.ts:87-108`, `server/src/signing-queue.ts:34-42`) |
| Merchant readiness    | `resourceServer.initialize()` asks the facilitator what it supports, so the agent cannot stand up without one; it retries and reports not-ready on `/health` (`agent/src/merchant.ts:98`, `agent/src/ready.ts`)                                             |
| Order gate            | a request naming no order is refused **after verify and before settle** — earlier breaks price discovery, later spends money (`agent/src/merchant.ts:161-170`)                                                                                              |
| Second gate           | after settlement the agent asks the chain whether that transaction really paid _it_, at least its price, finally (`agent/src/merchant.ts:188-196`, `agent/src/deliver.ts`, `agent/src/payment-check.ts`)                                                    |
| Payee source          | `terms.payTo` is the agent's own registry wallet, never read from a request (`agent/src/merchant.ts:16-19`)                                                                                                                                                 |
| Ledger                | `recorded` → `submitted` → `settled`, absolute path derived from the module's own URL (`server/src/paying.ts:72-86`, `server/src/ledger.ts`)                                                                                                                |
| Outcome algebra       | `refused` only before the signature exists; after it, `pending` at worst. `unsure` is a fourth browser-side outcome (`server/src/payer.ts:76-121`, `:184-199`; `docs/HANDOFF.md`)                                                                           |
| Explorer link         | `https://ccdexplorer.io/testnet/transaction/<hash>` — the only place the host is named (`web/src/ui/explorer-link.ts:26,52`)                                                                                                                                |
| Ports                 | server 8787, agent 8788, facilitator 8789, web 5173, all on `127.0.0.1`, which is deliberately not a setting (`.env.example`, `server/src/http.ts` `LISTEN_ADDRESS`)                                                                                        |

**Settings:** `CCD_PLAYER_ACCOUNT`, `CCD_PLAYER_SIGNING_KEY` (secret),
`CCD_FACILITATOR_ACCOUNT`, `CCD_FACILITATOR_SIGNING_KEY` (secret),
`CCD_FACILITATOR_PORT`, `CCD_PAYMENT_CAP_ATOMIC`, `AGENT_URL`,
`AGENT_FACILITATOR_URL`, `AGENT_PORT`, `AGENT_TOKEN_ID`.

**Spec:** `openspec/specs/x402-payment/spec.md`, `openspec/specs/payment/spec.md`,
`openspec/specs/merchant-agent/spec.md`.

**Tests:** `server/src/payer.test.ts`, `server/src/facilitator.test.ts`,
`server/src/payment.test.ts`, `server/src/after-signing.test.ts`,
`server/src/paying.test.ts`, `server/src/x402-gate.test.ts`,
`agent/src/round-trip.test.ts` (real socket, real merchant),
`agent/src/payment-check.test.ts`, `agent/src/startup-order.test.ts`;
**live:** `server/src/payment.network.test.ts`,
`server/src/agent-sells.network.test.ts`, `agent/src/live-report.network.test.ts`.

**Fee sponsorship, read off the chain** (`docs/handoff/concordium.md`). For
`236f50b6…01ce`: sponsor `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`
(the facilitator) at cost `8337649`, **sender's own cost `0`**. First time the
arrangement was read back off the chain rather than inferred from balances.

---

## 4. V1 verifiable presentation age proof

**Shape.** Browser connects the wallet → server anchors a request (`CCDVRA`) and
waits for finalization → browser hands the request to the wallet → wallet
returns a `VerifiablePresentationV1` → server judges with
`VerificationAuditRecordV1.createChecked` → on a pass, an audit anchor
(`CCDVAA`) goes out after the answer.

| Item                         | Detail                                                                                                                                                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK entry                    | `@concordium/web-sdk/wasm` — `VerificationRequestV1`, `VerifiablePresentationV1`, `VerificationAuditRecordV1`. No new server dependency                                                                                                 |
| The ask                      | `claimsBuilder().addAccountOrIdentityClaims(issuers, b => b.addMinimumAge(18)).getClaims()` (`server/src/age-claims.ts:96-110`)                                                                                                         |
| Issuers                      | `new IdentityProviderDID(network, index)` per `AGE_IDENTITY_PROVIDERS`; testnet has 0–3 (`age-claims.ts:101-103`)                                                                                                                       |
| Statement                    | one **range over `dob`**, zero-knowledge, nothing revealed. The SDK builds the bound and reads the clock itself (`addMinimumAge` → `getPastDate(age, 1)`); bound is **exclusive** and built from **local** time (`age-claims.ts:64-95`) |
| Disclosure guard (out)       | `disclosureIn` refuses `RevealAttribute` and any attribute other than `dob`, **before** anything is anchored (`age-claims.ts:128-138`, called `server/src/age-proof.ts:226-229`)                                                        |
| Disclosure guard (back)      | `disclosedIn` refuses an `AttributeValue` statement in the presentation; names the tag, never the value (`age-proof.ts:285-309`, `:403-410`)                                                                                            |
| Context                      | `VerificationRequestV1.createSimpleContext(nonce32, session, '/age-restricted', "Voxel Guard asks you to prove you are N or older")` (`age-claims.ts:149-205`)                                                                          |
| Request anchor bytes         | `VerificationRequestV1.createAnchor(context, claims)` → CBOR `{type:'CCDVRA', version:1, hash, public?}`, 61 bytes (`age-proof.ts:232`)                                                                                                 |
| Submission                   | through the shared `AnchorSubmitter` inside the signing queue (`age-proof.ts:248`)                                                                                                                                                      |
| **Not used**                 | `VerificationRequestV1.createAndAnchor` and `registerAnchor` — both read `getNextAccountNonce` and sign internally, outside the queue; held out by `server/src/age-proof.source.test.ts` (`age-proof.ts:14-23`)                         |
| Finalization wait            | poll `AGE_ANCHOR_POLL_MS = 1000` under `AGE_ANCHOR_TIMEOUT_MS` (default 30000); a throw retries, the deadline ends it. ~7 s on testnet. The wallet refuses a non-`Finalized` anchor (`age-proof.ts:41-49`, `:191-216`)                  |
| Request object               | `VerificationRequestV1.create(context, claims, TransactionHash.fromHexString(tx))` (`age-proof.ts:263,274-276`)                                                                                                                         |
| Judging                      | `VerificationAuditRecordV1.createChecked('age-check', request, VerifiablePresentationV1.fromJSON(presentation), client, network)` (`server/src/age-proof-node.ts:66-72`)                                                                |
| `createChecked`'s five steps | contexts match, presentation verifies against the node, every credential `Active`, request anchor registered on chain, proven claims match the asked claims (`docs/handoff/concordium.md`)                                              |
| Record hash                  | `VerificationAuditRecordV1.computeAnchorHash(result.result)` (`age-proof-node.ts:84-86`)                                                                                                                                                |
| Audit anchor bytes           | `VerificationAuditRecordV1.createAnchor(result.result)` — encoded by the library, not rebuilt from the hash (`age-proof-node.ts:89`)                                                                                                    |
| Audit anchor decode          | `VerificationAuditRecordV1.decodeAnchor`, must be `CCDVAA` version 1 (`server/src/age-anchoring.ts:76-87`; also `server/src/anchor-preflight.script.ts:217-227`)                                                                        |
| Liveness probe               | `getCryptographicParameters()` asked before judging **and again after any rejection** — the cheapest question, so a node timeout can never become a `failed` verdict (`age-proof-node.ts:60-63`, `age-proof.ts:325-401`)                |
| Outcome mapping              | not answering / too slow / threw ⇒ `unavailable`; rejected with the node present ⇒ `failed`; checked and nothing disclosed ⇒ `passed` (`age-proof.ts:367-422`)                                                                          |
| What the browser gets        | `AgeOutcome.anchorTransaction` = the **request** anchor (`age-proof.ts:419`). The audit anchor's transaction **can never reach a browser** (`docs/HANDOFF.md`)                                                                          |
| Body cap                     | `/age-check/finish` capped at **65536** bytes, every other route 4096; a real proof measured `Content-Length` **6377** (`docs/handoff/concordium.md`, `openspec/specs/server-runtime`)                                                  |
| Routes                       | `POST /age-check/begin`, `POST /age-check/finish`, `GET /age-check/state` (`server/src/http.ts:181-183`)                                                                                                                                |
| Session store                | in-memory `Map` session → `{phase:'judged', outcome, expiresAt}`, swept on read, expires `AGE_SESSION_TTL_MS` after the check **began**, judged once (`server/src/age-gate.ts:88-122`)                                                  |
| In-flight cap                | `AGE_MAX_CHECKS_IN_FLIGHT` (default 8) — a plain count, explicitly **not** a defence against a determined caller (`.env.example`)                                                                                                       |
| Browser SDK load             | `await import('@concordium/web-sdk/wasm')` only when a check starts, so the WASM is a separate chunk; held by `web/src/services/age-check.source.test.ts` (`web/src/services/age-check.ts:211-218`)                                     |
| Browser decides nothing      | lock state is **asked for**, never remembered; an unreadable reply shows **locked** (`web/src/services/age-check.ts:1-26`)                                                                                                              |

**Settings:** `AGE_MINIMUM_YEARS` (required, 1–120), `AGE_IDENTITY_PROVIDERS`
(required, never empty), `AGE_ANCHOR_TIMEOUT_MS`, `AGE_MAX_CHECKS_IN_FLIGHT`,
`AGE_SESSION_TTL_MS`, plus `CCD_NODE_*` and the facilitator's two settings.

**Specs:** `openspec/specs/age-proof/spec.md`, `age-gate`, `age-lock`,
`wallet-connection`.

**Tests:** `server/src/age-claims.test.ts`, `age-proof.test.ts`,
`age-proof.source.test.ts`, `age-judging.test.ts`, `age-gate.test.ts`,
`age-http.test.ts`, `age-anchoring.test.ts`, `age-recording.test.ts`,
`age-anchor-index.test.ts`, `age-session-ref.test.ts`;
`web/src/services/age-check.test.ts`, `age-check.source.test.ts`,
`age-flow.test.ts`, `wallet.test.ts`, `wallet.source.test.ts`,
`web/src/age-lock-round.test.ts`, `web/src/dev/age-panel.test.ts`.

**Real transactions.**

| what     | transaction                                                        | note                                                                                                                                  |
| -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `CCDVRA` | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | 2026-12-04 20:11:50 UTC, the first pass's request anchor                                                                              |
| `CCDVAA` | `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db` | 14 s later; carries `412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` = **exactly** trust-log entry 19's record hash |
| `CCDVAA` | `0af95df827233a66e767390c7a953addb0f7c25df5f7c1fa85175424a6037f70` | carries `d6c86cf830754f2205bae19ec9cdaaf2e40799109e9b754bbe13dfea4c647304` = entry 20's record hash; 72 s after its request anchor    |
| `CCDVRA` | `3281a4ab…e11cb`                                                   | carries a different hash — the record hash appears **only** in the audit anchor                                                       |
| `CCDVRA` | `7a250b26…`                                                        | 2026-12-04 20:43:22, the refusal; **no audit anchor follows**                                                                         |
| `CCDVAA` | `105055b4…3b5`, `b1179716…678`                                     | 2026-12-07, `age-lock`'s two passes; as the operator reported them, shortened                                                         |

Whole hashes live in `server/.age-anchors.jsonl`
(`server/src/age-anchor-index.ts:49`). Any of them reads back for free:
`npm run preflight:anchor --workspace @voxel-guard/server -- <tx>`.

**Measured costs** (`docs/handoff/concordium.md`): nine `register-data` age
anchors on 2026-12-04, all v1, 61 bytes, 524 NRG, **39.887949 CCD total, mean
4.431994**; so ~4.43 per anchor, ~8.87 per passing check, ~4.43 per refusal. The
earlier ~5.8/~11.6 figures were from the trust log's 164–167-byte JSON anchors
and are superseded.

---

## 5. Anchors: `CCDVRA`, `CCDVAA`, and the trust log's own `register-data`

Three anchor kinds, **one transaction type** (`register-data`), **one signing
account** (the facilitator), **one queue**.

| Kind           | Bytes                                                                            | Written when                                 | Waits for finalization?                           | Code                                                                                          |
| -------------- | -------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Trust-log head | UTF-8 JSON, keys `v, seq, hash, prev`, `prev` omitted when absent; 164–167 bytes | after entries accumulate, or on demand       | **yes**, and the bytes are read back and compared | `server/src/anchor-bytes.ts:77-88`, `server/src/anchor.ts:137-200`, `server/src/anchoring.ts` |
| `CCDVRA`       | CBOR `{type:'CCDVRA', version:1, hash, public?}`, 61 bytes                       | **before** the request reaches the wallet    | **yes** — the wallet refuses a non-final anchor   | `server/src/age-proof.ts:232-258`                                                             |
| `CCDVAA`       | CBOR `{type:'CCDVAA', version:1, hash}`, 61 bytes                                | **after** a pass, and it can never unmake it | **no** — submits, reports, done                   | `server/src/age-anchoring.ts:113-175`                                                         |

| Item                   | Detail                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK call sequence      | `getNextAccountNonce` (inside the queue) → `Transaction.registerData({data: new DataBlob(...)})`.`addMetadata({sender, nonce, expiry})`.`build()` → `Transaction.signAndFinalize(signable, buildBasicAccountSigner(key))` → `sendTransaction` (`server/src/anchor-node.ts:84-105`)                                      |
| Expiry                 | 300 s (`anchor-node.ts:49`)                                                                                                                                                                                                                                                                                             |
| Read back              | `getBlockItemStatus` → `Finalized` → `summary.type === AccountTransaction && transactionType === RegisterData` → `summary.dataRegistered.data` hex → bytes (`anchor-node.ts:107-133`)                                                                                                                                   |
| Size limit             | 256 bytes, the chain's `MAX_REGISTERED_DATA_SIZE`; checked by us first so the refusal is ours (`server/src/anchor-bytes.ts:38`)                                                                                                                                                                                         |
| Reader is suspicious   | unknown fields refused, not ignored; anything not exactly our shape is `unreadable` and never a reason to doubt the record (`anchor-bytes.ts:108-144`)                                                                                                                                                                  |
| Deliberately absent    | **no order reference, no delivery reference, no account address** — there is no field one could go in (`anchor-bytes.ts:14-27`, `.env.example`)                                                                                                                                                                         |
| Indexes                | `server/.anchors.jsonl` (`anchor-index.ts:37`), `server/.age-anchors.jsonl` (`age-anchor-index.ts:49`), `server/.payments.jsonl` (`paying.ts:86`) — all absolute, derived from the module's own URL after a cwd-relative path once wrote into `server/server/`                                                          |
| One account, one queue | the facilitator signs anchors **and** settles payments, so everything goes through `createSigningQueue` (`server/src/signing-queue.ts`). An anchor releases the queue after submitting; a settlement holds it to the end. Moving anchors to their own account is owed before production (`docs/handoff/obligations.md`) |
| Routes                 | `GET /log`, `GET /anchor` (`server/src/http.ts:162,170`)                                                                                                                                                                                                                                                                |
| Free read-back tool    | `server/src/anchor-preflight.script.ts` — resolves any hash and names it an age audit anchor, an age request anchor, "not a registration of data at all", or unknown to the chain (`:217-227`). **There is no equivalent tool for a payment** — named as the gap in `docs/handoff/concordium.md`                        |
| `NOT_FOUND` finding    | the node throws an `RpcError` whose `code` is the **string** `'NOT_FOUND'`, not `@grpc/grpc-js`'s numeric `status`; comparing the numeric one silently never matched (`server/src/anchor-node.ts` region, documented `docs/handoff/concordium.md`)                                                                      |

**Settings:** `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS` (default 60000),
`AGE_ANCHOR_TIMEOUT_MS` (default 30000, half the above, because a player is
waiting on it), `CCD_FACILITATOR_ACCOUNT`, `CCD_FACILITATOR_SIGNING_KEY`.
**There is no setting for whether to anchor** — a server that can start can
anchor (`.env.example`).

**Specs:** `openspec/specs/trust-anchor/spec.md`,
`openspec/specs/trust-log/spec.md`.

**Tests:** `server/src/anchor.test.ts`, `anchor-bytes.test.ts`,
`anchor-index.test.ts`, `anchoring.test.ts`, `anchor-standing.test.ts`,
`log-chain.test.ts`, `log.test.ts`, `scripts.test.ts`;
**live:** `server/src/anchor.network.test.ts` (gated `VG_ALLOW_LIVE_PAYMENT=yes`).

**Real trust-log anchors** (2026-12-03, by hand; each `prev` is the one above,
so the anchor chain is readable from the chain alone):
`986c98fc…feeb9` (entry 12, names no predecessor) → `1d6d90f1…4bbb3` (entry 13,
decoded on ccdexplorer) → `7f16efdd…2e326` (written with nobody pressing
anything, after the paid round settled) → `293c9345…b3f49` (entry 18). Only
short forms exist in `docs/handoff/concordium.md`. Measured at **~5.8 CCD per
anchor** (fee account 19966.644427 → 19936.742820 over four anchors and one
settlement). Not sponsored — the facilitator's own fee.

---

## 6. Node reads pinned to blocks — **partly, and the handoff does not claim otherwise**

Confirmed from code. Only **one** of the four node clients pins its reads.

| Client                                      | Calls                                                                                                                                                       | Pinned?                                                                                                                                                                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent/src/figures.ts:230-338`              | `getConsensusStatus()`; `getTokenInfo(TokenId, status.lastFinalizedBlock)`; `getBlocksAtHeight(status.lastFinalizedBlockHeight - n)` → `getBlockInfo(hash)` | **yes.** Every figure carries `readAt = status.lastFinalizedBlock` **by construction** — the type has no shape a bare figure can occupy (`figures.ts:33-37,120-124`)                                                                                      |
| `server/src/chain.ts:244-293`               | `getConsensusStatus().bestBlockHeight`; `getNodeInfo().peerVersion`; `getBlockItemStatus(hash)`; `getAccountInfo(address)`                                  | **no.** Status reads the **best** block height; `getAccountInfo` passes no block, so the SDK's implicit last-final block decides                                                                                                                          |
| `agent/src/chain.ts:254-285`                | `getBlockItemStatus(hash)`                                                                                                                                  | transaction-keyed. It **reads** the finalizing block out of the answer (`status.outcome.blockHash`) and carries it in the report, "because a figure without the block it was read at is an assertion rather than a fact" (`agent/src/chain.ts:56-67,280`) |
| `server/src/anchor-node.ts:70-134`          | `getNextAccountNonce`; `sendTransaction`; `getBlockItemStatus`                                                                                              | n/a — writes, plus a transaction-keyed read                                                                                                                                                                                                               |
| `server/src/age-proof-node.ts:40-93`        | `getCryptographicParameters()`; `createChecked(..., client, ...)`                                                                                           | the liveness probe is deliberately **not** a block read: parameters "do not change, and a node that will answer this is a node that is answering" (`:51-59`). What `createChecked` pins internally is the SDK's business — **unconfirmed** from this repo |
| `server/src/anchor-preflight.script.ts:393` | `getAccountInfo(address)`                                                                                                                                   | **no**, unpinned                                                                                                                                                                                                                                          |

| Item                        | Detail                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Client construction         | `new ConcordiumGRPCNodeClient(address, port, credentials.createSsl(), { timeout })`, built **once** per module because a client holds a connection (`chain.ts:247-252`, `anchor-node.ts:73-78`, `age-proof-node.ts:43-48`, `figures.ts:231-236`) |
| Transport                   | `@grpc/grpc-js@1.14.7`, TLS always (`credentials.createSsl()`); `grpc.testnet.concordium.com:20000`                                                                                                                                              |
| Our own deadline            | every read is raced against our own timer, because "the library has an option" is a weaker promise than "this function returns within the time" (`chain.ts:78-84,160-176`, `agent/src/chain.ts:136-153`)                                         |
| Finality discipline         | `status !== TransactionStatusEnum.Finalized` ⇒ pending, never failed. `summary === null` (`Upward<…>`, SDK cannot decode) ⇒ pending/`unreadable`, never failed (`chain.ts:259-281`, `agent/src/chain.ts:264-281`)                                |
| Success predicate           | `isSuccessTransaction(summary)`, the SDK's own, not a string compare — an account creation or an update has no transaction kind (`chain.ts:276-280`)                                                                                             |
| Window fan-out bound        | `MAX_CONCURRENT_BLOCK_READS = 10`; width 20, measured. Width 40 was refused by the node with `UNAVAILABLE` (`figures.ts:138-155`)                                                                                                                |
| Figures chosen by measuring | per-block counts/sizes/energy read zero on testnet; transactions-per-block averaged `2.3e-28`. Removed. `finalizationCount` is a **node-session** counter and goes backwards on restart — measured, label corrected (`figures.ts:16-66`)         |

**Settings:** `CCD_NODE_ADDRESS`, `CCD_NODE_PORT`, `CCD_NODE_TIMEOUT_MS` (5000).

**Tests:** `server/src/chain.test.ts`, `agent/src/payment-check.test.ts` (covers
`transfersFromSummary`), `server/src/sdk-network.test.ts`;
**live:** `server/src/chain.network.test.ts`.

---

## 7. Concordium Wallet for Web (injected API, connection, V1 entrypoint)

| Item                     | Detail                                                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discovery                | `detectConcordiumProvider(2000)` from `@concordium/browser-wallet-api-helpers`; a rejection is read as "there is no wallet", not an error (`web/src/services/wallet.ts:196-204`, `:132`)                              |
| Ability probe            | `typeof wallet.requestVerifiablePresentationV1 === 'function'` — checked **by looking**, never by calling, so no prompt is shown to answer a question about the player's own software (`wallet.ts:217-219`)           |
| Connection probe         | `getMostRecentlySelectedAccount()` — shows no prompt, safe before anything is pressed; also supplies the 4+4 shortened account in the window header (`wallet.ts:234-251`)                                             |
| Connect                  | `requestAccounts()`; an **empty** list is `declined`, not connected (`wallet.ts:253-277`)                                                                                                                             |
| Proof                    | `requestVerifiablePresentationV1(request)` with `VerificationRequestV1.Type` — the SDK class, not JSON (`wallet.ts:279-315`)                                                                                          |
| Prompt wait              | 180000 ms — a person is reading (`wallet.ts:135`)                                                                                                                                                                     |
| Answer algebra           | six members: `proof`, `declined`, `no-answer`, `absent`, `too-old`, `prompt-open`. **None of them is an age**, and `ProofAnswer` cannot be passed where an `AgeOutcome` is expected (`wallet.ts:85-122`)              |
| Declined detection       | code `4001`, else a loose message match on `reject/declin/denied/cancel`; biased towards "did not answer", because telling somebody "you declined" when they saw no prompt is the worse mistake (`wallet.ts:362-372`) |
| `prompt-open` detection  | matched on `/prompt\b[\s\S]*already\s+open/i` — the extension attaches no code, so the text is the only signal; asked **before** `declined` (`wallet.ts:342-348`)                                                     |
| Presentation shape check | shallow: `verifiableCredential` is an array and `presentationContext` is defined. Validity is the server's question (`wallet.ts:384-393`)                                                                             |
| Holds no key             | never has; every transaction an age check causes is the server's, signed by the server's account. Held by `web/src/services/wallet.source.test.ts` (`wallet.ts:28-31`)                                                |
| SDK types only           | `import type` from `@concordium/web-sdk/wasm` in `wallet.ts`, so no WASM lands in the `services` bundle (`wallet.ts:33-36`)                                                                                           |
| Order of operations      | **connect before the server is asked to begin** — an unconnected wallet costs a request anchor and then waits for a prompt that never opens (`wallet.ts:57-76`, `docs/handoff/concordium.md` §4.1)                    |

**Generation facts, read from the installed package, not recalled**
(`docs/handoff/concordium.md`, from
`@concordium/verification-web-ui@0.2.1/dist/constants/walletconnect.constants.js`):
`request_verifiable_presentation_v1` = Concordium ID app;
`request_verifiable_presentation` (V0, no anchor) = Concordium Wallet (CryptoX).
The **Concordium Wallet for Web** extension speaks both over its injected API.
This project takes **V1 from the extension**: no WalletConnect, no project id,
no phone. The ID app's testnet support is **unconfirmed** (its registry entry
has no testnet variant).

**Not used, and why.** The hosted verifier
`https://web3id-verifier.testnet.concordium.com/v0/verify` is live but **V0
only**, and trusting it means trusting Concordium to verify. The
`concordium/credential-verification-service` Docker image does V1 with anchors
but **mounts an exported account private key** — a second key we do not need.

**Confirmed by hand.** 2026-12-03: in Chrome against the installed extension,
`typeof window.concordium?.requestVerifiablePresentationV1` is `'function'`.
2026-12-04: a real "Proof of identity" request from `localhost`, described as a
zero-knowledge proof of age 18 or older, shown **only as a date-of-birth
range** — no birthdate, no account address, no other attribute. The range's
late end displayed `Dec 05 2008` at minimum age 18 on 2026-12-04, which pins the
bound as **exclusive**. With `AGE_MINIMUM_YEARS=120` the extension showed
`120 years or older` in red and offered **Reject only** — the wallet refused
before any proof existed.

**Tests:** `web/src/services/wallet.test.ts`, `wallet.source.test.ts`,
`web/src/age-lock-round.test.ts`.

---

## 8. The staged cast

Three robots, identical until a check has run (`openspec/specs/agents`,
`docs/visual-spec/05-robots.md` decision 1). The kinds live in a **plan** that
is consumed once and dropped — nothing reads a kind again after the arrivals are
built (`web/src/game/cast.ts:9-22`).

| Cast member                 | Claim (on chain)                      | Where in code                        | What the registry actually answers                                                                                        | Verdict                                                                                 |
| --------------------------- | ------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Legit agent, **token 1309** | token address `JyP9USAPxy4jtXQMrtKT9` | `web/src/game/cast-identities.ts:98` | `badge_valid: true`, every reported check passes, `issues: []`, `token_id: 1309`                                          | `passed` / `legit` (`server/src/badge-check.ts:164-166`)                                |
| Villain, **token 1484**     | token address `JyP9XjhfyVMA6MyyU4S8Y` | `cast-identities.ts:101`             | `on_chain_agent_found: true`, `card_fetched: true`, **`hash_matches_on_chain: false`**, an issue on field `metadata_hash` | `failed` / `villain` (`badge-check.ts:168`)                                             |
| Stranger                    | **`null`** — claims nothing           | `cast-identities.ts:103`             | **the registry is never asked**                                                                                           | `failed` / `stranger` via `strangerForNoClaim()` (`badge-check.ts:177-192`, `:216-219`) |

Each assertion above is confirmed by the live test
`server/src/badge-check.network.test.ts:48-79` (which also records at `:32-33`:
"1484's card was edited after it was pinned, so it still fetches but no longer
hashes to the on-chain `metadata_hash`"), not from handoff prose.

| Also                     | Detail                                                                                                                                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity only at arrival | `castAgentFor` sets `roleKnowledge: UNESTABLISHED_ROLE`; there is no argument that could set a role (`cast-identities.ts:120-130`)                                                                                                                                                     |
| Offers (decision 14)     | legit = the chosen service's own price; villain `100000` (0.10 EUDemo, a deliberate undercut tell); stranger `250000` (its own figure, which happens to equal the catalogue price) (`cast-identities.ts:50,61,70-88`)                                                                  |
| Not a role check         | the offer is attached when the cast is formed, the one place a kind is known, and read off the agent afterwards (`cast-identities.ts:41-49`)                                                                                                                                           |
| Naming                   | a verdict names an agent by its **registry token id** — "Agent #1309" passed, struck-through "Agent #1484" caught, "Claims to be #1484" before a check — because the registry answers with no name at all (`web/src/ui/agent-card-view.ts:83,152,300`; `openspec/config.yaml` Decided) |
| Stranger names nobody    | `on_chain_agent_found === false` returns `tokenId: null` even if the registry echoes the id it was asked about (`badge-check.ts:150-155`)                                                                                                                                              |
| Verdict looks            | villain a red X with a red marker, legit blue, stranger grey — settled by the `delivery-panel` by-hand round, 2026-12-07 (`docs/handoff/concordium.md`)                                                                                                                                |
| Payable?                 | only the legit agent — Pay is blocked on the villain and the stranger, confirmed by hand 2026-12-06 (`docs/HANDOFF.md`)                                                                                                                                                                |

**Open decision closed by this file's subject.** "How the villain's credentials
are broken" was a never-guess item in `openspec/config.yaml`; moving token 1484
into the player-facing game answered it on 2026-12-06
(`cast-identities.ts:15-21`, `openspec/config.yaml` Decided).

---

## 9. SDK packages and versions

Read from the `package.json` files. Root and `packages/*` declare **no**
`@concordium/*` or `@x402/*` dependency at all.

| Package                                  | Version  | Workspace               | package.json          |
| ---------------------------------------- | -------- | ----------------------- | --------------------- |
| `@concordium/web-sdk`                    | `12.1.0` | `web` (dependency)      | `web/package.json`    |
| `@concordium/web-sdk`                    | `12.1.0` | `server` (dependency)   | `server/package.json` |
| `@concordium/web-sdk`                    | `12.1.0` | `agent` (dependency)    | `agent/package.json`  |
| `@concordium/browser-wallet-api-helpers` | `3.3.0`  | `web` only (dependency) | `web/package.json`    |
| `@x402/core`                             | `2.32.0` | `server`, `agent`       | both                  |
| `@x402/concordium`                       | `2.32.0` | `server`, `agent`       | both                  |
| `@grpc/grpc-js`                          | `1.14.7` | `server`, `agent`       | both                  |
| `@anthropic-ai/sdk`                      | `1.14.0` | `agent` only            | `agent/package.json`  |

Subpath entry points in use: `@concordium/web-sdk` (root),
`/wasm`, `/nodejs`, `/transactions`; `@x402/concordium` (root),
`/exact/client`, `/exact/server`, `/exact/facilitator`; `@x402/core/client`,
`/server`, `/facilitator`, `/http`, `/types`.

Notes carried in `docs/handoff/concordium.md`, confirmed there rather than
here: `@concordium/browser-wallet-api-helpers`'s peer range is
`@concordium/web-sdk ^12.0.2` against our 12.1.0, and
`requestVerifiablePresentationV1` arrived in its 3.2.0. The generation facts
were read from `@concordium/verification-web-ui@0.2.1`, which is **not** a
dependency of any workspace — it was inspected, not installed as a dep
(**unconfirmed** whether it is still present in `node_modules`).

Node pinned to **26.13.1** (`.nvmrc`, `engines` in the root `package.json`).

---

## 10. Stand-ins and mocks in the player's flow

### Real on the game page (`/`, `web/src/game-page.ts`)

| Step             | Real?                                                         | Evidence                                                   |
| ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| Verify           | real — `POST /verify` → live MCP registry                     | `game-page.ts:151-154`, `web/src/services/verification.ts` |
| Pay              | real — `POST /pay` → x402 → real EUDemo                       | `game-page.ts:155`, 8 settled transfers in §2              |
| Deliver / report | real — the agent's own report, served from the server's store | `game-page.ts:156`, `game-page.ts:520-530`                 |
| Age check        | real — `POST /age-check/*` → real wallet → real anchors       | `game-page.ts:567-575`                                     |

`web/src/game-page.ts` imports no `dev` module: `eslint.config.mjs` draws the
layer boundary (the `dev-entry` category sits on `dev-page.ts`, not on the game
page), and `web/src/game-page.source.test.ts` holds the page's own chrome and
asserts it never loads `/src/dev-page.ts` (`:86`).

### Stand-ins, and where they are confined

| Stand-in                                            | What it fakes                                                                                                                                                                                                       | Confinement                                                                                                                                                                                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/src/dev/fake-services.ts`                      | verify, pay, deliver — all three ports, deterministic, gate-released rather than timed                                                                                                                              | the `dev` layer; only an entry file may import it, and the production build is **proven** to exclude the layer. Sentinel `VG_FAKE_SERVICES_ONLY_7b2e51` (`fake-services.ts:30`)                                                             |
| `realVerification` / `realPayment` / `realDelivery` | three switches in the **harness only**; all default **false**                                                                                                                                                       | `web/src/dev/round-session.ts:89-137`, `:349-356` (`realPayment` requires `realVerification`; `realDelivery` requires `realPayment`); toggled in `web/src/dev/round-page.ts:829-875`. **These names appear nowhere outside `web/src/dev/`** |
| Fake token addresses                                | `fake-services.ts:164` — deliberately **not** the real 1309/1484, so a stand-in answering like the real registry cannot be mistaken for it. `round-session.ts:182` uses `JyP9ZZZZZZZZZZZZZZZZZ` for the outage case | `dev` only                                                                                                                                                                                                                                  |
| `agent/src/facilitator.fixture.ts`                  | a facilitator signer that submits nothing                                                                                                                                                                           | agent test fixture                                                                                                                                                                                                                          |
| Stand-in presentations                              | a few hundred bytes each; the real one is 6377 — "the right _shape_ at the wrong _magnitude_", which is why the 4096-byte cap passed every test and 413'd on the first real attempt                                 | `docs/handoff/concordium.md`                                                                                                                                                                                                                |

### Real but optional — the Anthropic summary

| Item              | Detail                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| What              | the report's "In short (AI-written)" paragraph, the **one part of a report allowed to be missing**                                 |
| Model             | `claude-haiku-5-5`, adaptive thinking at `medium` effort (`agent/src/summary.ts:50-62`)                                            |
| Gate              | `ANTHROPIC_API_KEY`, **optional and deliberately left empty** in `.env.example`; no key means no summary and that is not a failure |
| Timeout           | `AGENT_SUMMARY_TIMEOUT_MS`, default 10000 — a player is waiting                                                                    |
| What is sent      | only the report's own chain figures. No key, no account, no order reference, no transaction (`.env.example`)                       |
| Who holds the key | the agent process only; the server and the browser never see it                                                                    |
| Live test gate    | `VG_ALLOW_LIVE_SUMMARY=yes` (`CLAUDE.md`), on top of `*.network.test.ts` exclusion                                                 |

### Honest limits — what is _not_ proven against the real thing

| Claim                                                                                                                            | Status                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Age gate keeps the **wrong** people out                                                                                          | **stand-in only.** A real wallet refuses before a proof exists, so `createChecked`'s rejection path has never been reached by a real presentation. Read the gate as "proven to let the right people in, and proven only against stand-ins to keep the wrong ones out" (`docs/handoff/obligations.md`) |
| Server's age `failed` outcome                                                                                                    | unreachable by hand at all — "any age a holder cannot meet is an age the wallet can see they cannot meet" (`docs/handoff/concordium.md`)                                                                                                                                                              |
| Five payment states — pending + Check again, unsure + no Retry, failed + Retry, delivery failed + Try again, a second paid round | **held by test only**; a testnet will not produce them on request. `/pay` never answers `unknown`, so `unsure` is reachable only from Check again on an order the server can no longer read (`docs/HANDOFF.md`)                                                                                       |
| Five age-lock states — no extension, extension too old, another wallet window open, an outage, the keyboard pass                 | owed at the video run (`docs/handoff/obligations.md`)                                                                                                                                                                                                                                                 |
| The real presentation's size                                                                                                     | now measured at `Content-Length` 6377, so the 65536 cap is ~10× — but that is one reading, not a bound                                                                                                                                                                                                |
| Request anchors of `age-lock`'s 2026-12-07 round                                                                                 | **not captured.** Three `CCDVRA` + two `CCDVAA` by construction, two of five named; the fee total was not measured (~22 CCD is an estimate from 2026-12-04's nine anchors)                                                                                                                            |
| An order survives a page reload                                                                                                  | **it does not.** Three of the four 2026-12-07 payments bought nothing a test could not have told us; the fix is deferred until after the submission (`docs/handoff/obligations.md`)                                                                                                                   |

---

## 11. Gaps and contradictions found between code and the handoff docs

1. **`card_sha256` does not exist in this repo.** The term appears in no source
   file, spec, or handoff document. The registry's actual failing check for
   token 1484 is **`hash_matches_on_chain: false`**, with the issue on field
   **`metadata_hash`** (`server/src/badge-check.network.test.ts:68-71`). The
   substance of the claim holds — the card no longer hashes to what is on
   chain — only the field name is wrong.

2. **"Node reads pinned to blocks" is true of one client, not of the project.**
   Only `agent/src/figures.ts` pins (`getTokenInfo(..., lastFinalizedBlock)`,
   `getBlocksAtHeight(lastFinalizedBlockHeight - n)`), and its types enforce a
   `readAt` per section. `server/src/chain.ts` reads `bestBlockHeight` for
   status and calls `getAccountInfo` with **no block argument**
   (`chain.ts:256,284`), as does `anchor-preflight.script.ts:393`. Not a
   contradiction with any handoff claim — no handoff file claims otherwise —
   but it would be wrong to present block-pinning as project-wide.

3. **Anchor cost figures are superseded in place.** The same file states ~5.8
   CCD per anchor (trust log, 164–167-byte JSON) and ~4.43 (age, 61-byte CBOR),
   and explicitly marks the earlier ~11.6-per-check estimate as too high. Both
   numbers are live and correct for their own anchor kind; quoting either alone
   as "the" anchor cost would be wrong.

4. **The `?dev-round` marker moved and the handoff index did not follow
   everywhere.** `docs/HANDOFF.md` and `status.md` are current
   (`/dev.html?dev-round`), but `web/src/dev/README.md:112-113` still describes
   the cast as the harness's `agent-legit` / `agent-villain`, which is now also
   the game page's cast (`web/src/game/cast-identities.ts`). Stale rather than
   wrong.

5. **`VERIFICATION_WEB_UI` is a research source, not a dependency.**
   `docs/handoff/concordium.md` cites `@concordium/verification-web-ui@0.2.1`'s
   `dist/` for the two proof generations. No workspace declares it. Whether it
   is still resolvable in `node_modules` is **unconfirmed** — the facts it
   supplied should be treated as recorded research, not as a live check.

6. **There is no free read-back tool for a payment.** `preflight:anchor`
   resolves anchors; a payment has to go through `getBlockItemStatus` by hand.
   `preflight:anchor` answers "not a registration of data at all" for a payment
   hash, which _looks_ like a failure and is in fact proof the chain has it and
   finalised it — that branch is reachable only after `Finalized`
   (`server/src/anchor-node.ts:125-129`). Named as the gap to close in
   `docs/handoff/concordium.md`.

7. **The audit anchor's transaction is still only in scrollback and a local
   index.** Entry 19's `anchor` field is the _request_ anchor
   (`server/src/age-proof.ts:419`), `AgeOutcome` carries the same, and
   `.anchors.jsonl` indexes only the record's anchors. The one pointer is the
   `[voxel-guard/server] age audit anchor registered: …` line on **stderr**
   (`server/src/age-anchoring.ts:142`), plus `server/.age-anchors.jsonl`.
   A reporting gap, recorded as such, nothing built.
