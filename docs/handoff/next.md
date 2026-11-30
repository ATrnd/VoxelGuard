# The next changes, in order

## 1. `merchant-agent` part one — in progress, 48/55

The agent as its own service: a new `agent/` workspace on its own loopback
port, the x402 merchant endpoint moved out of the server, its own on-chain
payment check, a Concordium-native report in markdown and JSON, one report per
order, and an optional AI summary. `openspec/changes/merchant-agent/` is
authoritative — `tasks.md` for what is left, `design.md` for the report's
figures and for every summary setting and why it was chosen.

### What is left

§8 from 8.2, and §9 integration. **Resume at 8.2**, which is by hand. 8.1's
live check spends nothing — the paid order it builds a report for is already
final on chain — so **8.2 and 8.3 are free**; only 8.4 calls the Anthropic API,
behind its own `VG_ALLOW_LIVE_SUMMARY=yes` gate.

**One thing §7 could not cover in-process, by design.** The x402 client scheme
needs a node to read the payer's nonce before it can sign, so a paid request
cannot be completed in a unit test. The paid path is covered at the delivery
seam (`deliver.test.ts`, stand-ins for the chain and Claude); the socket-level
handover — and the `400` for a paid request naming no order — is 8.3's job, for
real.

### Review notes already applied (§1–§7)

- **Haiku 5.5 for the report summary, not Opus** (§6). `claude-haiku-5-5`,
  re-confirmed on 2026-11-30 against the model page, the migration and
  prompting guides, and the Models API. Nothing was carried over from Opus 5.5:
  Haiku 5.5 **accepts** disabled thinking at `low`, `medium` and `high`, and it
  is refused anyway, because thinking-off and `low` effort are the two
  documented conditions under which this model writes reasoning-like text into
  a reply a player reads. `design.md` has every setting and its reason; the
  corrected fact is that acceptance goes up to `high`, not to `medium`.
- **The `ANTHROPIC_API_KEY` is pasted by the user** (task 6.1). It is optional
  in `config.ts`: no key means no summary, which is not a failure.
- **The round-trip test survived the move**, as two files: the agent's cases run
  against a facilitator built from the x402 library, and
  `server/src/facilitator.test.ts` covers ours. The real pairing of the two is
  the live check's job, and that gap is written into both files.
- **The report contents were proposed with a live sample and approved** on
  2026-11-29. A live probe found six of the originally planned figures read
  **zero** on testnet, so the figure list changed — see `design.md`. The window
  is 20 blocks, read in parallel and bounded, which measurement showed is
  nearly free.

## 2. `merchant-agent` part two — `agent-delivery`, not yet written

The real delivery port through the server to the agent, the dev page's view and
download, and a round that ends in a real report. This is the half that needs a
by-hand browser step.

## 3. The hash-chained log, and its anchor

It subscribes as a listener and needs no new vocabulary: the runtime already
announces every accepted event, rejection, refusal and state change. Where the
deferred checks-in-the-log question gets decided.

## 4. Age verification

A real unlock gating other, locked features.
