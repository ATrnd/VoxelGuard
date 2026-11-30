# Tasks

**Status: 33/55 — §1–§5 done, committed and pushed. §6 is next and is paused at
6.1, which is done: the placeholder is in `.env.example` and the key itself is
the user's to paste. Resume at 6.2.**

## 1. The workspace, and the boundary around it

- [x] 1.1 Add `agent/` to the root `workspaces` with its own `package.json`,
      `tsconfig.json`, and vitest configs mirroring `server`'s — verify
      `npm run check` picks it up and passes with one placeholder test
- [x] 1.2 Add an `eslint.config.mjs` block for `agent/src/**` forbidding imports
      from `web` and `server` — verify with a deliberately failing import, then
      revert it. **The lint rule is the requirement**; a README asking nicely is
      not
- [x] 1.3 Verify the agent can import `@voxel-guard/shared-types` and that
      nothing it needs is missing from there — add what is missing to the shared
      package rather than duplicating it
- [x] 1.4 Add the agent's settings to `config` and `.env.example` with
      placeholders: `AGENT_PORT`, `AGENT_TOKEN_ID`, `AGENT_URL`,
      `AGENT_FACILITATOR_URL`, `AGENT_SUMMARY_TIMEOUT_MS` — verify each absent
      and each malformed, and that a refusal names them without values.
      **`ANTHROPIC_API_KEY` is deliberately not added here** — see 6.1

## 2. Moving the merchant

- [x] 2.1 Move `server/src/merchant.ts` and its tests into `agent/` — verify the
      tests pass unchanged in their new home before anything else is touched
- [x] 2.2 Move the real-socket round-trip check with it — verify **all eleven**
      of its cases still pass (four on the unpaid 402 answer, two on a withheld
      and a nonsense payment header, three on the header name the protocol
      actually reads, two on the three parties being separately addressable).
      **That check caught three real bugs; losing its coverage in the move would
      be the worst outcome of this change**
- [x] 2.3 Stop `paying.ts` starting a merchant per payment and point the payer
      at `AGENT_URL` — verify the server's own tests pass and the per-payment
      merchant lifecycle is gone
- [x] 2.4 Verify a payment attempted while the agent is not running is refused
      with a reason a person can act on — in the failing direction, not a
      timeout
- [x] 2.5 Verify the server holds no merchant code and the agent holds no payer
      or facilitator code — grep both, and assert the agent has no Concordium
      signing key in its settings
- [x] 2.6 Make the facilitator long-lived in the server on its own fixed loopback
      port, as its own module with its own HTTP listener — add the server-side
      port setting, verify it is reachable over HTTP independently of any
      payment, and that the per-payment facilitator lifecycle is gone. **Nothing
      may reach it except over HTTP**: grep for a direct import of it from the
      payer, since that seam is what keeps the third-process split a deployment
      change later
- [x] 2.7 Let the agent start with no facilitator reachable: retry within a
      deadline, never crash, never require a startup order — verify it starts,
      stays up past the deadline, and becomes ready when a facilitator appears,
      with no restart
- [x] 2.8 Answer the agent's health check with ready / not-ready, and refuse to
      sell while not-ready with a reason naming readiness — verify "not ready"
      is distinguishable from "your payment failed", and that the answer names
      no secret
- [x] 2.9 Verify the startup order genuinely does not matter — bring the agent and
      the facilitator up in both orders and assert the agent ends up ready and
      selling either way. (A whole round is change 2's to prove; what is
      provable here is that neither process needs the other to exist first)

## 3. The agent's own payment check

- [x] 3.1 Ask the registry for the agent's own payment wallet by its token id,
      reusing the existing lookup — verify wallet / no wallet / outage each
      answer as a value, without a network
- [x] 3.2 Verify the wallet is never a setting — grep the settings for an
      address, and assert an outage asking the registry blocks delivery with a
      distinguishable reason rather than guessing
- [x] 3.3 Read a transaction's EUDemo transfer from the chain behind a seam a
      test can fill — verify finalized / not finalized / unreadable as values
- [x] 3.4 Establish a payment: final, to the agent's own wallet, for at least
      the price — verify the passing case
- [x] 3.5 Verify each failing direction separately: no such payment, below the
      price, to another account, not yet final, chain unreadable — and that
      "could not check" is distinguishable from "was not paid"
- [x] 3.6 Reject a request carrying an outcome, a price, an amount, an asset, an
      account or a key — verify each is rejected rather than ignored, and that
      a request asserting the payment succeeded changes nothing

