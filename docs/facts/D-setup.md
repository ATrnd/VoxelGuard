# D — setup: everything a judge needs to run this

Read-only survey, 2026-12-07. Every row carries its source. **No secret value
appears here**; settings are named only. Accounts, token ids and transaction
hashes are public.

---

## 1. Prerequisites

| what     | required                                                                         | this machine                  | source                                           |
| -------- | -------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------ |
| OS       | any that runs Node 26 + Chrome; nothing in the repo is macOS-specific            | macOS 13.7.8 (22H730), darwin | `sw_vers`; no platform guard found in the repo   |
| Node     | **26.13.1**, enforced `>=26.13.1 <27.0.0`                                        | **v20.19.4 on PATH — wrong**  | `.nvmrc`; `package.json:12-14`; `node --version` |
| npm      | the one bundled with that Node                                                   | 10.8.2 (comes with Node 20)   | `npm --version`                                  |
| Browser  | Chrome — the Concordium Wallet for Web extension is a Chrome extension           | not recorded                  | `docs/handoff/concordium.md:294-298`             |
| Wallet   | **Concordium Wallet for Web** extension, switched to testnet in Network Settings | not recorded                  | `docs/handoff/concordium.md:238-247`             |
| Identity | a **testnet identity** in that wallet                                            | not recorded                  | `web/src/dev/README.md:51-54`                    |

**Node, concretely.** `nvm use` in the repo root picks up `.nvmrc`. The shell
this survey ran in had v20.19.4, which `package.json`'s `engines` range
rejects — so a judge who skips `nvm use` is on the wrong Node. The pre-commit
hook loads nvm and switches itself (`.husky/pre-commit:1-22`), so commits are
safe even from a wrong shell; **nothing protects `npm run dev:*` the same way.**

**Wallet caveats, both load-bearing:**

- **A legacy-backup account cannot generate ZK proofs at all.** Accounts created
  from the legacy backup file are unusable for the age check —
  `docs/handoff/concordium.md:277-279`.
- **The site must be connected to the wallet before anything is asked of it.**
  An installed, able wallet answers nothing from an unconnected origin, and from
  the page's side that is indistinguishable from silence
  (`docs/handoff/concordium.md:316-333`). The browser now connects first, so
  this costs nothing — but it is the first thing to check if the wallet seems
  dead.
- **The extension will not open a second prompt** while one is open, including
  one left showing a previous success (`web/src/dev/README.md:96-99`).

**Testnet identity, concretely.** On testnet the identity provider is a **mock**
and the attributes are **self-entered** — a form to fill in, not a document to
produce (`web/src/dev/README.md:51-54`). **`dob` is mandatory on every
Individual ID**, ISO8601 `YYYYMMDD`, so a test identity carries one
(`docs/handoff/concordium.md:276-279`). Testnet has four identity providers,
indices `0`–`3`, DIDs `did:ccd:testnet:idp:0`…`:3`
(`docs/handoff/concordium.md:281-283`; `.env.example:77`). The date of birth
must be at least `AGE_MINIMUM_YEARS` ago; the bound is **exclusive** — at
minimum age 18 checked on 2026-12-04 the wallet showed the range ending
`Dec 05 2008` (`docs/handoff/concordium.md:372-378`).

---

## 2. Testnet accounts and funding

Two accounts, and they hold **different** assets. Public addresses, from
`docs/handoff/concordium.md:45-54`:

| role            | address                                                                                                                          | holds                                                                   | setting names                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| **player**      | `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`                                                                             | **EUDemo** — pays for the report                                        | `CCD_PLAYER_ACCOUNT`, `CCD_PLAYER_SIGNING_KEY`           |
| **facilitator** | `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`                                                                             | **CCD** — chain fees and anchors; **no EUDemo** and no allow-list entry | `CCD_FACILITATOR_ACCOUNT`, `CCD_FACILITATOR_SIGNING_KEY` |
| merchant agent  | token id **1309**, registry address `JyP9USAPxy4jtXQMrtKT9`, payment wallet `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` | receives EUDemo; **holds no key**                                       | `AGENT_TOKEN_ID` only                                    |

The agent's payment wallet is **asked of the registry** by token id, never
configured (`.env.example:166-168`; `agent/README.md:20-22`). The player pays
**no** chain fee: the facilitator sponsors it, read back off the chain —
sponsor cost `8337649`, sender cost `0` (`docs/handoff/concordium.md:121-126`).

### Costs, measured

