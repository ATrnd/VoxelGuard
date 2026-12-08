# F — known issues

Analyser F, read-only. Everything owed, deferred or recorded as a limitation,
rewritten as a plain known issue with three parts: **what it is**, **who it
affects**, **the planned fix** (or "recorded deliberately, not planned"). Every
row carries its source — `file:line`, a handoff section name, or a spec path.
Settings are named, never valued. Working material, not a deliverable.

`docs/handoff/obligations.md` is the authority for the by-hand list in §3.

## 0. Index

| group                                              | count                                   |
| -------------------------------------------------- | --------------------------------------- |
| 1. Real limitations a reviewer could hit           | 13                                      |
| 2. Not reachable by hand, held by tests            | 12 states                               |
| 3. By-hand checks owed at the video run            | **24**, in six groups                   |
| 4. Design gaps recorded deliberately               | 10                                      |
| 5. Gaps and contradictions flagged by batch 1      | 26 (A 7, B 6, C 6, D 7) + 5 unconfirmed |
| 6. Contradictions found by cross-reading, this run | 6                                       |

**Groups 2 and 3 overlap on purpose.** 14 of the 24 owed by-hand checks are
owed _because_ the state is unforcible, and are therefore also in §2;
`obligations.md:464-466`, `:488-501`, `:22-37` say so each time.

---

## 1. Real limitations a reviewer could hit

### 1.1 An order does not survive a page reload

| part        | detail                                                                                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What        | A player who reloads loses every order they have paid for. `obligations.md:655-658` — "not a thing the real page may do"                                                                       |
| Who         | **Player**, and **operator's wallet**: `delivery-panel`'s round paid **four times, 1.00 EUDemo where 0.25 would have done**, because applying a fix meant reloading (`obligations.md:663-666`) |
| Cost proven | Four transactions, 2026-12-07 07:53 / 08:05 / 09:22 / 09:27, `docs/handoff/concordium.md:154-165`. Three of the four "bought nothing a test could not have told us" (`concordium.md:175-179`)  |
| Fix         | **Planned, deferred until after the submission** (decided 2026-12-07, `next.md:151-155`). Precondition met by `unique-order-refs` — a reference is now stable and unique enough to persist     |
| Still open  | Where an order is kept, when it is read back, and what happens to one the ledger has since resolved differently (`obligations.md:674-676`)                                                     |

### 1.2 The shop behind the age lock is "Coming soon" — there is no shop

| part | detail                                                                                                                                                                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | The age-gated tile unlocks onto "coming soon". The market data report stays open to everyone, so a full round plays with **no age check at all** (`decisions.md:202-212`)                                                                                              |
| Who  | **Player** — the unlock buys a label, not a product                                                                                                                                                                                                                    |
| Fix  | **Recorded deliberately, not planned.** Chosen 2026-12-05 to keep the gate off the path every other proof runs on, and a paying round free of ~8.85 CCD (`decisions.md:206-209`). "A lock that implies a product behind it is a promise the game cannot keep" (`:211`) |

### 1.3 Testnet only — EUDemo is not real money

| part | detail                                                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | `KNOWN_NETWORKS = ['testnet']` (`server/src/config.ts:16`); any other value is a config refusal. All 15 settled payments are testnet EUDemo (`B-proof-on-chain.md:181`) |
| Who  | **Nobody yet** — it is the correct posture for a demo                                                                                                                   |
| Fix  | **Recorded deliberately, not planned.** No mainnet path is designed anywhere                                                                                            |

### 1.4 An unlock does not outlive the server, or 15 idle minutes

| part | detail                                                                                                                                                                                                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | What is kept after a pass is an in-memory `Map` of session → `{phase:'judged', outcome, expiresAt}` (`server/src/age-gate.ts:88-122`, `:164`, `:189`), swept on every read, **judged once**, gone on restart                                                                                                            |
| TTL  | `DEFAULT_AGE_SESSION_TTL_MS = 15 * 60 * 1000` (`server/src/config.ts:197`), and it expires 15 min after the check **began**, not after it passed (`obligations.md:799-801`)                                                                                                                                             |
| Who  | **Player** — a reviewer who leaves the tab and comes back is locked again; proven by hand (the card relocked after a reload, `status.md:113-116`)                                                                                                                                                                       |
| Fix  | **Recorded deliberately, not planned** — "An unlock does not outlive the server" is `age-gate`'s own requirement. A shop unlocked tomorrow needs a decision nobody has taken: what is persisted, under what identity, and what happens to a stored unlock whose credential was since revoked (`obligations.md:806-811`) |

### 1.5 The record grows without bound, and verifying re-reads all of it

| part | detail                                                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | One line per verification, payment and delivery, forever; the readout verifies the whole file on every read (`obligations.md:88-92`)                                                                                                                                |
| Who  | **Future developer** — "years from mattering for one local player"                                                                                                                                                                                                  |
| Fix  | **No plan, and the anchor narrowed the design space**: anything that shortens or rewrites the record makes every anchor over the removed part read `contradicted`, so a remedy must say what it does to the anchors as well as to the file (`obligations.md:93-96`) |

### 1.6 A delivery reference is guessable in principle

| part     | detail                                                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What     | The delivery reference **is** the order reference, so one value both names an order and unlocks its report from `/delivery/view` and `/delivery/download` (`obligations.md:689-692`)                                                                       |
| Strength | `ord-<UTC stamp>-<ten random base32>`; the stamp is neither secret nor random, so the strength is the **fifty bits** in ten characters, not the thirty characters' length (`obligations.md:697-701`, reasoning `decisions.md:109-135`)                     |
| Who      | **Nobody yet** (one local player); **operator** before the server faces anyone else                                                                                                                                                                        |
| Fix      | **Planned, unscheduled** — mint a reference when the report is kept and hold it beside the report, which also removes the need for the order to be the identity (`obligations.md:703-708`). Recorded as a _mitigation, not a fix_ (`decisions.md:130-135`) |

### 1.7 Anchors share a signing account with payments

