# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

## 1. The findings, on the interface

- [ ] 1.1 Add `VerificationFindings` — a record of agent id to
      `VerificationResult` — to `web/src/game/round-runtime.ts` beside
      `InFlight`, and a `findings: () => VerificationFindings` reader on
      `RoundRuntime`; verify `npm run typecheck` passes
- [ ] 1.2 Re-export it from `web/src/game/index.ts`; verify `npm run typecheck`
      passes

## 2. The runtime keeps them

- [ ] 2.1 Keep each agent's latest result in `web/src/services/round-runtime.ts`,
      written through the existing `waiting` helper so the state change is
      announced after the write rather than before it; verify
      `npm run typecheck` passes
- [ ] 2.2 Write a verdict's result, with its checks and issues; verify
      `npm run test` passes with cases for a passed and a failed agent
- [ ] 2.3 Write an outage's result too, with its reason and no checks; verify
      `npm run test` passes with a case for it
- [ ] 2.4 Verify `npm run test` passes with cases that verifying the same agent
      again replaces its finding, that two agents keep their own, and that an
      agent nobody verified has none
- [ ] 2.5 Clear the findings in `requestRound`, where the roster is already
      cleared; verify `npm run test` passes with a case that a new round starts
      with none
- [ ] 2.6 Verify `npm run test` passes with a case that a watcher told the state
      changed can read the new finding at that moment — the bug the `waiting`
      helper exists to prevent
- [ ] 2.7 Confirm the findings decide nothing: verify `npm run test` passes with
      a case that the round and the orders read identically whether or not a
      finding was kept, and that an outage still leaves the role unestablished
- [ ] 2.8 Confirm they are not game state: grep the round, the order book and
      the event vocabulary for the checks, and verify there are no matches

## 3. The event vocabulary stays as it is

- [ ] 3.1 Confirm `verification-finished` is unchanged — still `outcome` alone —
      and that the fifteen event kinds are still fifteen; verify
      `git diff web/src/game/event.ts` is empty
- [ ] 3.2 Confirm no decider reads a finding: grep `round-state.ts` and
      `order-book.ts` for findings or checks, and verify there are none

## 4. The page shows them

- [ ] 4.1 Append the finding to each agent's line in the agents readout: the
      failing checks when a verdict failed, that it passed when it passed, the
      reason when it could not be run, and nothing for an unverified agent;
      verify `npm run typecheck` passes
- [ ] 4.2 Verify `npm run test` passes with a case per kind of finding, read
      from the page's own readout
- [ ] 4.3 Verify `npm run test` passes with a case that a passed verdict does
      **not** list its passing checks, so the readout stays readable
- [ ] 4.4 Confirm the page still reaches nothing but the runtime: verify
      `npm run lint` passes with the `no-restricted-imports` rule on
      `round-page.ts` unchanged
- [ ] 4.5 Confirm the page is still plain text: verify no stylesheet, no `style`
      attribute and no layout container were added

## 5. Integration checks

- [ ] 5.1 Confirm nothing out of scope crept in: grep the changed modules for a
      hash-chained log, persistence, a history of attempts and payment, and
      verify there are no matches
- [ ] 5.2 Confirm the server and the shared types are untouched: verify
      `git diff --stat server/ packages/` is empty
- [ ] 5.3 Confirm the layer rules hold: verify `npm run lint` passes with the
      boundaries rules unchanged
- [ ] 5.4 Run `npm run check` and verify it exits 0 across all three workspaces
- [ ] 5.5 By hand, with the real server running and the harness set to it,
      verify the villain and confirm the page names `hash_matches_on_chain`
      without opening the console

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that a verification's findings are runtime state, readable
  through the interface, and that **whether the hash-chained log records the
  checks is still the log change's decision**.
