# The next changes, in order

## 1. `agent-delivery` — `merchant-agent` part two, not yet proposed

The real delivery port through the server to the agent, the dev page's view and
download, and a round that ends in a real report. **This is the half that needs
the by-hand browser step**, and it is where two things get exercised for the
first time: a payment made _through_ the agent over a real socket, and the
order parameter the server now sends with it. Both are in
`handoff/obligations.md` under "Owed to `agent-delivery`".

What it builds on, all archived in `2026-11-30-merchant-agent`: the agent is a
running process on its own loopback port, it states its own price, and it
establishes its own payment on the chain before parting with a report. The
capabilities it added are `merchant-agent` and `market-data-report` in
`openspec/specs/`.

— `agent-delivery`, not yet written

The real delivery port through the server to the agent, the dev page's view and
download, and a round that ends in a real report. This is the half that needs a
by-hand browser step.

## 2. The hash-chained log, and its anchor

It subscribes as a listener and needs no new vocabulary: the runtime already
announces every accepted event, rejection, refusal and state change. Where the
deferred checks-in-the-log question gets decided.

## 3. Age verification

A real unlock gating other, locked features.