| part | detail                                                                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What | `log-anchor` signs `register-data` with the **facilitator** account, which also settles payments, so two transactions could claim the same nonce (`obligations.md:710-713`, `concordium.md:64-69`)                                                                                                           |
| Now  | Handled by **one queue** over everything that account signs, held for build/sign/submit and released before any chain wait — correct, and a thing that has to keep being true: every future signer must find the queue (`obligations.md:714-717`)                                                            |
| Who  | **Future developer** (an invariant to remember) and **operator** (a payment could in principle lose a nonce race)                                                                                                                                                                                            |
| Fix  | **Planned, owed before production** — a dedicated anchor account behind an optional setting that falls back to the facilitator. It also gives the anchors an address whose every transaction is an anchor, which is the one thing that makes them findable without the back-chain (`obligations.md:721-727`) |

### 1.8 Chrome plus the Concordium Wallet for Web extension, and no legacy-backup account

| part | detail                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What | The V1 entrypoint is taken from the **extension's injected API** — no WalletConnect, no project id, no phone (`concordium.md:244-248`). Confirmed by hand in **Chrome** only (`concordium.md:294-298`) |
| Trap | **Accounts created from the legacy backup file cannot generate ZK proofs at all** (`concordium.md:278-279`); the identity needs a `dob` at least `AGE_MINIMUM_YEARS` ago (`D-setup.md:610-611`)        |
| Also | An unconnected origin is **indistinguishable from a dead wallet** from the page's side (`D-setup.md:612-613`); and the extension refuses a second prompt while one is open (`concordium.md:451-457`)   |
| Who  | **Player / reviewer** — a non-Chrome browser or a legacy-backup identity cannot reach the age proof at all                                                                                             |
| Fix  | **Recorded deliberately, not planned** for the browser requirement. **Planned, missing**: the root `README.md` names none of it (`D-setup.md:467-472`)                                                 |

### 1.9 `README.md` tells a reviewer placeholders are enough; the server refuses to start

| part | detail                                                                                                                                                                                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | `README.md:19` and `README.md:85` say "placeholders are enough". `.env.example:125,132` ship `replace-with-64-hex-characters`; both signing-key settings are required with no fallback and validated against `/^[0-9a-fA-F]{64}$/`, so `readSettings` returns `invalid` and the server names both settings and stops (`D-setup.md:441-463`) |
| Who  | **Reviewer** — "will stop a judge dead" (`D-setup.md:441`)                                                                                                                                                                                                                                                                                  |
| Fix  | Not written up as owed work anywhere in `handoff/`; **found by batch 1 and planned only as a doc correction**. `web/src/dev/README.md:155-156` is already correct and the root README contradicts it                                                                                                                                        |

### 1.10 There is no free read-back tool for a payment

| part | detail                                                                                                                                                                                                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | `preflight:anchor` resolves anchors; for a payment it answers "not a registration of data at all", which **sounds like a failure and is proof the chain has it** — that branch is reachable only after `Finalized` (`server/src/anchor-node.ts:109-129`, `obligations.md:415-424`) |
| Cost | The explorer's API gave nothing (ccdexplorer v1 `Not Found`, v2 `Unauthorized`), so asset/amount/parties came from a throwaway `getBlockItemStatus` script (`concordium.md:128-137`)                                                                                               |
| Who  | **Operator / reviewer** confirming a payment off chain                                                                                                                                                                                                                             |
| Fix  | **Planned, "small and obviously worth it before the video"** — teach the pre-flight to resolve a payment: asset, amount, sender, receiver, finalisation. It spends nothing (`obligations.md:426-430`)                                                                              |

### 1.11 A wrong `WEB_ORIGIN` looks like a failed report, not a misconfiguration

| part | detail                                                                                                                                                                                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | Reading the report is a cross-origin `GET` and the server grants CORS to **one exact string**, so `http://localhost:5173` and `http://127.0.0.1:5173` are not interchangeable — and the couldn't-load state is the honest reading of a mismatch (`obligations.md:503-508`) |
| Who  | **Reviewer / operator**                                                                                                                                                                                                                                                    |
| Fix  | **Recorded deliberately** as a thing to know before taking the delivery panel's owed checks; no code change planned                                                                                                                                                        |

### 1.12 `main.ts` is half wired — **STALE, and a contradiction**

| part  | detail                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What  | `obligations.md:58` still carries "**`main.ts` is half wired** — the dev direction only" as owed work                                                                                                                                                                                                                                                                                                                                      |
| Truth | The file **does not exist**. `root-and-favicon` deleted it: "`game.html`, `main.ts` and the placeholder it rendered are gone" (`status.md:55`), planned at `openspec/changes/archive/2026-12-07-root-and-favicon/design.md:55` and `tasks.md:73`, and `eslint.config.mjs` moved the `dev-entry` category from `main.ts` to `dev-page.ts` (`status.md:61`). A repo-wide `find -name 'main.*'` outside `node_modules`/`.git` returns nothing |
| Who   | **Future developer** reading `obligations.md` and looking for a file that is gone                                                                                                                                                                                                                                                                                                                                                          |
| Fix   | Delete the obligation. It is an obsolete entry, not a gap                                                                                                                                                                                                                                                                                                                                                                                  |

### 1.13 The dev server and the production preview cannot run at once

| part | detail                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | `vite preview` is pinned to 5173 with `strictPort` like the dev server, so the built pages share the one `WEB_ORIGIN` — "**and the two cannot run at once**" (`status.md:63-64`) |
| Also | There is **no root-level `preview` script**; it must be run through the workspace (`C-architecture.md:535-537`, `web/package.json:9`)                                            |
| Who  | **Reviewer / operator**                                                                                                                                                          |
| Fix  | **Recorded deliberately** — sharing the one origin is the point of the pinning                                                                                                   |

---

## 2. Not reachable by hand, held by tests

States a working testnet or a working machine will not produce on request. Each
row names the test that holds it and why it is unforcible.