## 4. The report

- [x] 4.0 **STOP HERE AND WAIT FOR AN OK.** Propose the report's contents as a
      concrete list and build one short sample from live testnet. **Approved
      2026-11-29**, with changes: EUDemo leads; the zero-transactions row stays,
      worded "Testnet was quiet: no transactions in this window"; the window is
      20 blocks; the validators row reads "Produced by N different validators";
      and a **"Your purchase"** section goes at the top. The probe found six of
      the originally planned figures read zero on testnet — see `design.md`
- [x] 4.1 Yield the facts the purchase section needs from the payment check
      itself: the transaction, the amount, the block it was finalized in, and
      the wallet it went to. **All established, none received** — verify the
      facts come from the chain and the registry, and that a caller still
      cannot supply any of them
- [x] 4.2 Read the chain figures behind one seam: best and finalized height,
      the blocks they were read at, how many blocks await finalization,
      finalization rounds, genesis time and protocol version — verify each as a
      value, and that one unavailable figure does not fail the whole report
- [x] 4.3 Read EUDemo's supply, decimals and module flags (paused, mintable,
      burnable, allow list, deny list, governance account) — verify against a
      stand-in, and carry `bigint` figures as text so `JSON.stringify` cannot
      throw on them
- [x] 4.4 Walk the 20-block window **in parallel and bounded**, and derive the
      two figures that are not zero on testnet: seconds per block, and how many
      distinct validators produced the window. Measured: parallel is flat at
      ~190ms for widths 1–20 where serial costs ~100ms a block, and width 40
      was refused by the node with `UNAVAILABLE` — so the bound is the
      requirement, not the width
- [x] 4.5 Attach to every figure the block it was read at — verify no figure can
      be present without one, and that a figure with nothing to attribute it to
      is left out rather than included bare
- [x] 4.6 Produce the readable form and the data form, EUDemo first and the
      purchase at the top — verify both name the order, both describe the same
      figures, and the data form survives being written and read back
      identically
- [x] 4.7 Verify a reader can reproduce a figure — take one from a produced
      report with its block, ask the stand-in chain the same question, and
      assert the same answer

## 5. One report per order

- [x] 5.1 Store a produced report, both forms, keyed by order, at an **absolute
      path derived from the module's own URL** — verify it resolves identically
      from several working directories, including one outside the repository.
      The ledger landed in `server/server/` by being cwd-relative; do not repeat
      it
- [x] 5.2 Return the stored bytes on a second ask, without touching the chain —
      verify with a chain stand-in that fails the test if it is consulted
- [x] 5.3 Verify the figures are pinned, not re-read — produce a report, advance
      the stand-in chain, ask again, and assert the original figures
- [x] 5.4 Verify it survives a restart — a fresh store over the same path
      returns the same report
- [x] 5.5 Git-ignore the store and verify it is neither tracked nor committed

## 6. The optional summary

- [x] 6.1 **STOP HERE AND TELL THE USER.** Add `ANTHROPIC_API_KEY` to
      `.env.example` with a placeholder and a note that it is optional and
      pasted by the user — verify by grepping the tracked file for anything
      key-shaped, and confirm `.env` is still ignored. **Do not read the key**
- [x] 6.2 Add `@anthropic-ai/sdk` to `agent/` — verify `npm run check` passes
      and `npm ls` shows no duplicate of anything already pinned
- [x] 6.3 Ask for a summary with `claude-haiku-5-5`, **no `thinking` field at
      all** (adaptive), `effort: 'medium'` set explicitly, and `max_tokens`
      around 2048 — verify against a stand-in that the request carries no
      `thinking: {type: 'disabled'}` and no `budget_tokens`, `temperature`,
      `top_p` or `top_k`. **Note this model accepts disabled thinking at
      `low`, `medium` and `high`** (a 400 only at `xhigh`/`max`), unlike Opus
      5.5 where it is always a 400 — so the test is asserting a deliberate
      choice, not an unavailable one. The docs
      name thinking-off *and* `low` effort as the two conditions that make
      reasoning-like text leak into the visible reply, which in a player-facing
      report is a defect
- [x] 6.4 Check `stop_reason` before reading any content, and map a refusal onto
      the no-summary path **without retrying** — verify with a stand-in
      returning a refusal that the report is still delivered, and that the
      stand-in was called exactly once. This model has no server-side fallback
      and re-sending a declined request usually refuses again, so a retry
      spends a second slice of the deadline to reach the same place
