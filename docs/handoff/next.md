# The next changes, in order

## 1. `merchant-agent` part one — in progress, 33/55

The agent as its own service: a new `agent/` workspace on its own loopback
port, the x402 merchant endpoint moved out of the server, its own on-chain
payment check, a Concordium-native report in markdown and JSON, one report per
order, and an optional AI summary. `openspec/changes/merchant-agent/` is
authoritative — `tasks.md` for what is left, `design.md` for the report's
figures. **Resume at task 6.2.**

### Review notes still to apply

- **Use Haiku 5.5 for the report summary, not Opus.** `claude-haiku-5-5`,
  confirmed against its model page on 2026-11-29. **Its thinking rules are in
  places the opposite of Opus 5.5's, so do not carry settings across:** Opus 5.5
  rejects `thinking: {type: 'disabled'}` at every effort level, while Haiku 5.5
  _accepts_ it at `medium` and below. It is still not used — the docs name
  thinking-off **and** `low` effort as the two conditions under which this model
  leaks reasoning-like text into the visible reply, which in a player-facing
  report is a defect. So: adaptive thinking (omit the field), `effort: 'medium'`
  set explicitly, `max_tokens` ~2048 because thinking counts toward it. There is
  **no server-side fallback** on this model and a re-sent refusal usually
  refuses again, so a refusal maps straight onto the plain report with no retry.
  The prompt must never ask for reasoning: that can be declined outright as
  `reasoning_extraction`.
- **The `ANTHROPIC_API_KEY` is pasted by the user** (task 6.1, done). The agent
  serves fine without it: no key simply means no summary.

### Review notes already applied (§1–§5)

- **The round-trip test survived the move**, but as two files rather than one.
  It was the facilitator's only coverage and the agent may not import the
  server, so the agent's eleven cases now run against a facilitator built from
  the x402 library, and `server/src/facilitator.test.ts` is new and covers ours.
  The real pairing of the two is the live check's job, and that gap is written
  into both files.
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