| what                                  | cost                                                  | source                                                                                         |
| ------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| one paid round (the report)           | **0.25 EUDemo** = `250000` atomic units at 6 decimals | `docs/handoff/concordium.md:26-29`; `agent/src/price.ts:36`                                    |
| one trust-log anchor                  | **~5.8 CCD**                                          | `docs/handoff/concordium.md:72-74` — measured over four anchors and one settlement, 2026-12-03 |
| one age **request** anchor (`CCDVRA`) | **~4.43 CCD** (mean 4.431994 over nine)               | `docs/handoff/concordium.md:521-545`                                                           |
| one age **audit** anchor (`CCDVAA`)   | **~4.43 CCD**                                         | same table                                                                                     |
| one **passing** age check             | **~8.85 CCD** (request + audit)                       | `docs/handoff/concordium.md:405-410`; `web/src/dev/README.md:42`                               |
| one **refused** age check             | **~4.43 CCD** (request anchor only; no audit follows) | `docs/handoff/concordium.md:538-541`                                                           |

Why the trust-log anchor costs more than an age anchor: a register-data fee
follows its payload, and the record's anchor is 164–167 bytes of JSON against
an age anchor's 61 bytes of CBOR (`docs/handoff/concordium.md:406-410`).

### Suggested starting balance

- **Facilitator: 100 CCD.** Reasoning: a demo run is roughly one trust-log
  anchor pressed by hand (~5.8), one written automatically after the paid order
  (~5.8), and two or three age checks at ~8.85 each — about 40 CCD with a
  wide margin. The real round that produced these figures burned **39.887949
  CCD over nine anchors in one session** (`docs/handoff/concordium.md:538`), so
  100 CCD is roughly two and a half such sessions. **Every retry is a new check
  and a new fee** (`web/src/dev/README.md:46-47`), and a wallet that refuses
  still costs its request anchor.
- **Player: 5 EUDemo.** Reasoning: 0.25 per paid round, and **an order does not
  survive a page reload** — the delivery-panel round paid four times in one day
  for one feature because resuming after a fix meant reloading
  (`docs/handoff/concordium.md:145-179`). 20 rounds of headroom.
- The pre-flight's own floor is **1 CCD** on the fee account
  (`server/src/anchor-preflight.script.ts:83`), which is a "you are about to
  fail" line, not a working balance.

### Faucet

