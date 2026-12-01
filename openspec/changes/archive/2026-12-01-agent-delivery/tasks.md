# Tasks

**Status: 31/31 — complete, 2026-12-01.**
Seven tasks more than the approved twenty, each named where it sits: 1.5/1.6
fix the first risk in `design.md` rather than carrying it forward, 5.0 is work
§5 could not start without, §7 is a mislabelled figure the by-hand round found,
and 8.2 is a test the by-hand section's own check found failing. Section 2 is
types only and 2.1 says what it could not yet prove. Section 3 reversed the
delivery reference from the transaction to the order (3.5), and 5.0 kept the
handles out of the game's events. Tests: server 356 → 467, browser 356 → 399,
agent 270 → 276.

**The by-hand round ran on 2026-12-01 and both owed items are closed** — see
6.3 for the order, transaction and block, and 6.4 for the failing direction
probed against the running server with a positive control beside it.

Each section ends with `npm run check`, a commit and a push, and then waits for
the go-ahead before the next one. Section 6 is the by-hand browser round and
spends real EUDemo; it stops twice.

## 1. The server keeps the report it paid for

- [x] 1.1 Widen the buy seam so a successful purchase carries the agent's
      answer as well as its transaction — verify a paid purchase still reports
      the same payment outcome it does today, and that a refusal is unchanged.
      **Done:** `PaymentParts.buy` gains `report: unknown` on `submitted`, and
      `paying.ts` hands `bought.body` on instead of dropping it
- [x] 1.2 Read the agent's answer into a report value, refusing an unusable one
      as a value — verify each failing direction separately: not an object, no
      readable form, no keepable form, a different order than was asked for,
      and that nothing is raised as an error. **Done:** `server/src/report.ts`.
      Writing the probe found a real gap — an array is `typeof 'object'` and
      was reported as merely missing a readable form, so arrays are now
      rejected as "not an answer"
- [x] 1.3 A report store beside the server, keyed by order, absolute and
      derived from the module's own location like the ledger is — verify a
      report written and read back is identical byte for byte, that a second
      process reads the same one, and that an order nothing was written for
      reads as absent rather than as an outage. **Done:**
      `server/src/report-store.ts`, mirroring the agent's. The restart is stood
      in by a second store over the same directory. `.reports/` already matched
      at any depth in `.gitignore`, so only its comment needed widening
- [x] 1.4 Keep the report during a purchase, after settlement and before the
      browser is answered — verify the payment outcome is unchanged when the
      store cannot be written, and that the loss is distinguishable later from
      "nothing was ever bought". **Done:** step 7 of `payment.ts`'s `pay`,
      asserted by the journal's ordering. `createKeepReport` also catches a
      store that throws outright: it runs after the money moved, so an escaping
      exception would turn a successful payment into a `500`
- [x] 1.5 Make the signature leaving the line between refused and pending:
      before anything is signed stays refused, and every answer after the
      signature has been sent becomes pending, carrying the transaction read
      out of the settlement header when the merchant reported one. Server side
      only — the agent is not touched. **Done:** the second `fetcher` call in
      `payer.ts` is the line. The transaction is read off non-200 answers too,
      which works because `agent/src/merchant.ts:194` attaches the settlement
      headers to its own refusal — so a settled-then-declined purchase is
      resolvable rather than a dead end
- [x] 1.6 Prove it in the failing direction, each case separately: settled then
      declined, no answer at all after signing, a 200 reporting no transaction,
      and a second `402`. Verify each is pending and not refused, that the
      recovered transaction is carried through, that the ledger row blocks
      another attempt where a refusal would have allowed one, and that the four
      before-signing refusals are unchanged. **Done:**
      `server/src/after-signing.test.ts` (15) plus the ledger half in
      `payment.test.ts`. **The bug was worse than the plan said:** `refused` is
      not in `ledger.ts`'s `BLOCKING`, and `payment.test.ts` already asserted
      "is allowed again after a refused record" — so an agent that settled and
      then declined was not merely mis-recorded, the next attempt would have
      paid a second time. Pinned by "stops the order being paid for a second
      time", which counts calls at the seam that signs

