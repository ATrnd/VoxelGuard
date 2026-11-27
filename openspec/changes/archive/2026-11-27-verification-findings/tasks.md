# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

## 1. The findings, on the interface

- [x] 1.1 Add `VerificationFindings` — a record of agent id to
      `VerificationResult` — to `web/src/game/round-runtime.ts` beside
      `InFlight`, and a `findings: () => VerificationFindings` reader on
      `RoundRuntime`; verify `npm run typecheck` passes
- [x] 1.2 Re-export it from `web/src/game/index.ts`; verify `npm run typecheck`
      passes

## 2. The runtime keeps them

- [x] 2.1 Keep each agent's latest result in `web/src/services/round-runtime.ts`,
      written through the existing `waiting` helper so the state change is
      announced after the write rather than before it; verify
      `npm run typecheck` passes
- [x] 2.2 Write a verdict's result, with its checks and issues; verify
      `npm run test` passes with cases for a passed and a failed agent
- [x] 2.3 Write an outage's result too, with its reason and no checks; verify
      `npm run test` passes with a case for it
- [x] 2.3a Write **only when the rules accepted the result**: check what
      `dispatch` answered before keeping anything, so a refused result keeps
      nothing; verify `npm run typecheck` passes
- [x] 2.3b Verify `npm run test` passes with a case that an agent sent away
      while its verification is in flight keeps **no** finding when the late
      result arrives — the round refused it, so the findings must not claim it
      happened
- [x] 2.3c Verify `npm run test` passes with a case that a result arriving after
      its round has finished keeps nothing either
- [x] 2.4 Verify `npm run test` passes with cases that verifying the same agent
      again replaces its finding, that two agents keep their own, and that an
      agent nobody verified has none
- [x] 2.5 Clear the findings in `requestRound`, where the roster is already
      cleared; verify `npm run test` passes with a case that a new round starts
      with none
- [x] 2.6 Verify `npm run test` passes with a case that a watcher told the state
      changed can read the new finding at that moment — the bug the `waiting`
      helper exists to prevent
- [x] 2.7 Confirm the findings decide nothing: verify `npm run test` passes with
      a case that the round and the orders read identically whether or not a
      finding was kept, and that an outage still leaves the role unestablished
- [x] 2.8 Confirm they are not game state: grep the round, the order book and
      the event vocabulary for the checks, and verify there are no matches

## 3. The event vocabulary stays as it is

- [x] 3.1 Confirm `verification-finished` is unchanged — still `outcome` alone —
      and that the fifteen event kinds are still fifteen; verify
      `git diff web/src/game/event.ts` is empty
- [x] 3.2 Confirm no decider reads a finding: grep `round-state.ts` and
      `order-book.ts` for findings or checks, and verify there are none

## 4. The page shows them

- [x] 4.1 Append the finding to each agent's line in the agents readout: the
      failing checks when a verdict failed, that it passed when it passed, the
      reason when it could not be run, and nothing for an unverified agent;
      verify `npm run typecheck` passes
- [x] 4.2 Verify `npm run test` passes with a case per kind of finding, read
      from the page's own readout
- [x] 4.3 Verify `npm run test` passes with a case that a passed verdict does
      **not** list its passing checks, so the readout stays readable
- [x] 4.4 Confirm the page still reaches nothing but the runtime: verify
      `npm run lint` passes with the `no-restricted-imports` rule on
      `round-page.ts` unchanged
- [x] 4.5 Confirm the page is still plain text: verify no stylesheet, no `style`
      attribute and no layout container were added

## 5. Integration checks

- [x] 5.1 Confirm nothing out of scope crept in: grep the changed modules for a
      hash-chained log, persistence, a history of attempts and payment, and
      verify there are no matches
- [x] 5.2 Confirm the server and the shared types are untouched: verify
      `git diff --stat server/ packages/` is empty
- [x] 5.3 Confirm the layer rules hold: verify `npm run lint` passes with the
      boundaries rules unchanged
- [x] 5.4 Run `npm run check` and verify it exits 0 across all three workspaces
- [x] 5.5 By hand, with the real server running and the harness set to it,
      verify the villain and confirm the page names `hash_matches_on_chain`
      without opening the console

## Verification evidence

**Task 2.3a–2.3c — nothing is kept from a result the rules refused.** Three
cases, the middle one being the scenario the user named: an agent sent away
while its verification was in flight. The round refuses the late result and says
so (`event-rejected` for `verification-finished`), and `findings()` stays empty
— so the findings can never claim what the round denies. The third case proves
the same for a refused *outage*, and a fourth drives both at once and asserts
only the accepted agent appears.

**Task 2.6 — a watcher reads the finding it was just told about.** The write
goes through `waiting`, which announces after mutating. Asserted by collecting
`findings()[agent]?.outcome` on every `state-changed` and finding `'passed'`
among them — the bug that helper exists to prevent, now guarded here too.

**Tasks 3.1 / 3.2 / 2.8 — the game is untouched.**
`git diff web/src/game/event.ts` is empty, the event kinds are still fifteen,
neither decider mentions a finding or a check, and `hash_matches_on_chain`
appears nowhere in the round, the order book or the notices.

**Task 4.3 — the readout stays readable.** A passing verdict says "passed every
check" and does **not** list the fourteen that passed; asserted by checking
`on_chain_agent_found` is absent from the readout.

**Task 5.2** — `git diff --stat server/ packages/` is empty.

**Task 5.4** — `npm run check` exits 0: 287 web tests, 113 server tests.

### Done by hand, in a browser

**Task 5.5, confirmed by the user**: with the real server running, the villain's
row read `failed: hash_matches_on_chain` **without the console being opened** —
which was the whole point of the change. The reason a check failed now travels
from the Concordium registry, through the server, through the runtime, onto the
page.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that a verification's findings are runtime state, readable
  through the interface, and that **whether the hash-chained log records the
  checks is still the log change's decision**.