**Unconfirmed.** No file in the repo names a faucet, a dispenser or any way to
obtain testnet CCD or EUDemo — grepped across `README.md`, `CLAUDE.md`, `docs/`
and `openspec/` (excluding archives) for `faucet`, `testnet funds`, `get CCD`:
zero hits. EUDemo is a PLT with an **allow-list** (implied by
`.env.example:127-128`, which notes the facilitator "needs no EUDemo allow-list
entry"), so obtaining it is probably not self-service. **A judge is expected to
be handed the two funded accounts and their keys, not to fund their own.**

---

## 3. Every setting in `.env.example`

**27 settings.** `.env` is loaded by Node itself via `--env-file`; there is no
`dotenv` and nothing in the code reads the file
(`.env.example:8`; `server/package.json:8`, `agent/package.json:8`).

**Exactly two are secrets** — `CCD_PLAYER_SIGNING_KEY` and
`CCD_FACILITATOR_SIGNING_KEY` — plus **`ANTHROPIC_API_KEY`**, a third-party
credential. Everything else is public configuration: addresses, URLs, ports,
token ids, caps and timeouts. `.env.example` is **tracked**, so it holds
placeholders only (`.env.example:3-4`).

Required/default confirmed from `server/src/config.ts:365-534` and
`agent/src/config.ts:245-320`, not from the comments alone.

| name                                 | purpose                                               | req?                 | default                                             | needed by                                 | secret?    |
| ------------------------------------ | ----------------------------------------------------- | -------------------- | --------------------------------------------------- | ----------------------------------------- | ---------- |
| `PORT`                               | port the game server listens on (always `127.0.0.1`)  | optional             | `8787`                                              | server                                    | public     |
| `CCD_NETWORK`                        | which network; only `testnet` is recognised           | **required**         | —                                                   | server + agent                            | public     |
| `CCD_NODE_ADDRESS`                   | Concordium node host, no scheme, no path              | **required**         | —                                                   | server + agent                            | public     |
| `CCD_NODE_PORT`                      | that node's port                                      | **required**         | — (no default, despite reading like one)            | server + agent                            | public     |
| `CCD_NODE_TIMEOUT_MS`                | wait for the node                                     | optional             | `5000`                                              | server + agent                            | public     |
| `WEB_ORIGIN`                         | the **one** browser origin allowed to call the server | **required**         | —                                                   | CORS — all browser calls                  | public     |
| `CCD_REGISTRY_URL`                   | agent-registry MCP endpoint; https only               | optional             | `https://agent-registry-mcp.concordium.com/mcp`     | verification, agent's own wallet          | public     |
| `CCD_REGISTRY_TIMEOUT_MS`            | wait for the registry                                 | optional             | `15000`                                             | verification                              | public     |
| `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS` | wait for a trust-log anchor to finalise               | optional             | `60000`                                             | trust anchors                             | public     |
| `AGE_MINIMUM_YEARS`                  | the age a player must prove, 1–120                    | **required**         | — deliberately none                                 | age check                                 | public     |
| `AGE_IDENTITY_PROVIDERS`             | permitted IdP on-chain indices, comma-separated       | **required**         | — deliberately none; never empty                    | age check                                 | public     |
| `AGE_ANCHOR_TIMEOUT_MS`              | wait for an age **request** anchor to finalise        | optional             | `30000`                                             | age check                                 | public     |
| `AGE_MAX_CHECKS_IN_FLIGHT`           | cap on unjudged age checks — spend guard              | optional             | `8`                                                 | age check                                 | public     |
| `AGE_SESSION_TTL_MS`                 | how long an age session lives                         | optional             | `900000` (15 min)                                   | age check                                 | public     |
| `CCD_PLAYER_ACCOUNT`                 | the account EUDemo is paid from, 50 base58            | **required**         | —                                                   | payment                                   | public     |
| `CCD_PLAYER_SIGNING_KEY`             | its signing key, 64 hex                               | **required**         | —                                                   | payment                                   | **SECRET** |
| `CCD_FACILITATOR_ACCOUNT`            | the fee-paying account, 50 base58                     | **required**         | —                                                   | payment fee, every anchor                 | public     |
| `CCD_FACILITATOR_SIGNING_KEY`        | its signing key, 64 hex                               | **required**         | —                                                   | payment fee, every anchor                 | **SECRET** |
| `CCD_FACILITATOR_PORT`               | port the facilitator listens on (`127.0.0.1`)         | optional             | `8789`                                              | x402; must match `AGENT_FACILITATOR_URL`  | public     |
| `CCD_PAYMENT_CAP_ATOMIC`             | most one payment may move, atomic EUDemo              | **required**         | —                                                   | payment backstop                          | public     |
| `AGENT_PORT`                         | port the merchant agent listens on (`127.0.0.1`)      | optional             | `8788`                                              | agent                                     | public     |
| `AGENT_TOKEN_ID`                     | the agent's own CIS-8004 token id                     | **required**         | —                                                   | agent identity, its payee lookup          | public     |
| `AGENT_URL`                          | where the agent is reachable, loopback http           | **required**         | — required by **both** server and agent             | server buying; agent's x402 resource name | public     |
| `AGENT_FACILITATOR_URL`              | where the facilitator is, loopback http               | **required** (agent) | —                                                   | agent's x402 handshake                    | public     |
| `AGENT_SUMMARY_TIMEOUT_MS`           | how long the AI summary may take                      | optional             | `10000`                                             | AI summary                                | public     |
| `ANTHROPIC_API_KEY`                  | the optional AI summary (Claude Haiku 5.5)            | **optional**         | empty = absent = no summary, which is not a failure | AI summary only                           | **SECRET** |
| `VITE_SERVER_URL`                    | where the **browser** finds the server                | optional             | `http://127.0.0.1:8787`                             | every browser→server call                 | public     |

**Three traps in this table.**

1. **`CCD_NODE_PORT` has no default** (`server/src/config.ts:382-385`) even
   though it sits in the same block as the optional timeout.
2. **The two signing keys are required to _start the server at all_,** and they
   are validated as `/^[0-9a-fA-F]{64}$/` (`server/src/config.ts:312-314`). The
   placeholder `replace-with-64-hex-characters` **fails** that test — see §7.
3. **`ANTHROPIC_API_KEY` is left empty on purpose**, unlike the two keys: a
   placeholder there would be read as a real key and the agent would make a
   doomed API call per report (`.env.example:220-225`).

A refusal **names the settings it rejected and never their values**, and
collects every problem rather than returning at the first
(`.env.example:6-7`; `server/src/config.ts:362-366`).

---

## 4. npm scripts

Confirmed from the six `package.json` files.

### Install

```sh
nvm use && npm install          # root; npm workspaces
```

Workspaces: `packages/*`, `web`, `server`, `agent` (`package.json:6-11`).
`.npmrc` sets `save-exact=true`.

### Check

```sh
npm run check
```

= `typecheck` → `lint` → `format:check` → `test`, in that order
(`package.json:26`). Each is itself a fan-out:

| root script    | what it runs                                                               |
| -------------- | -------------------------------------------------------------------------- |
| `typecheck`    | `tsc --noEmit` in every workspace that has it (all five)                   |
| `lint`         | `eslint .` from the root — this is where the layer boundaries are enforced |
| `format:check` | `prettier --check .`                                                       |
| `format`       | `prettier --write .`                                                       |
| `test`         | `npm run test --workspaces --if-present`                                   |
| `build`        | `npm run build --workspaces --if-present`                                  |

**The same command runs on every commit** via `.husky/pre-commit`, which loads
nvm and switches to `.nvmrc` itself.

### Tests per workspace

```sh
npm run test --workspace @voxel-guard/web      # vitest run --dir src  (1953)
npm run test --workspace @voxel-guard/server   # vitest run --dir src  (939)
npm run test --workspace @voxel-guard/agent    # vitest run --dir src  (276)
npm run test --workspace @voxel-guard/concordium-registry   # (20)
```

**3188 total** (`docs/handoff/status.md:340-345`). `packages/shared-types` has
only `typecheck` — it ships no JavaScript.

### Live / network checks — by hand, excluded from `npm run check`

```sh
npm run test:network --workspace @voxel-guard/server
npm run test:network --workspace @voxel-guard/agent
```

Separate vitest configs (`vitest.network.config.mjs` in each). **11 read-only
live checks**, plus **2 that spend real EUDemo** (`docs/handoff/status.md:340-345`).
Deliberately out of `npm run check` and the pre-commit hook so a commit never
needs the internet (`README.md:149-153`).

| gate                          | unlocks                                                                                                                               | source                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `VG_ALLOW_LIVE_PAYMENT=yes`   | `server/src/payment.network.test.ts` (a **real EUDemo payment**) and `server/src/anchor.network.test.ts` (a **real anchor**, CCD fee) | `payment.network.test.ts:41`; `anchor.network.test.ts:41` |
| `VG_ALLOW_LIVE_PAYMENT=yes`   | the whole of `agent/src/live-report.network.test.ts` — **spends nothing**; its paid order is already final on chain                   | `live-report.network.test.ts:52`; `agent/README.md:79-83` |
| `+ VG_ALLOW_LIVE_SUMMARY=yes` | the one case in that file that calls the **Anthropic API**                                                                            | `live-report.network.test.ts:55`                          |

Without the gate those cases **skip**, and each file asserts the gate's own
state so a mis-set variable fails loudly rather than silently paying.

```sh
VG_ALLOW_LIVE_PAYMENT=yes npm run test:network --workspace @voxel-guard/server
VG_ALLOW_LIVE_PAYMENT=yes VG_ALLOW_LIVE_SUMMARY=yes \
  npm run test:network --workspace @voxel-guard/agent
```

### Dev, one per process

```sh
npm run dev:web      # vite                                       → 127.0.0.1:5173
npm run dev:server   # tsx watch --env-file=../.env src/index.ts   → 127.0.0.1:8787 (+ facilitator 8789)
npm run dev:agent    # tsx watch --env-file=../.env src/index.ts   → 127.0.0.1:8788
```

`package.json:17-19`; `server/package.json:8`; `agent/package.json:8`;
`web/package.json:7`.

### Build, preview, start

```sh
npm run build                            # all workspaces
npm run preview -w web                   # vite preview, pinned 5173 strictPort
npm start --workspace @voxel-guard/server # node --env-file=../.env dist/index.js
npm start --workspace @voxel-guard/agent  # node --env-file=../.env dist/index.js
```

`server`/`agent` builds are `rm -rf dist && tsc -p tsconfig.build.json`, which
keeps every `src/*.script.ts` out of `dist` (`web/src/dev/README.md:325-329`).

### Pre-flight and the two terminal tools

```sh
npm run preflight:anchor --workspace @voxel-guard/server
npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>
npm run tamper:log       --workspace @voxel-guard/server -- --at 1
npm run favicon -w web
```

- **`preflight:anchor`** — **reads only, submits nothing, costs nothing.**
  Prints the record's state and head, the index's state, the exact bytes the
  next anchor would register, the **fee account's CCD**, the **paying account's
  EUDemo**, and the anchor standing. It prints **no setting's value** — no
  account, no node address, no key (`web/src/dev/README.md:331-339`). Handed a
  transaction, it resolves that one anchor (`docs/handoff/concordium.md:218-221`).
  **Run this before spending anything.**
- **`tamper:log`** — rewrites the trust record the way somebody covering their
  tracks would, to demonstrate what a hash chain cannot catch. Backs up first
  and refuses to run if the backup exists (`web/src/dev/README.md:341-353`).
- **`npm run favicon -w web`** — regenerates `web/public/favicon.svg` from the
  gate's own box list; a test holds the committed file byte-identical
  (`docs/handoff/status.md:49-56`).

Neither script ships: `server/src/scripts.test.ts` holds that true.

---

## 5. Start order

**Three processes, any order.** Confirmed in four places:

- `.env.example:191-194` — "It does NOT have to be running first… the agent
  starts anyway, keeps trying, and reports itself not ready on /health until it
  connects."
- `agent/src/ready.ts:45` — the exact reason string:
  `'the agent cannot reach the facilitator — check that the server is running'`
- `README.md:32-44`, `agent/README.md:48-52`, `docs/handoff/concordium.md:40-41`

```sh
npm run dev:server   # terminal 1 — 127.0.0.1:8787, and the facilitator on 8789
npm run dev:agent    # terminal 2 — 127.0.0.1:8788
npm run dev:web      # terminal 3 — 127.0.0.1:5173
```

**Why order is tolerant and not merely unordered.** The merchant cannot exist
until a facilitator answers — building it asks one what it supports, because an
x402 resource server asks a facilitator what it supports before it will serve
anything. So the agent is built to retry rather than to require
(`agent/README.md:48-52`). `GET /health` is how you tell:

```sh
curl http://127.0.0.1:8788/health
# {"ready":true}
# {"ready":false,"reason":"the agent cannot reach the facilitator — check that the server is running"}
```

The **recommended** order is still server first, because it removes the one
not-ready window a judge would otherwise have to wait out.

### Three things that will waste a judge's time

1. **`WEB_ORIGIN` must be the exact origin the browser shows.**
   `http://localhost:5173` and `http://127.0.0.1:5173` are **different
   origins** and are not interchangeable: the server accepts browser requests
   from `WEB_ORIGIN` and no other (`README.md:78`;
   `server/src/config.ts:394-398`, validated by `isOrigin`). `.env.example:26`
   ships `http://localhost:5173`, so **open `http://localhost:5173/`**, not the
   loopback IP. Getting this wrong makes verification fail **with CORS as the
   real cause and a port number as the only clue** (`.env.example:233-237`).
   `WEB_ORIGIN` and `VITE_SERVER_URL` are two halves of one agreement — change
   one and you must change the other.

2. **The dev server and `vite preview` both pin 5173 with `strictPort`, so they
   cannot run at once.** `web/vite.config.ts` sets `port: 5173, strictPort:
true` under **both** `server` and `preview`, the latter overriding Vite's own
   default of 4173 — a second origin the server would refuse. A clash therefore
   **fails loudly at startup** rather than drifting to another port. Stop
   `npm run dev:web` before `npm run preview -w web`.

3. **Two URLs, and only one is the game.**

   | URL                                        | what opens                                                          |
   | ------------------------------------------ | ------------------------------------------------------------------- |
   | `http://localhost:5173/`                   | **the game page** — gate, service window, robots, cards, panels     |
   | `http://localhost:5173/dev.html?dev-round` | the developer harness, on its own plain page                        |
   | `http://localhost:5173/dev.html`           | **blank, by design** — `web/dev.html` is an empty document          |
   | `http://localhost:5173/?dev-round`         | the game page; the marker **does nothing** — nothing there reads it |

   Source: `docs/handoff/status.md:27-45`; `web/vite.config.ts` input map
   (`index.html` + `dev.html` only); `web/dev.html`; `web/index.html`.
   **Judges should be pointed at `/`.** The harness is explicitly not the game
   and has no stylesheet (`web/src/dev/README.md:414-421`).

---

## 6. Capability matrix

Rows are cumulative. "server starts" is the gate almost everything sits behind.

| what is set up                                                                                                        | page + scene + gate | service window | cast arrives | verification                                                  | payment                                                           | delivery                                  | AI summary                           | age unlock                               | anchors |
| --------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------- | ------------ | ------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------- | ------------------------------------ | ---------------------------------------- | ------- |
| **nothing** — `npm run dev:web` only, no `.env`                                                                       | **yes**             | **yes**        | **yes**      | no — `check-unavailable`, an outage and never a verdict       | no                                                                | no                                        | no                                   | no                                       | no      |
| **`.env` copied unedited** (placeholders)                                                                             | yes                 | yes            | yes          | **no — the server refuses to start** (see §7)                 | no                                                                | no                                        | no                                   | no                                       | no      |
| **registry only** — every setting present, the two signing keys any **format-valid** 64-hex string, accounts unfunded | yes                 | yes            | yes          | **yes** — asks the live registry over MCP, **spends nothing** | no                                                                | no                                        | no                                   | no                                       | no      |
| **+ node reads** (`CCD_NODE_*` reaching a live node)                                                                  | yes                 | yes            | yes          | yes                                                           | no                                                                | no                                        | no                                   | no                                       | no      |
| **+ player's real key, player funded with EUDemo**                                                                    | yes                 | yes            | yes          | yes                                                           | **only if the facilitator is also funded** — the fee is sponsored | —                                         | —                                    | no                                       | no      |
| **+ facilitator's real key, funded with CCD**                                                                         | yes                 | yes            | yes          | yes                                                           | **yes** — 0.25 EUDemo per round                                   | **yes** — report bought, read, downloaded | no (plain report, which is complete) | **begins** a check, but needs the wallet | **yes** |
| **+ `ANTHROPIC_API_KEY`**                                                                                             | yes                 | yes            | yes          | yes                                                           | yes                                                               | yes                                       | **yes** — "In short (AI-written)"    | —                                        | yes     |
| **+ wallet extension & testnet identity**                                                                             | yes                 | yes            | yes          | yes                                                           | yes                                                               | yes                                       | yes                                  | **yes** — UNLOCKED · 18+ VERIFIED        | yes     |

### Reading the matrix

- **The page, the scene, the gate, the service window and the three robots need
  no server at all.** They are `web` only; the whole round's visuals are
  reachable with nothing configured. Verification is the first thing that
  crosses the wire.
- **Verification needs no payment key _in substance_, but the server will not
  start without one _in form_.** Verification reads the registry over MCP and
  submits no transaction — `agent-card` "spent nothing" because "the server's
  only chain writer is `/anchor`" (`docs/handoff/status.md:423-425`); the
  obligation to read the fee balance before and after a check is still open
  (`docs/handoff/obligations.md:525-529`). But all five paying settings are
  **required at startup** with no defaults
  (`server/src/config.ts:459-490`): "a server that cannot pay says so at startup
  rather than when somebody presses Pay" (`.env.example:110-111`). So the
  practical row is **format-valid placeholders that are never used** — 64 hex
  characters in both key settings and the two real public addresses.
- **An outage is never a verdict.** With the server down, verification reads
  `check-unavailable` and the agent is not branded
  (`web/src/dev/README.md:123-126`).
- **Payment needs the agent process.** It is the party that sells; the server
  buys from it (`README.md:32-37`). Without `dev:agent`, Pay has nothing to buy
  from.
- **Payment needs CCD as well as EUDemo**, because the fee is sponsored by the
  facilitator and the player's own cost is `0`
  (`docs/handoff/concordium.md:121-126`).
- **Delivery spends nothing of its own.** The report is bought when the order is
  paid; delivery only decides who hands it over (`README.md:105-109`).
- **No Anthropic key is not a failure.** The summary is the one part of a report
  allowed to be missing, and a report without one is complete
  (`.env.example:211-214`). A timeout, an error or a declined request all behave
  the same way.
- **The age unlock needs both halves**: CCD on the facilitator (a request anchor
  is written **before** the wallet is asked) **and** a wallet with a testnet
  identity. Only the server's pass unlocks — an unlock is earned, never claimed
  (`docs/handoff/status.md:159-161`).
- **Anchors only ever come off the facilitator's CCD**, never EUDemo, because a
  register-data fee is paid in CCD (`docs/handoff/concordium.md:56-60`).

### One thing a judge cannot be shown

**The server's `failed` age outcome is not reachable by hand at all.** Raising
`AGE_MINIMUM_YEARS` to 120 makes the **wallet** refuse first — red text, Reject
only, no presentation produced — so `createChecked` is never reached. Any age a
holder cannot meet is an age the wallet can see they cannot meet. The gate is
proven to let the right people in and proven only against stand-ins to keep the
wrong ones out (`docs/handoff/status.md:174-178`;
`docs/handoff/concordium.md:472-489`).

---

## 7. README accuracy

Read `README.md` (198 lines) and `web/src/dev/README.md` (426 lines) in full.
The URLs are **current** — `README.md:91-93` already says `/` is the game page
and the harness is at `/dev.html?dev-round`, and `web/src/dev/README.md:11-24`
agrees. The stale-URL risk `docs/handoff/status.md:27-45` created was closed.
What is left:

### Wrong — will stop a judge dead

**`README.md:19` and `README.md:85`: "placeholders are enough".**

```
README.md:19   cp .env.example .env   # placeholders are enough for testnet
README.md:85   cp .env.example .env     # placeholders are enough to verify; paying needs real keys
```

They are **not** enough. `.env.example:125` and `:132` ship
`replace-with-64-hex-characters` for `CCD_PLAYER_SIGNING_KEY` and
`CCD_FACILITATOR_SIGNING_KEY`. Both are **required with no fallback**
(`server/src/config.ts:467-484`) and validated against
`/^[0-9a-fA-F]{64}$/` (`server/src/config.ts:312-314`). The placeholder is 29
characters and not hex, so it fails — and `readSettings` returns `invalid`, so
**the server refuses to start and names both settings.** A judge following
`README.md:84-89` literally gets a config refusal, not a verifiable round.
`web/src/dev/README.md:155-156` is correct on the same point and the root README
contradicts it.

The honest instruction is: copy the file, then replace **both** signing-key
settings with 64 hex characters — the real keys to pay, or any syntactically
valid 64-hex string to verify without paying.

### Missing — a judge needs these and neither README says them

1. **No prerequisite list beyond Node.** `README.md:5-12` names Node 26.13.1
   and `nvm use`. Nothing in the root README mentions **Chrome**, the
   **Concordium Wallet for Web extension**, a **testnet identity**, or the
   **legacy-backup accounts cannot generate ZK proofs** trap. All of it is in
   `web/src/dev/README.md:51-56` and `docs/handoff/concordium.md:238-279` — i.e.
   in the harness's README and a handoff file, not in the front door.
2. **No mention of the age lock on the game page at all.** `README.md:80-116`
   covers verification, payment and delivery from the browser; the 18+ lock on
   the Age-restricted shop card — shipped in `age-lock`, 2026-12-07
   (`docs/handoff/status.md:70-92`) — appears nowhere in the root README. A
   judge reading only `README.md` would not know the age proof is reachable
   from `/`.
3. **No funding figures and no faucet.** Neither README states what an anchor or
   an age check costs, or how to obtain testnet CCD/EUDemo.
   `web/src/dev/README.md:42-47` gives the age-check costs; `README.md` gives
   none, and says only that paying "spends real testnet EUDemo"
   (`README.md:100-102`).
4. **`README.md:168-176` ("Check") does not mention the per-workspace test
   commands** or the registry package, so a judge wanting one suite's result has
   to guess. The `test:network` gates are documented well
   (`README.md:147-166`) but **only for `server`** — the agent's
   `test:network` and `VG_ALLOW_LIVE_SUMMARY` are named only in
   `agent/README.md:79-83`.

### Stale — harmless but misleading

5. **`README.md:66-68` hard-codes a `/status` sample**
   (`"nodeVersion":"10.0.11","blockHeight":"51289680"`). It is an example, not a
   claim, but a judge comparing output will see different numbers.
6. **`web/src/dev/README.md:368-412` budgets a by-hand anchor round at "four
   anchors and one round" at the old ~5.8 CCD figure** without restating the
   cost, while lines 42-47 of the same file correctly give the **measured**
   ~4.43 for age anchors. The two kinds of anchor cost differently and the file
   does not say so in one place.
7. **`README.md:46-49` lists what the agent needs** and is accurate, but omits
   that **`AGENT_URL` is required by the server too** — `.env.example:179-181`
   and `server/src/config.ts:498-503` both have it, and a server missing it
   refuses to start.

---

## 8. Presence checks for a setup helper

**By setting name only. A check prints the name and a verdict, never a value**
(`CLAUDE.md`: never print, log or commit secrets; a config refusal names
settings, never values).

### Step 0 — the judge pastes their own keys

**The helper never generates, invents or asks for a key in a tracked file.**
It:

1. copies `.env.example` to `.env` if `.env` is absent, and **confirms `.env` is
   git-ignored** before writing anything;
2. prints the list of settings the judge must fill in themselves —
   `CCD_PLAYER_SIGNING_KEY`, `CCD_FACILITATOR_SIGNING_KEY`, and optionally
   `ANTHROPIC_API_KEY`;
3. **stops and waits.** The judge opens `.env` in their own editor and pastes.
   The helper does not offer to paste for them, does not read the values back,
   and does not echo them.

### Environment

- [ ] `node --version` matches `.nvmrc` exactly, and satisfies
      `package.json`'s `engines` range.
- [ ] `node_modules` exists at the root (did `npm install` run).
- [ ] port **5173** is free; **8787**, **8788** and **8789** are free (or held
      by our own processes).

### Presence and shape — never values

- [ ] `.env` exists and is matched by `.gitignore`.
- [ ] every one of the **27** names in `.env.example` is accounted for: present,
      or knowingly absent-and-optional.
- [ ] `CCD_NETWORK` is present and reads `testnet`.
- [ ] `CCD_NODE_ADDRESS` is present, non-empty, and contains no `://` and no
      `/`.
- [ ] `CCD_NODE_PORT` is present and parses as a port 1–65535 — **required, no
      default.**
- [ ] `PORT`, `CCD_FACILITATOR_PORT`, `AGENT_PORT` each parse as a port if
      present.
- [ ] `WEB_ORIGIN` is present and parses as a bare origin with **no trailing
      slash** and **no path**.
- [ ] `VITE_SERVER_URL`'s host and port match `PORT` (or its default 8787).
- [ ] `CCD_REGISTRY_URL`, if present, parses as **https** — plain http is
      refused.
- [ ] `AGE_MINIMUM_YEARS` is present and is a whole number 1–120.
- [ ] `AGE_IDENTITY_PROVIDERS` is present and **non-empty**, and is whole
      numbers separated by commas.
- [ ] every `*_TIMEOUT_MS` / `*_TTL_MS` / `AGE_MAX_CHECKS_IN_FLIGHT` present
      parses as a whole number inside the range `server/src/config.ts` names.
- [ ] `CCD_PLAYER_ACCOUNT` and `CCD_FACILITATOR_ACCOUNT` are present and
      **50 base58 characters**. Report only "right shape" / "wrong shape".
- [ ] `CCD_PLAYER_SIGNING_KEY` is **present and non-empty**, and its **length
      and character class** match 64 hex. **Report the verdict, never the
      value, never a prefix, never a length in digits that could narrow it.**
- [ ] `CCD_FACILITATOR_SIGNING_KEY` — the same.
- [ ] **neither signing-key setting still reads the tracked placeholder.** This
      is the check that catches `README.md:19`.
- [ ] `CCD_PAYMENT_CAP_ATOMIC` is present and is a whole number above zero.
- [ ] `AGENT_TOKEN_ID` is present and is a whole number.
- [ ] `AGENT_URL` is present and is a loopback `http` URL with **no path and no
      trailing slash**, and its port matches `AGENT_PORT` (or 8788).
- [ ] `AGENT_FACILITATOR_URL` is present, is a loopback `http` URL, and its
      **port matches `CCD_FACILITATOR_PORT`** (or 8789). A mismatch here is the
      one cross-setting error the server cannot catch.
- [ ] `ANTHROPIC_API_KEY` is **either absent/empty (expected: no AI summary) or
      non-empty**. Never report its shape — an empty value is the documented
      normal.
- [ ] **no setting still holds a value that also appears in `.env.example`** for
      anything that must be real. Compare by name, report by name.

### Reachability — costs nothing

- [ ] the **node** is reachable: `GET /status` on the running server reports
      `chain.reachable: true` with a block height (`README.md:65-72`).
- [ ] the **registry** is reachable: the server's `test:network` live checks run
      the read-only badge check, or run one verification from the harness. Both
      read only. See section 4, "Live / network checks".
- [ ] the **server** answers `GET /health` → `{"up":true,"network":"testnet"}`.
- [ ] the **agent** answers `GET /health` → `{"ready":true}`. If
      `{"ready":false}`, print the `reason` — it is written for a human.
- [ ] the **web** origin actually served matches `WEB_ORIGIN` character for
      character, including `localhost` vs `127.0.0.1`.

### Balances — public, and cheap to read

- [ ] run `npm run preflight:anchor --workspace @voxel-guard/server`. It reads
      only, submits nothing, costs nothing, and prints no setting's value.
- [ ] the **fee-paying account's CCD is above** the pre-flight's own floor of
      **1 CCD** (`server/src/anchor-preflight.script.ts:83`) — and, for a demo
      with an age check in it, above about **20 CCD**, since one passing check
      is ~8.85 and a refusal still costs ~4.43.
- [ ] the **paying account's EUDemo is above 0.25**, and above about **1.00** if
      more than one round may be played (an order does not survive a reload).
- [ ] if either balance reads zero against a reachable node, say **which account
      by role** — fee-paying or paying — and name the setting that holds it.
      Never print the address with a balance in a way that implies a key.

### Browser-side, which no script can check

- [ ] Chrome has the **Concordium Wallet for Web** extension installed and its
      Network Settings are on **testnet**.
- [ ] the wallet holds a **testnet identity** with a `dob` at least
      `AGE_MINIMUM_YEARS` ago, created **not** from a legacy backup file.
- [ ] `http://localhost:5173` has been **connected** to the wallet at least
      once. Unconnected is indistinguishable from dead from the page's side.
- [ ] no Concordium Wallet prompt window is already open.

---

## Marked unconfirmed

- **How to obtain testnet CCD or EUDemo.** No faucet, dispenser or funding route
  is named anywhere in the repo. §2.
- **This machine's Chrome version and whether the wallet extension is
  installed.** Not inspected — the task forbids starting processes, and neither
  is recorded in the repo.
- **The exact count of live network checks per workspace.**
  `docs/handoff/status.md:340-345` states 11 read-only plus 2 spending across
  the repo; the files are 5 in `server/src` and 2 in `agent/src`, and the
  per-case split was not run.
- **Whether a non-macOS host runs this unchanged.** Nothing platform-specific
  was found, but it has only ever been run on this machine.
- **Whether `AGENT_SUMMARY_TIMEOUT_MS` is read by the server as well as the
  agent.** Found only in `agent/src/config.ts:308`; not surveyed exhaustively.