## 2. Delivery's answer, shared

- [x] 2.1 Give a delivery's answer a `shared-types` entry — the request
      carrying only the order, and the answer carrying either the reference and
      the two handles or a reason — and have both the game's result and the
      server's answer held to it, so a drift on either side fails the build.
      Verify by changing one side in a scratch commit and seeing `typecheck`
      fail, then reverting. Closes the third item under "Owed work" in
      `docs/handoff/obligations.md`.

      **Done:** `packages/shared-types/src/delivery.ts` —
      `DeliveryRequest { order }`, `DeliveryAnswer` of `delivered` or `failed`,
      and `ServedDelivery { deliveryRef, viewPath, downloadPath }`.

      **Changed from the plan, deliberately: the wire names paths, not
      handles.** The design already decided the server answers relative and the
      caller resolves — so the wire shape and the game's `Delivery` are
      genuinely different types, not a copy, and naming the fields `viewPath`
      and `downloadPath` puts that in the vocabulary instead of a comment. The
      game keeps its own `Delivery` with resolved handles, which also keeps the
      game core unable to tell where a delivery came from. This mirrors how
      `PaymentOutcome` and the game's `PaymentResult` are already two types with
      a mapping in `services` rather than one shared shape.

      **The planned verification could not be run, and was replaced.** Breaking
      one side to watch `typecheck` fail needs two sides, and neither consumer
      exists yet: the server's answer is built in 3.2 and the browser reads one
      in 4.1. **So the compiler-level agreement is not yet proven — it binds in
      §3 and §4, and the probe belongs there.** What was probed instead, both
      in the failing direction and both passing:

      - `ui` importing the new type is refused by lint — "There is no policy
        allowing dependencies from elements of type `ui` to elements of type
        `shared-types`". The vocabulary is reachable only from where it should
        be, including for a type added after that rule was written.
      - A function added to `delivery.ts` cannot be imported at all —
        `ERR_PACKAGE_PATH_NOT_EXPORTED`, because `exports` names only `types`.
        "Prevented rather than asked for", proven rather than asserted.

      Both probes were run after a commit and reverted with the tree clean.

## 3. The server answers a delivery

- [x] 3.1 A route answering an order's delivery, carrying only the order —
      verify each rejection separately: no order, an order that is not text, an
      outcome or a reference or a report or an account alongside it, a body
      larger than one order reference, and the wrong method. **Done:**
      `POST /delivery`, `readDeliveryRequest` mirroring
      `readPaymentStatusRequest`. A rejection carries an `error` and no
      `outcome`, asserted, so nothing can mistake it for a delivery that failed
- [x] 3.2 Answer the delivery for a held report, or a failure with a reason —
      verify delivered, nothing held for that order, the store unreadable, and
      that "could not look" is distinguishable from "nothing was bought".
      **Done:** `server/src/delivery.ts`. Three failures are kept apart, not
      two: a third, "that reference could not name a report", separates the
      caller's mistake from the server's state
- [x] 3.3 Verify answering a delivery buys nothing: the agent is not reached,
      no ledger row is written, and asking twice answers the same delivery.
      **Done by construction and asserted:** the service takes the store as its
      only argument, so there is no agent, payer, ledger or chain it could
      reach — the test pins the arity as well as counting the store's looks
- [x] 3.4 Serve the readable form by the delivery's reference, and the keepable
      form as a file to save named after its order — verify the content types,
      the disposition header, and that a reference nothing is held for serves
      nothing and names nothing else the server holds. **Done:**
      `GET /delivery/view` as `text/markdown`, `GET /delivery/download` as
      `application/json` with `content-disposition`. The filename is built only
      after the reference has been found, so it can only contain a reference
      the store was willing to hold — which is what keeps a quote or a line
      break out of a header, probed with `a"b` and `a\r\nb`