### The five payment states (`obligations.md:438-466`)

| state                                  | test                                                                                                          | why unforcible                                                                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Payment **pending** + Check again      | `web/src/agent-card-round.test.ts:567-583` (`phase: 'payment-pending'`)                                       | Needs a payment that submits and does not confirm; **a testnet confirms or rejects** (`obligations.md:442-443`)                                                                                                                      |
| Payment **unsure** + no Retry          | `web/src/agent-card-round.test.ts:595-605` (`phase: 'payment-unsure'`)                                        | **`/pay` never answers `unknown`.** It arrives only from `/payment-status`, and only for an order whose record the server can no longer read — reaching it by hand means damaging the ledger deliberately (`obligations.md:444-448`) |
| Payment **failed** + Retry             | `web/src/agent-card-round.test.ts:614-632` (`phase: 'payment-failed'`)                                        | Needs the chain to reject a well-formed payment (`obligations.md:449-450`)                                                                                                                                                           |
| **Delivery failed** + Try again        | `web/src/agent-card-round.test.ts:545-554` (`phase: 'paid-delivery-failed'`)                                  | Needs the agent to refuse a report it has already been paid for (`obligations.md:451-452`)                                                                                                                                           |
| A **second paid round** in one session | `web/src/agent-card-round.test.ts` (two orders, two references); also `web/src/delivery-panel-finish.test.ts` | Not unforcible — cheap, and **skipped because the round was budgeted for one payment**. What a test cannot settle is whether the real server's ledger agrees (`obligations.md:453-459`)                                              |

Each row's own view model is pinned separately in `web/src/ui/agent-card-view.test.ts`
(`obligations.md:464-466`).

### The delivery panel's couldn't-load (`obligations.md:494-495`)

| item | detail                                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test | `web/src/ui/delivery-panel-view.test.ts:231`, `:247-255` (the state, its "payment is safe" line and its Try again label); `web/src/ui/delivery-panel.test.ts:507` drives the failing answer |
| Why  | Needs the **report view to fail while the payment succeeded**, which a working server will not do on request                                                                                |
| Note | A wrong `WEB_ORIGIN` _is_ a way to see it — see §1.11 — but then it is a configuration error wearing this state's clothes                                                                   |

### The age lock's five (`obligations.md:22-37`, `status.md:195-200`)

