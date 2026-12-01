# The next changes, in order

## 1. Finish `agent-delivery` — two tasks, then archive

The change is built and its by-hand round ran on 2026-12-01: 0.25 EUDemo paid
for real, the real report viewed and downloaded. Both items it owed are closed.
**Two tasks are still open and it cannot be archived until they are settled:**

- **6.1** — an automated live check that the agent sells at the URL the server
  builds: ask its `/report` for an order over a real socket and assert the
  `402` names the agent's own wallet from the registry and its own price.
  Spends nothing. Excluded from `npm run check` by the `*.network.test.ts`
  pattern.
- **6.4** — the by-hand probe of a delivery for an order nothing bought: the
  page should say so and offer a retry rather than show an empty report.

Neither leaves anything unproven — the by-hand round exercised the same seam
for real — but neither exists. Either do them or drop them deliberately;
`openspec validate --archived` requires every task complete.

## 2. The hash-chained log, and its anchor

It subscribes as a listener and needs no new vocabulary: the runtime already
announces every accepted event, rejection, refusal and state change. Where the
deferred checks-in-the-log question gets decided.

## 3. Age verification

A real unlock gating other, locked features.