- [x] 6.5 Wrap the call in our own deadline as well as the SDK's per-request one
      (milliseconds in TypeScript) — verify a summary that never arrives leaves
      the report delivered, within the deadline, with the timer cleared
- [x] 6.6 Label the summary as AI-written in both forms — verify a reader can
      tell the figures from the AI text, and that the figures are not presented
      as the AI's findings
- [x] 6.7 Verify no secret reaches the prompt, in the failing direction:
      configure keys, accounts, an order and a transaction, produce a summary,
      and assert none of those values appears in what was sent
- [x] 6.8 Verify every absence is benign — no key configured, a timeout, a
      thrown error, a refusal, an unreadable answer: each delivers the plain
      report and none reports a failed delivery
- [x] 6.9 Note in the module why prompt caching is not used (the prompt is below
      this model's 512-token cacheable minimum, and nothing is returned to say
      so — both cache counters simply stay at zero) — verify a reader can tell
      without measuring
- [x] 6.10 Verify the prompt never asks the model to explain, justify or show
      its reasoning — grep the built prompt for such wording. This model can
      decline that outright with `stop_details.category:
      'reasoning_extraction'`, and the documented fix is to change the prompt
      rather than retry

## 7. Serving it

- [x] 7.1 Listen on loopback only, on `AGENT_PORT`, with the address a constant
      rather than a setting — verify by grepping the settings and by asserting
      the bound address
- [x] 7.2 Answer the unpaid request with the price, the asset and the payee, all
      the agent's own — verify over a real socket
- [x] 7.3 Hand over the report only once the agent's own check passes — verify
      the paid path end to end against stand-ins for the chain and Claude.
      **Covered at the delivery seam, not over a socket:** the x402 client
      scheme needs a node to read the payer's nonce before it can sign, so a
      paid request cannot be completed in-process. `deliver.test.ts` exercises
      the whole paid path with stand-ins. **The socket-level handover moves to
      `agent-delivery`**, whose by-hand browser round pays and delivers over
      real sockets — that is the one place it can be exercised end to end, and
      §8 confirmed the check itself against the real chain without spending
- [x] 7.4 Verify the six failure cases the tests must cover: a full report,
      Claude off, Claude timing out, payment not found, wrong amount, wrong
      payee
- [x] 7.5 Verify the Agent Card and its gist are untouched — assert the card
      still fetches and still hashes to its on-chain metadata hash

## 8. The real thing, by hand

- [x] 8.1 Add a live check behind the existing `VG_ALLOW_LIVE_PAYMENT` opt-in
      that builds a report from live testnet for a real paid order — verify it
      skips without the setting and is excluded from `npm run check`.
      **It spends nothing:** the paid order it builds a report for is one that
      was already made and is final on chain, so the check reads rather than
      pays and can be re-run for free. The Anthropic API is behind a second
      opt-in, `VG_ALLOW_LIVE_SUMMARY=yes`, so confirming the chain figures
      cannot bill a key
- [x] 8.2 Run it by hand once and confirm the figures against the chain
      independently — read one figure's block yourself and check it matches.
      **Done 2026-11-30:** EUDemo supply 18700000000 at block `f8514796…ff32`,
      matched by an independent SDK read (supply 18700000000, decimals 6)
- [x] 8.3 Confirm by hand that the agent's own payment check accepts a real paid
      order and rejects a transaction that paid somebody else
- [x] 8.4 With a key configured, confirm by hand that a real summary is produced,
      labelled, and that pulling the key leaves the report intact.
      **Done 2026-11-30:** one real Haiku 5.5 summary, accurate and plain, no
      tables and no addresses; the report stayed intact with the key pulled

## 9. Integration

- [x] 9.1 Run `npm run check` and verify everything passes with no network and
      no opt-in set
- [x] 9.2 Verify the boundary holds — `npm run lint` passes and no `web` or
      `server` import appears in `agent/`
- [x] 9.3 Update `README.md` with how to run all three processes and which
      settings the agent needs, and `agent/README.md` with what it is — verify
      the documented commands run as written
- [x] 9.4 Verify a fresh clone with `.env.example` copied starts the agent, and
      that it starts and serves without `ANTHROPIC_API_KEY` set. **Needed a
      fix:** the key's placeholder in `.env.example` read as a real key, so a
      fresh clone would have made a doomed API call with a bogus credential for
      every report. It is empty now, with a note saying why it differs from the
      two required signing keys

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- Then **`agent-delivery`**: the real delivery port through the server to the
  agent, the dev page's view and download, and a round that ends in a real
  report. That change needs the by-hand browser step.