| state                                          | test                                                                                                                                              | why unforcible                                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No extension** (`wallet-absent`)             | `web/src/services/age-flow.test.ts:196`, `:433`; message + install link `web/src/ui/age-lock.test.ts:189`; `web/src/ui/age-lock-view.test.ts:294` | Needs the extension disabled or removed, **which also ends the session's connection**                                                                                                     |
| **Extension too old** (`wallet-too-old`)       | `web/src/services/age-flow.test.ts:203-205`                                                                                                       | Needs a build **without `requestVerifiablePresentationV1`**                                                                                                                               |
| **Another wallet window open** (`prompt-open`) | `web/src/services/age-flow.test.ts:231-232` (connect path), `:285-286` (proof path), `:435`; `web/src/ui/age-lock-view.test.ts:225`               | Needs a second prompt racing the first — "a timing exercise rather than a step". Real behaviour seen once: the extension threw `Another prompt is already open` (`concordium.md:451-457`) |
| **An outage** (`unavailable`)                  | `web/src/services/age-flow.test.ts:348`; `web/src/age-lock-round.test.ts:365`                                                                     | Needs the **server, the node or an anchor to fail mid-check**                                                                                                                             |
| **The keyboard pass**                          | `web/src/ui/service-window-age-lock.test.ts:218-297` (the ring: four cards, the area's controls straight after the shop card, backwards, Escape)  | Every step is held by test; **what no test gives is whether the ring is visible against the card**                                                                                        |

### The server's `failed` age verdict — not reachable by hand **at all**

| item                | detail                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test                | `server/src/age-judging.test.ts:149-190` ("what maps to failed, and only this"), `:217-290` ("what maps to unavailable, and never to failed"), `:355-369` (the five named rejection reasons)                                                                                                                                                                                       |
| Why                 | **The wallet pre-filters a request its holder cannot meet**, so no proof is ever produced to be refused. `AGE_MINIMUM_YEARS=120` made the extension show `120 years or older` in red, say the attributes do not meet the verifier's requirements, and offer **Reject only** — nothing submitted, `createChecked` never reached (`obligations.md:762-775`, `concordium.md:476-488`) |
| Scope               | "**Any age a holder cannot meet is an age the wallet can see they cannot meet**", so no setting and no second identity would have worked                                                                                                                                                                                                                                           |
| Still stood in      | `failed` for a proof that **verifies as well-formed and is wrong** — a proof answering a different request, a tampered one, or a revoked credential                                                                                                                                                                                                                                |
| Cheapest real route | Begin two checks and submit the first's proof against the second's session; the gate's context check should refuse it. **A round of its own, and it spends anchors** (`obligations.md:780-785`)                                                                                                                                                                                    |
| Read the gate as    | "**proven to let the right people in, and proven only against stand-ins to keep the wrong ones out**" (`obligations.md:787-791`)                                                                                                                                                                                                                                                   |

### A genuinely timed-out payment

| item          | detail                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What          | Has **never been resolved against the real chain**. "A testnet cannot be made to time out on request, so the timeout alone is still stood in; everything either side of it ran for real" (`obligations.md:756-760`) |
| Test          | `server/src/payment.test.ts:166`, `:492`, `:533` (a `pending-unknown` record resolved to rejected when the chain says so), `:631-635`, `:853`, `:896`; ledger side `server/src/ledger.test.ts:159`, `:185`, `:197`  |
| If it happens | The ledger holds it as `pending-unknown` and `/payment-status` finishes it (`openspec/changes/archive/2026-11-28-resolve-pending-payment`)                                                                          |

---

## 3. By-hand checks still owed at the video run

`obligations.md` is the authority. **24 checks in six groups.** Grouped by the
change that left them.

### 3a. The gate's silhouette and the grid — 3 (`obligations.md:313-330`)

1. **Front and side views** against `03-gate-front.png` and `03-gate-side.png`, including the taller antenna on the +x side and the machinery block at the back. Both are orbit views, so the new start pose does not affect them.
2. **The grid's rim from straight above at distance 400** — four broad lobes, no hard edge.
3. **A grid line pixel reading about `#296348`**, converted out of Display P3 first.

None depends on the start pose. All three are `game-grid`'s or the gate's own
silhouette; **nothing from `game-scene` is left** (`obligations.md:279-282`, `:328-330`).

Unsettled prose behind check 2: the brief says the wavy edge makes "about 10
bumps around the circle"; **the brief's own formula makes four**, stable from 360
to 7200 samples, and `02-grid-top-down.png` agrees with the formula. The prose is
a mis-description, but **nobody has looked at the rim in this build**
(`obligations.md:304-311`).

### 3b. The service window — 4 (`obligations.md:332-359`)

1. **Hover** — the available card's green edge and glow against `03b-tile-hover.png`, and a coming-soon card keeping its amber with no green glow (decision 8).
2. **Tab order** — cards → close → first card, the ring where `03b-tile-focus.png` shows it. The most worth seeing: **the close button sits earlier in the document than every card, so the browser's own order is wrong here and the trap overrides it.**
3. **The three ways of closing**, and that the camera does not move behind the dim — Esc, a full click outside, a press outside released inside leaving it open, and the ×.
4. **Narrow** — about 799 px wide and still 2 × 2 at 900 × 900 (`03b-window-narrow.png`), stacking below 760 px.

All four held by test (113 new tests cover the ring in both directions, every
close route, the press/release pair, the breakpoint). What no test gives is the
look of them.

### 3c. The payment — 5 (`obligations.md:438-466`)

The five states in §2 above. Also in §2 because each is unforcible; listed here
because `obligations.md` calls them owed at the video run.

### 3d. The delivery panel — 4 (`obligations.md:488-501`)

1. **A second paid round in the same session after Finish round** — held by test over the real runtime (two orders, two references); what a test cannot settle is whether the real ledger agrees.
2. **The couldn't-load state and its Try again** — see §2.
3. **The narrow layout under 900 px** — the panel stops being a fixed 440 px and keeps 16 px each side. Needs a deliberate resize.
4. **The Tab order** — the ring inside the panel with the × last, and focus returning to Open report on close. Held by test; what no test gives is whether the ring is visible against the panel.

Precondition: **`WEB_ORIGIN` must be the origin the browser actually uses** —
§1.11.

### 3e. The agent card — 3 (`obligations.md:510-531`)

1. **The card at the screen edge** — orbit until a robot leaves the view and compare the parked card against `07-card-edge.png`: 16 px inside the edge and **no tail**. The six placement cases are pinned by test, so what is missing is the look.
2. **The keyboard pass** — Tab through a passed card (× then Pay then Send away, each with a 2 px `#3ee07a` ring, a disabled Pay skipped), and Escape to hide.
3. **The fee balance before and after verifying.** Verification spends nothing by construction, and a route test runs it against anchor parts that throw if reached — but **nobody has watched the balance across a real check**. Free to take.

### 3f. The age lock — 5 (`obligations.md:22-37`)

No extension, an extension too old, another wallet window open, an outage, and
the keyboard pass. All five in §2 with their tests. The server's `failed`
outcome is owed **differently** — as a gap, not a check (`obligations.md:39-44`).

### The Display-P3 → sRGB conversion note (`obligations.md:288-292`)

**Learned the expensive way.** The display is Display P3, so a raw screenshot
sample of the pillar light reads **`#48de7e`** — that is the display profile, not
the render. Converted to sRGB it is **exactly `#3ee07a`**. **Any future pixel
reading has to be converted before it means anything, or the check cannot be
judged at all.** This bears directly on §3a check 3 (the `#296348` grid line).

---

## 4. Design gaps recorded deliberately

Each is a limitation the project chose and wrote down, not an oversight.

### 4.1 A stuck pending has no way to become failed

| part | detail                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | Since `agent-delivery` §1 every answer after the payment signature has been sent is `pending` rather than `refused` — which is what stops an order being paid for twice. The cost: a pending with **no transaction can never be resolved**, so the order is stuck for good; most visibly when a signature is declined and answered with a second `402`, which provably settles nothing (`obligations.md:59-64`) |
| Who  | **Player** (an order that can never finish) and **future developer**                                                                                                                                                                                                                                                                                                                                            |
| Fix  | Named but **not built**: **compute the transaction hash from the signed payload before sending it**, so there is always a hash to ask the chain about; once the payload's expiry has passed with no such transaction on chain, resolve it as `failed`. "Not built; recorded here deliberately" (`obligations.md:64-70`)                                                                                         |

### 4.2 An answer the server could not record leaves a gap nothing can see

| part | detail                                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What | Recording never blocks or fails the work — the right trade, and deliberate — but **the chain cannot show the hole**, because positions are assigned at append and stay contiguous. A verification that answered and was not written down leaves no trace at all. The failure is in the server's own output, and that is the only signal (`obligations.md:71-76`, reasoning `decisions.md:66-74`) |
| Who  | **Future developer / auditor**                                                                                                                                                                                                                                                                                                                                                                   |
| Fix  | **Recorded deliberately, not planned.** Closing it properly needs a position reserved _before_ the work rather than assigned after — "a different and more fragile design" (`obligations.md:76-79`)                                                                                                                                                                                              |

### 4.3 Resolving a pending payment is not recorded

| part | detail                                                                                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | `/payment-status` answers from the ledger without submitting anything and may be asked as often as somebody presses a control, so recording every ask would **assert work that did not happen**. The same reasoning keeps `POST /delivery` out of the record (`obligations.md:80-87`) |
| Who  | **Future developer** reading the trust log as a complete account                                                                                                                                                                                                                      |
| Fix  | **Planned, small, wants its own change**: telling a poll that merely _read_ the ledger from one that actually _settled_ a payment needs `PaymentService` to say which it did                                                                                                          |

### 4.4 The node-fails-mid-proof window

| part              | detail                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What              | Judging asks the node whether it is answering before the check and again after any rejection, so an unreachable node becomes `unavailable` rather than an accusation. The residual case: a node that answers before, fails inside `createChecked` in a way the library catches as a rejection, and answers again afterwards — **that reads as a bad proof, and a player who is old enough is told their proof did not hold** (`obligations.md:97-104`) |
| Who               | **Player**, in a narrow window                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Remedy that works | **A new attempt.** A session is judged once, so the player begins a fresh check with a fresh session and a fresh anchor. Cost: a retry and another request anchor's fee (~4.43 CCD)                                                                                                                                                                                                                                                                    |
| Fix               | **Deliberately not chased.** Closing it means either the library distinguishing its own network failures from proof failures, or reimplementing its checks. Found while building `age-proof-unlock` §4 (`obligations.md:108-113`)                                                                                                                                                                                                                      |

### 4.5 The age cutoff is computed in local time, inside the SDK

| part             | detail                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What             | `addMinimumAge` calls `getPastDate`, which reads `new Date()` and takes the **local** year, month and day. So the day a holder becomes old enough follows the server's timezone, and two servers either side of midnight UTC can disagree about somebody whose birthday is today (`obligations.md:115-120`)                                                                                                    |
| Who              | **Player**, one day of skew at one boundary                                                                                                                                                                                                                                                                                                                                                                    |
| Fix              | **Left alone deliberately**: the arithmetic is inside the library the **wallet also uses**, and replacing it would mean keeping two implementations of an age boundary in agreement forever. **What would change the calculation**: the server facing players in more than one timezone, at which point the cutoff wants to be computed once in UTC and passed as an explicit range (`obligations.md:120-126`) |
| Related, settled | The bound is **exclusive** — the extension displayed the range's late end as `Dec 05 2008` at minimum age 18 on 2026-12-04, so a holder born 2008-12-04 meets 18 and one born 2008-12-05 does not (`concordium.md:372-378`)                                                                                                                                                                                    |

### 4.6 The in-flight cap is not a rate limit

| part | detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | The server refuses to begin a check while a configured number of its own are unjudged, falling back to a finite **8** (`DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT`, `server/src/config.ts:187`; used at `server/src/age-gate.ts:161`) — so an absent setting never means no limit, and a stuck browser costs a few CCD rather than the fee balance. **A caller that judges each check before beginning the next still spends, one request anchor at a time, and nothing here stops it** (`obligations.md:128-135`) |
| Who  | **Operator's fee balance**, against a determined caller; **nobody yet** for one local player                                                                                                                                                                                                                                                                                                                                                                                                              |
| Also | Sessions expire after 15 minutes by default, which keeps the gate's map from growing and frees the cap after an abandoned check — **but that is hygiene, not a rate limit** (`obligations.md:135-138`)                                                                                                                                                                                                                                                                                                    |
| Fix  | **Recorded deliberately, not planned.** Bounding it properly needs a caller identity this server does not have and does not need for one local player                                                                                                                                                                                                                                                                                                                                                     |

### 4.7 The audit anchor has no back-link and cannot be discovered

| part              | detail                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What              | A passed check writes a `CCDVAA` carrying the audit record's hash, and **that transaction is named only in the server's own output**. The log entry holds the _request_ anchor and the record's hash; the shapes have no field for a second transaction, and the compile-time proofs that keep personal data out are the same ones that fix the field list (`obligations.md:141-149`) |
| Also              | **The audit anchor's transaction is now deliberately never sent to a browser** — decided 2026-12-07 with `age-lock`; the only transaction a browser ever gets is `AgeOutcome.anchorTransaction`, the **request** anchor, so the card links that and says "Age proven · request recorded on chain" (`obligations.md:46-56`, `status.md:160-163`)                                       |
| This happened     | 2026-12-04, exactly as written: §4.2's audit anchor went out correctly (`79843c2e…66db`, 14 s after the request anchor, hash equal to entry 19's record hash) and **the operator could not find it** — it took reading the facilitator's account history off the chain. "It cost a by-hand round its evidence" (`obligations.md:158-163`)                                             |
| Narrowed          | `age-anchor-visibility`, 2026-12-05: a labelled stderr line (`[voxel-guard/server] age audit anchor registered: …`), the server's own index `server/.age-anchors.jsonl`, and `preflight:anchor` resolving any transaction it is handed (`obligations.md:214-223`)                                                                                                                     |
| **Still missing** | **The back-link.** An index that is deleted cannot be rebuilt from the chain, and somebody outside this repo holding only an account address still cannot enumerate these anchors — **the installed SDK cannot list an account's transactions at all** (`obligations.md:165-174`, `next.md:224-228`)                                                                                  |
| Also not taken    | stdout for success, deliberately — splitting the sink widens `createAgeAnchoring`'s parts for no findability the label does not already give (`obligations.md:225-228`)                                                                                                                                                                                                               |
| Fix               | **Named, unchanged, not built**: a back-link in the anchor chaining each to the one before, as the record's anchors already do. The open question about optional public info in the anchor (`age-proof-unlock`'s `design.md`) is the other half                                                                                                                                       |