- [x] 3.5 Extend the method and CORS tables to the two new reads — verify the
      preflight from the one allowed origin, that neither read is forced to be
      a POST, and that the handles the answer carries name no host, port or
      scheme. **Done:** `/delivery` joins `POST_ONLY_PATHS`; the two reads were
      already covered by the existing `GET, POST, OPTIONS` preflight, which is
      now asserted for all three paths rather than assumed, including that no
      other origin is permitted

      **Reversed from the plan: the delivery's reference is the order, not the
      transaction.** Building the two reads showed what the transaction cost —
      the reads are addressed by the reference, so a reference that is not the
      order means storing the transaction and then scanning `.reports/` to map
      it back, a directory scan on the path that serves paid goods to recover
      something the server already knew. The order is one report's identity
      already, the file is found directly, and §1 needed no reopening. Reasoned
      out in full in `design.md`. **What it gives up:** the reference becomes
      guessable, which is harmless on a loopback, one-origin, one-player server
      and must change if it ever serves more than one person — recorded in the
      design rather than left to be discovered

## 4. The real delivery port in the browser

- [x] 4.1 A delivery port that asks the server, mirroring the payment port —
      verify delivered, failed, a rejected request, an unparseable answer, a
      timeout, and that an expected failure is a value rather than a throw.
      **Done:** `web/src/services/delivery.ts`, 20 tests
- [x] 4.2 Resolve the handles against the server address the port already has —
      verify the resolved handles are absolute and that the game core is handed
      them without interpreting them. **Done:** `asDeliveryResult` through
      `new URL`, so a `serverUrl` with or without a trailing slash resolves the
      same way — asserted, along with the query surviving
- [x] 4.3 A real-delivery switch in the session that turns the real payment on
      with it, and goes off when the real payment does — verify the coupling in
      both directions, and that with neither switch on a round still plays
      against the stand-in with no server running. **Done:** `realDelivery` on
      the cast, refused by `createRoundSession` without real payment. The
      coupling is three deep rather than two: real delivery implies real
      payment, which already implied real verification

## 5. The dev page views and downloads

- [x] 5.0 **Not in the plan, and §5 could not start without it.** The page had
      no way to get the handles: the game core's `delivery-received` event
      carries only `deliveryRef`, so `services/round-runtime.ts` was dropping
      `viewHandle` and `downloadHandle` the moment the port answered. Widening
      the event would write `http://127.0.0.1:8787/...` into the hash-chained
      log once per delivery, so the handles became **runtime state** instead —
      `RoundRuntime.deliveries()`, alongside the findings and the unresolved
      payments, which exist for exactly this shape of thing. Kept only when the
      rules accepted the arrival, and never cleared. Reasoned in `design.md`;
      needed a `round-runtime` spec delta this change did not plan for
- [x] 5.1 A view and a download control on an order the runtime reports as
      delivered — verify neither is offered for an order that is unpaid, paid
      and awaiting delivery, or failed. **Done**, and both stay offered after
      the order is collected, which is also asserted
- [x] 5.2 Show the readable form as the text it is, unrendered — verify it
      reaches the page through the runtime alone, and that what is shown is
      exactly what was served. **Done:** fetched at the handle the runtime
      gave, shown byte for byte in a `pre`. The page never builds the handle
      and does not know the server's address — asserted by checking what was
      fetched is the stand-in's own `view-order-1`. Unreadable and unreachable
      both say so rather than showing nothing
- [x] 5.3 Make the download the browser's own anchor at the handle — verify the
      anchor carries the resolved handle, and that the page does not assemble a
      copy of the bytes it already has. **Done:** an `<a href>`, and the test
      asserts `fetch` was never called. The `download` attribute is set and
      expected to be inert, since the handle is cross-origin from the page —
      the server's `content-disposition` is what makes a browser save
- [x] 5.4 A delivery that failed says why on the page and can still be tried
      again — verify the reason is shown and the retry control is still offered.
      **Done**

## 6. The live check, and the round by hand

