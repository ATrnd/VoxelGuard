# Tasks

## 1. Round steps and progress helpers

- [ ] 1.1 Add `web/src/game/round.ts` with the ordered `ROUND_STEPS` tuple as
      the single source of the order, `RoundStep` derived from it, and
      `RoundPhase` as `RoundStep | 'round-finished'`; verify
      `npm run typecheck` passes
- [ ] 1.2 Add the step-position helper returning `1 | 2 | 3 | 4 | 5 | 6`;
      verify `npm run test` passes with cases for request (1), pick-agent (3)
      and receive (6)
- [ ] 1.3 Prove the finished state is not a numbered step: temporarily pass
      `'round-finished'` to the position helper, confirm `tsc` rejects it,
      record the error text in the change, then delete the temporary code and
      verify `npm run typecheck` passes
- [ ] 1.4 Add the next-step helper taking a `RoundStep` and returning a
      `RoundPhase`; verify `npm run test` passes with cases for verify → pay
      and receive → round-finished
- [ ] 1.5 Add a unit test asserting the six steps read in the specified order
      and that the position and next-step helpers agree with that one tuple;
      verify `npm run test` passes

## 2. Recordable game events

- [ ] 2.1 Add a recursive `JsonValue` type to `web/src/shared/index.ts`;
      verify `npm run typecheck` passes
- [ ] 2.2 Add `web/src/game/event.ts` with the eleven event shapes as `type`
      aliases (not interfaces — see design.md) discriminating on a kebab-case
      `type` field, each declaring exactly its own fields: every event carries
      the round number, and the eight agent-related events carry an `AgentId`;
      verify `npm run typecheck` passes
- [ ] 2.3 Add the compile-time assertion that the event union satisfies
      `JsonValue`, with a comment naming the type-alias requirement; verify
      `npm run typecheck` passes, which is the positive case the assertion
      exists to prove
- [ ] 2.4 Prove the serializability constraint bites: temporarily add an event
      variant carrying a `Date`, confirm the assertion fails to compile,
      record the error text in the change, then delete it and verify
      `npm run typecheck` passes
- [ ] 2.5 Add a unit test that writes one event of every kind to JSON and reads
      it back, asserting each round-trips identically; verify `npm run test`
      passes
- [ ] 2.6 Add a unit test asserting the verification-finished event carries
      only passed or failed and exposes no role field, and that no event kind
      means an agent left of its own accord; verify `npm run test` passes

## 3. Wire-up and integration check

- [ ] 3.1 Re-export the step and event types and helpers from
      `web/src/game/index.ts`; verify `npm run typecheck` passes
- [ ] 3.2 Confirm this change shipped no state machine and no event factories:
      grep the new modules for any function returning a `GameEvent` or
      asserting event order, and verify there is none
- [ ] 3.3 Confirm nothing out of scope crept in: grep the new modules for age
      verification, automatic agent departure, and Concordium or token
      formats, and verify there are no matches
- [ ] 3.4 Confirm `game` still imports only `shared` and its own modules:
      verify `npm run lint` passes with the boundaries rules unchanged
- [ ] 3.5 Run `npm run check` and verify it exits 0 across both workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