### 4.8 The game page's own flow is only proved by reading its source

| part               | detail                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What               | `web/src/game-page.ts` is the composition root; it builds a real renderer, so it **cannot be instantiated in a test**, and `game-page.source.test.ts` reads it as text (`obligations.md:554-556`)                                                                                                                                                                                                                                                     |
| Cost proven        | **Both** of `agent-card`'s by-hand bugs lived in exactly that gap — a missing `pickAgent` call, and a sent-away agent kept in the cast and rebuilt mid-exit. "Neither is a rule a source test would think to assert until after it has gone wrong" (`obligations.md:557-559`)                                                                                                                                                                         |
| Narrowed twice     | `agent-card-payment`: `web/src/agent-card-round.test.ts` drives the **real** runtime and the **real** card flow with only four ports stood in, and renders a real card under `happy-dom`; the payment-row decision moved out as a pure function (`web/src/ui/agent-card-payment.ts`). `delivery-panel`: the panel takes a snapshot and its ports, so its whole states table is probed without a browser (`obligations.md:561-570`, `next.md:381-385`) |
| **Still unproven** | The wiring itself — **the ports in the test are written by the test, so nothing proves the page passes the same ones** (`obligations.md:572-577`)                                                                                                                                                                                                                                                                                                     |
| Who                | **Future developer**, and **player** by way of the class of bug it lets through                                                                                                                                                                                                                                                                                                                                                                       |
| Fix                | **Planned, deferred after the submission for time, not dropped** — lift the page's port wiring into something a test can construct, leaving the page with `document.querySelector`, a renderer and a call. Moved from `next.md` §0b to §5 on 2026-12-07 (`obligations.md:579-584`, `next.md:355-379`)                                                                                                                                                 |