- [x] 6.0 **STOP HERE AND WAIT FOR AN OK.** Section 6 spends real EUDemo.
      Confirm the three processes, the funded player account and agent 1309 are
      all as `docs/handoff/concordium.md` records them before anything is paid.
      **Done 2026-12-01:** server listening on 8787 (testnet), agent on 8788
      selling as agent 1309 and answering `{"ready":true}` — which also proves
      it resolved its own wallet from the registry — web already running on
      5173, chain reachable at node 10.0.11, VG Player holding 99.500000
      EUDemo. No key or setting value was read, printed or logged.

      **Found before anything was paid: the first press would be refused.**
      The ledger already held `order-1` as `settled` from an earlier live
      payment, and the harness names its first order `order-1` every session.
      Refused costs nothing, and the reference is minted fresh per press
      (`services/round-runtime.ts:389`), so the second press paid as `order-2`.
      The ledger was deliberately **not** edited. Now owed work — see
      `docs/handoff/obligations.md`
- [x] 6.1 A live check that the agent sells at the URL the server builds —
      ask its `/report` for an order over a real socket and verify the `402`
      names the agent's own wallet from the registry and its own price, and
      that the path and the order parameter are the ones the server sends.
      Spends nothing. Verify it is excluded from `npm run check` by the
      `*.network.test.ts` pattern and gated like the others.

      **Done:** `server/src/agent-sells.network.test.ts`, 8 cases, all passing
      against the running agent. It asserts the four things the two processes
      must agree on and which are duplicated literals rather than shared code:
      the path (`402` not `404` proves it), the order parameter (the demand is
      identical with and without one, because the order is what is bought, not
      what it costs), the payee (looked up from the registry here and by the
      agent there — neither reads the other's answer), and the price, asset,
      network and scheme. It also checks the fee payer is *this* server's
      facilitator, compared as a boolean so a mismatch never prints an account.

      **Gated like the other non-spending server checks** — network config
      only, since it cannot spend: every request is a bare `GET`, no payer
      client is built, and the last case re-asks and asserts the agent is
      still demanding payment, which is the observable form of "nothing was
      bought". The exclusion is asserted against `vitest.config.mjs` rather
      than assumed.

      Two findings while writing it, both from measuring rather than assuming:
      the terms carry `amount` and `asset` flat rather than under a `price`,
      and the network is the CAIP-2 id `ccd:4221332d…`, not `concordium:testnet`
      — so both are compared against the library's own constant
- [x] 6.2 **The by-hand browser round, which spends real EUDemo. STOP HERE AND
      TELL THE USER before running it.** Three processes up, dev page open with
      the real delivery on, then: request, choose the service, pick the legit
      agent, verify, pay 0.25 EUDemo for real, watch the order reach delivered,
      view the report, download the keepable form, and open the saved file.
      Verify the figures and the transaction in the report match the chain.
      **Done by hand 2026-12-01.** One paid attempt of the two allowed. View
      showed the markdown with "Your purchase" first and the AI summary after
      it; download saved the keepable form; collect worked
- [x] 6.3 Record the round in this task: the order reference, the transaction,
      the block the figures were read at, and the saved file's name. This is
      the evidence the two owed items are closed.

      | | |
      | --- | --- |
      | order | `order-2` |
      | transaction | `b6c67b6dc12e3443245411f9e6b70db49d4ce108f3a69d29e6a6ca7fb07ec8ea` |
      | finalized in block | `483932db089271502adcc8fc8ad5783335cb11f8fcaf13a80fff17c2a28e2ae0` |
      | paid to | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` (agent 1309's wallet) |
      | saved file | `voxel-guard-report-order-2.json` |

      **This closes both items owed to `agent-delivery`.** A payment was made
      _through_ the agent over a real socket — the thing no test could do,
      because the x402 client scheme needs a node to read the payer's nonce
      before it can sign — and the order parameter the server sends was
      exercised for real rather than only in `server/src/paying.test.ts`.

      **It also found a real bug**, which is what a by-hand step is for:
      "Finalization rounds completed" read 52,070 here against 3,577,021 in the
      29 Nov sample, and a completed-rounds counter cannot go down. See §8
- [x] 6.4 Probe the round in the failing direction by hand: ask for a delivery
      on an order nothing bought, and verify the page says so and offers a
      retry rather than showing an empty report.

      **Done 2026-12-01, against the running server.** Asked for the delivery
      of `ord_never_bought`:

      | asked | answered |
      | --- | --- |
      | `POST /delivery` | `200` `{"outcome":"failed","reason":"nothing was bought for that order"}` |
      | `GET /delivery/view` | `404` `{"error":"nothing was bought for that order"}` |
      | `GET /delivery/download` | `404` `{"error":"nothing was bought for that order"}` |

      A failure **as a value**, not an error — which is what lets the page say
      why and still offer retry. Nothing was spent and nothing was touched:
      the ledger stayed at 9 lines and the store at 1 report across all three
      requests.

      **With a positive control**, so the `404` is not merely "delivery is
      broken": the same three asked for `order-2`, the order the round really
      bought, answered `delivered` with both paths, the readable form beginning
      `# Market data report`, and
      `content-disposition: attachment; filename="voxel-guard-report-order-2.json"`.
      The ledger was still 9 lines afterwards, so answering a delivery really
      does buy nothing

## 7. The finalization figure, found by the by-hand round

- [x] 7.1 Establish which field `finalizationCount` reads and whether the label
      matches it. **It does not.** The field is `finalizationCount` from the
      SDK's `getConsensusStatus()`, documented only as "Number of
      finalizations" and sitting beside `blocksReceivedCount` and
      `blocksVerifiedCount`, which are node-session counters by nature — a node
      that joined yesterday cannot have *received* every historical block.
      Measured against the live node rather than assumed: `finalizationCount`
      52,379, `blocksReceivedCount` 52,450, finalized height 51,548,018. A
      chain-lifetime figure would be the order of the height; 0.1% of it is a
      node that has been up for about fifty thousand blocks
- [x] 7.2 Fix the label, not the field — the number is honest and the words
      were not. `Finalization rounds completed` becomes
      `Finalizations seen by this node`, in the report and in what is sent to
      be summarised, so a summary cannot be invited to read it as a total
      either. Nothing else in the report changed, and the data form keeps the
      field under its unchanged name
- [x] 7.3 Tests, in the failing direction: the label attributes the count to
      the node; the line never says "completed", "total", "rounds" or "the
      chain's life"; a smaller count than a previous report is presented
      without contradiction; and the keepable form still carries the field
      unchanged. Five in `report.test.ts`, two in `summary.test.ts`

## 8. Closing up

- [x] 8.1 Update `docs/handoff/status.md`, `obligations.md` and `next.md`:
      strike the two items owed to `agent-delivery` and the shared delivery
      type, and add the one carried forward — a report for a payment that
      resolved out of pending — plus the stuck-order trade-off from 1.5.
      Update `web/src/dev/README.md` for the new switch and controls, and the
      server README for the report store and `server/.reports/` in
      `.gitignore`. **Done:** the "Owed to `agent-delivery`" section is gone,
      both items closed by 6.3's evidence. The server has no README of its own,
      so the report store went into the root one beside the ledger.
      `.gitignore` already matched `.reports/` at any depth, so only its
      comment needed widening (§1)
- [x] 8.2 **Found by this section's own check, and fixed:**
      `server/src/entry.test.ts` failed with
      `EADDRINUSE 127.0.0.1:8789` whenever a dev server was already running,
      because its good-configuration case starts a real server and a real
      server binds a facilitator on the fixed default facilitator port. Both
      ports are now picked by the operating system rather than named, the way
      `payer.test.ts` already does it. This is almost certainly a second cause
      behind the intermittent failures looked at earlier — that investigation
      found and fixed a five-second default timeout on the two refusal cases,
      which was also real, but it was looking at a different test in the same
      file. Verified by running the file with the dev server still holding 8789
- [x] 8.3 `npm run check`, commit, push, then archive the change and promote
      its specs. 6.1 and 6.4 were built and run on 2026-12-01, so every task
      is complete and `openspec validate --archived` is satisfied

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- The two limitations named in `design.md` — Risks go to
  `docs/handoff/obligations.md` as owed work, not into this change: the stuck
  order a conservative pending can leave, and a report for a payment that
  resolved out of pending.
- Then the hash-chained log and its anchor, `docs/handoff/next.md` item 2,
  where the deferred checks-in-the-log question gets decided.