### 4.9 The EUDemo price lives in four places

| part          | detail                                                                                                                                                                                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What          | `agent/src/price.ts` (which states it), `server/src/price.ts`, the harness's `payAmountFor`, and `web/src/game/services.ts:47` (which shows it to the player). The browser can import none of the others, and `shared-types` ships no JavaScript, so it cannot hold the value (`obligations.md:636-640`) |
| Who           | **Future developer** — four copies to keep in step                                                                                                                                                                                                                                                       |
| One held      | `web/src/game/services.price.test.ts` reads `agent/src/price.ts` as **text** — reading is not importing, so the merchant stays a separate party — and fails if amount, asset or decimals differ (`obligations.md:642-648`, and the module's own note `web/src/game/services.ts:13-19`)                   |
| The other two | Safe only because **`/pay` refuses a mismatch loudly**                                                                                                                                                                                                                                                   |
| Fix           | The source test is "the cheap pattern for closing the rest"; the expensive one is moving the price into `shared-types` or behind a route. Not scheduled                                                                                                                                                  |

### 4.10 No shared colour variables exist

| part         | detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What         | Neither `agent-card.css` nor `service-window.css` declares a single `--vg-*` **colour**: the custom properties are lengths, durations and curves written from a DOM-free module, and **every colour is a literal**. So "no new colours" is implemented as a source test that pulls every literal out of a new stylesheet and fails on one the other two do not have — probed with a planted `#ff00ff` (`obligations.md:616-625`, `status.md:259-260`)                                              |
| Sharper edge | `age-lock` hit it on 2026-12-07: the comparison is **byte-exact on the normalised string**, so `rgba(62, 224, 122, 0.35)` and `rgb(62 224 122 / 0.35)` are different colours to the test though identical on screen — and the two existing sheets use different syntaxes. **Each literal has to be copied from the sheet it came from, not retyped.** The guard also read a doc comment naming both syntaxes and reported one as invented; it strips block comments now (`obligations.md:627-634`) |
| Who          | **Future developer** writing the next stylesheet                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Fix          | **A shared colour module is a decision nobody has made.** Not planned                                                                                                                                                                                                                                                                                                                                                                                                                              |

### 4.11 Also recorded deliberately — the record's own uncovered tail

| part | detail                                                                                                                                                                                                                                                                                    |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What | An anchor is evidence about the entries up to its position and **nothing after it**. Between an entry being written and the next anchor, that entry rests on the file alone. The standing counts those entries out loud (`obligations.md:742-747`)                                        |
| Also | **A reader outside this repo** has a transaction hash, readable bytes, a documented format and the back-link to walk — "enough to check by hand" — and **not a verifier they can run**, nor any way to find an anchor without being given one hash (`obligations.md:748-751`, `:828-833`) |
| Also | **A record with no anchor at all** is exactly where it was, kept as a passing test in `server/src/log-chain.test.ts` (`obligations.md:752-754`)                                                                                                                                           |
| Fix  | Anchoring on a timer or at shutdown would narrow the tail window — a deferred question in `log-anchor`'s `design.md`. The external verifier is still deferred                                                                                                                             |

### 4.12 Deferred questions with nothing built behind them

| question                                                                           | status                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whether a passed age check should gate a **real** shop                             | Reported, not built. "**Not built, and not guessed**: the page shows 'Coming soon' behind the lock, so there is nothing yet for the question to be wrong about" (`obligations.md:795-811`)                                                                      |
| Whether **rejections and refusals** are recorded, and in the same chain or another | Out of `hash-chain-log`'s brief; adding it would widen the chain's vocabulary before the anchor has pinned the first half down (`obligations.md:813-818`)                                                                                                       |
| What ties the **server's half** of the record to the **browser's**                 | Nothing yet says which pick preceded which verification, so the record is "a faithful account of the server's work and **not yet a narrative of a round**". `browser-reported-log` has to answer it (`obligations.md:819-824`, `next.md:247-258`)               |
| What a reader **outside this repo** needs to verify a chain                        | Made real by `log-anchor`, not answered (`obligations.md:828-833`)                                                                                                                                                                                              |
| `browser-reported-log` itself                                                      | **Unbuilt, lower priority** — "before the real game page only if time allows" (`next.md:247-249`)                                                                                                                                                               |
| **Open decisions**                                                                 | **None open.** `openspec/config.yaml:70-71` is authoritative; the last two closed 2026-12-06 with `agents` (`obligations.md:839-860`)                                                                                                                           |
| **Five UI specs exist; the rest do not**                                           | `docs/visual-spec/` covers 01, 02, 03, 03b, 05 (plus 07, 10, 11 built since). **Unbriefed and so unbuilt**: the roadmap bar, the order tracker, the guide hand, the walkthrough. "Never invent layout or visuals" (`obligations.md:876-882`, `next.md:319-322`) |

---

## 5. Gaps and contradictions flagged by batch 1

Carried here unchanged, with their sources. **The headline: the handoff files
under-count what is on chain, and `docs/handoff/concordium.md` is the file
needing correction** (`next.md:23-27`, `status.md:35-41`). Recorded rather than
corrected, because amending a record of by-hand evidence is its own change.

### 5a. From `A-concordium-features.md` §11 — code vs the handoff docs

| #   | issue                                                                                                                                                                                                                                  | source                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A1  | **`card_sha256` does not exist in this repo.** Token 1484's actual failing check is `hash_matches_on_chain: false`, issue on field `metadata_hash`. The substance holds; the field name is wrong                                       | `A-concordium-features.md:488-493`, `server/src/badge-check.network.test.ts:68-71` |
| A2  | **"Node reads pinned to blocks" is true of one client, not the project.** Only `agent/src/figures.ts` pins; `server/src/chain.ts:256,284` calls `getAccountInfo` with no block argument, as does `anchor-preflight.script.ts:393`      | `A:495-502`                                                                        |
| A3  | **Anchor cost figures are superseded in place** — the same file states ~5.8 CCD (trust log, 164–167-byte JSON) and ~4.43 (age, 61-byte CBOR). Both are correct for their own anchor kind; quoting either as "the" anchor cost is wrong | `A:504-508`                                                                        |
| A4  | **The `?dev-round` marker moved and the handoff index did not follow everywhere** — `web/src/dev/README.md:112-113` still describes the cast as the harness's, which is now also the game page's. Stale rather than wrong              | `A:510-515`                                                                        |
| A5  | **`VERIFICATION_WEB_UI` is a research source, not a dependency.** No workspace declares `@concordium/verification-web-ui@0.2.1`; whether it still resolves in `node_modules` is **unconfirmed**                                        | `A:517-521`                                                                        |
| A6  | **There is no free read-back tool for a payment** — see §1.10                                                                                                                                                                          | `A:523-529`                                                                        |
| A7  | **The audit anchor's transaction is still only in scrollback and a local index** — see §4.7                                                                                                                                            | `A:531-537`                                                                        |

### 5b. From `B-proof-on-chain.md`, "Contradictions and stale claims between sources"

| #   | issue                                                                                                                                                                                                                                                                                                                                                                                              | source      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| B1  | **The 2026-12-07 age-anchor count is wrong by two.** `concordium.md:213-215` says five (three `CCDVRA`, two `CCDVAA`); the server's indexes show a **third pass** that evening — request `5371eadc…7730`, audit `b7fb621c…41b3` at 19:32:22 UTC — so **four `CCDVRA` and three `CCDVAA`, seven anchors**. The section was written at 12:43 and the round ran at 19:32: staleness, not disagreement | `B:223-230` |
| B2  | **Four settled payments are in no document** — rows 8, 13, 14, 15 (`0494731b…`, `961d953d…`, `706bce32…`, `5be4259c…`) appear only in `server/.payments.jsonl`. `concordium.md:145-152` calls 2026-12-07 "four settled payments in one day"; the ledger has **seven** that day, and `concordium.md:161`'s "1.00 EUDemo" is short of the day's actual **1.75**                                      | `B:232-238` |
| B3  | **"Payments made for real" names two** (`concordium.md:95-97`); the ledger has **15**. A stale lead sentence rather than a false one                                                                                                                                                                                                                                                               | `B:240-243` |
| B4  | **Nine record anchors are undocumented.** `concordium.md:76-87` lists four and says "All on 2026-12-03"; `server/.anchors.jsonl` has **13**, nine from 12-06 and 12-07                                                                                                                                                                                                                             | `B:245-247` |
| B5  | **Two anchors the handoff calls shortened are not** — `105055b4…3b5` and `b1179716…678` are resolved in full in the server's index. No contradiction, but the shortened form should stop being quoted                                                                                                                                                                                              | `B:249-255` |
| B6  | **Nothing in the sources contradicts the chain on a hash** — every shortened form in `docs/` and `openspec/` matches its full counterpart, with two exceptions that have no full counterpart anywhere (`7a250b26…`, `28c393c1…7871`)                                                                                                                                                               | `B:257-261` |
| B7  | **Six hashes cannot be recovered from this repo** — five `CCDVRA` and one shortened. The SDK cannot list an account's past transactions and an audit anchor has no back-link, so they would have to come from an explorer                                                                                                                                                                          | `B:278-282` |

Also carried from B: **eight figures the handoff itself calls estimates rather
than measurements** (`B:208-219`) — the ~5.8 CCD per anchor (a balance delta over
four anchors _and one settlement_, then divided), the 2026-12-07 round's ~22 CCD
("the fee total was not measured"), the superseded ~5.8/~11.6, finalisation
"about 7 s" (one measurement used as the general figure), **why the 2026-12-04
20:06:00 `CCDVRA` was spent** ("the operator's best recollection, recorded as
such and not as a confirmed sequence"), the pre-§4.3 presentation size (a lower
bound from a 413, not a measurement), and the dates on all 13 record anchors
(derived from order references, day-level only — `server/.log.jsonl` carries no
timestamp).

### 5c. From `C-architecture.md`, "Gaps and things not confirmed"

| #   | issue                                                                                                                                                           | source                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| C1  | **`/age-check/status` does not exist**; the route is `/age-check/state`                                                                                         | `C:530-531`, `server/src/http.ts:183`          |
| C2  | **The facilitator reads request bodies with no byte cap**, unlike every route on 8787. Loopback-only and unauthenticated                                        | `C:532-534`, `server/src/facilitator.ts:73-85` |
| C3  | **No root-level `preview` script** — see §1.13                                                                                                                  | `C:535-537`                                    |
| C4  | **Vite's bind address is not pinned** in `web/vite.config.ts` — only the port. Loopback or all interfaces is Vite's default and **unconfirmed**                 | `C:538-540`                                    |
| C5  | The agent's `/health` and `/report` answer on **any** method; a non-GET would fall through as no-payment-required ⇒ 404 — **unconfirmed**, not read from a test | `C:541-544`                                    |
| C6  | **Nothing in that document was executed** — fee figures, finalisation times and the wallet's V1 entrypoint are quoted from `concordium.md`                      | `C:545-547`                                    |

### 5d. From `D-setup.md` — README accuracy and what a reviewer cannot be shown

| #   | issue                                                                                                                                                                                                     | source      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| D1  | **"Placeholders are enough" is wrong and will stop a judge dead** — see §1.9                                                                                                                              | `D:441-463` |
| D2  | **No prerequisite list beyond Node.** The root README names no Chrome, no wallet extension, no testnet identity, and not the legacy-backup trap — all of it is in the harness's README and a handoff file | `D:467-472` |
| D3  | **No mention of the age lock on the game page at all.** A judge reading only `README.md` would not know the age proof is reachable from `/`                                                               | `D:473-478` |
| D4  | **No funding figures and no faucet** in either README                                                                                                                                                     | `D:479-483` |
| D5  | **`README.md:168-176` ("Check") omits the per-workspace test commands** and the registry package; the `test:network` gates are documented only for `server`                                               | `D:484-489` |
| D6  | **`README.md:66-68` hard-codes a `/status` sample** — an example, not a claim, but a judge comparing output sees different numbers                                                                        | `D:493-495` |
| D7  | **`web/src/dev/README.md:368-412` budgets a by-hand anchor round at the old ~5.8 CCD** while lines 42-47 of the same file give the measured ~4.43 for age anchors                                         | `D:496-500` |
| D8  | **`README.md:46-49` omits that `AGENT_URL` is required by the server too**; a server missing it refuses to start                                                                                          | `D:501-504` |
| D9  | **The server's `failed` age outcome cannot be shown to a judge at all** — see §2                                                                                                                          | `D:421-429` |

**Five things batch 1 marked unconfirmed** (`D:618-633`): how to obtain testnet
CCD or EUDemo (**no faucet, dispenser or funding route is named anywhere in the
repo**); this machine's Chrome version and whether the extension is installed;
the exact count of live network checks per workspace (`status.md:340-345` says 11
read-only plus 2 spending; the files are 5 in `server/src` and 2 in `agent/src`);
whether a non-macOS host runs this unchanged (**it has only ever been run on this
machine**); and whether `AGENT_SUMMARY_TIMEOUT_MS` is read by the server as well
as the agent.

---

## 6. Contradictions found by cross-reading, this run

Six, each with both sources named. None is corrected here.

1. **`main.ts` is owed but does not exist.** `docs/handoff/obligations.md:58`
   lists "**`main.ts` is half wired** — the dev direction only" as owed work;
   `docs/handoff/status.md:55` says "`game.html`, `main.ts` and the placeholder
   it rendered are **gone**", and `status.md:61` says `eslint.config.mjs` moved
   the `dev-entry` category off it. A repo-wide `find -name 'main.*'` outside
   `node_modules`/`.git` returns nothing. **The obligation is stale; delete it.**

2. **"Nobody has seen the labelled audit-anchor line" is settled in three files
   and still live in two.** Settled: `obligations.md:230-238`,
   `concordium.md:202-207` ("`docs/handoff/obligations.md` carried [it] and it no
   longer does"), `status.md:118-122` — two real audit anchors seen on
   2026-12-07. Still asserted as owed: **`status.md:1041-1044`** ("Still owed:
   nobody has seen that labelled line beside a real audit anchor") and
   **`next.md:238-239`** ("Still owed: the labelled line has never been seen
   beside a real audit anchor"). Same file self-contradicts in `status.md`.

3. **The real presentation's size is both owed and measured.**
   `concordium.md:362-364` says "**The real figure is still owed**" and
   `concordium.md:425-428` says "**Not captured: the presentation's size** …
   Owed". `concordium.md:494-496` then measures it: "**A real proof is
   `Content-Length` 6,377 bytes**", so the 65,536 cap is ~10× and the old 4,096
   was short by ~56%. The earlier two paragraphs were not updated.

4. **A passing age check costs ~8.85 or ~8.87 CCD, depending on the paragraph.**
   `concordium.md:405` and `concordium.md:266` say **~8.85**;
   `concordium.md:543` says **~8.87**; `next.md:196-197` says ~8.85;
   `B-proof-on-chain.md:206` carries **~8.87**. Both are 2 × ~4.43 rounded
   differently (mean 4.431994, `concordium.md:538`). Harmless, but two figures
   are in circulation.

5. **"Every age anchor so far" lists six; the same file lists nine for the same
   day.** `concordium.md:412-423` is headed "**Every age anchor so far, oldest
   first**" with six rows totalling 26.581518 CCD;
   `concordium.md:521-538` lists **nine** `register-data` transactions on
   2026-12-04 totalling 39.887949 CCD, mean 4.431994. The six-row table is a
   subset written before §4.3's three anchors, but its heading claims
   completeness.

6. **The owed by-hand count is fourteen in one file and twenty-four in the
   authority.** `next.md:292-303` says "**fourteen** are banked for the video
   run" and lists the gate's two views, the grid's rim, the grid pixel reading,
   the service window's four, the card's three, and the delivery panel's four.
   `obligations.md` additionally carries **the payment's five** (`:438-466`) and
   **`age-lock`'s five** (`:22-37`) as owed at the video run — **24 in total**.
   `next.md` §4 is scoped to the game page's briefs, so this is an undercount by
   scope rather than a factual disagreement, but a reader taking `next.md`'s
   number into the video run would plan ten checks short. `CLAUDE.md`-adjacent
   note: `obligations.md` is the authority and says so.

**Not a contradiction, worth stating:** `obligations.md:21` says the 2026-12-07
age round's three **request** anchors were not recorded and its ~22 CCD is an
estimate; `B-proof-on-chain.md:223-230` shows the day actually had four `CCDVRA`
and three `CCDVAA`. The estimate is therefore low as well as unmeasured — B1
above is the correction.
