# Tasks

## 1. Round steps and progress helpers

- [x] 1.1 Add `web/src/game/round.ts` with the ordered `ROUND_STEPS` tuple as
      the single source of the order, `RoundStep` derived from it, and
      `RoundPhase` as `RoundStep | 'round-finished'`; verify
      `npm run typecheck` passes
- [x] 1.2 Add the step-position helper returning `1 | 2 | 3 | 4 | 5 | 6`;
      verify `npm run test` passes with cases for request (1), pick-agent (3)
      and receive (6)
- [x] 1.3 Prove the finished state is not a numbered step: temporarily pass
      `'round-finished'` to the position helper, confirm `tsc` rejects it,
      record the error text in the change, then delete the temporary code and
      verify `npm run typecheck` passes
- [x] 1.4 Add the next-step helper taking a `RoundStep` and returning a
      `RoundPhase`; verify `npm run test` passes with cases for verify → pay
      and receive → round-finished
- [x] 1.5 Add a unit test asserting the six steps read in the specified order
      and that the position and next-step helpers agree with that one tuple;
      verify `npm run test` passes

## 2. Recordable game events

- [x] 2.1 Add a recursive `JsonValue` type to `web/src/shared/index.ts`;
      verify `npm run typecheck` passes
- [x] 2.2 Add `web/src/game/event.ts` with the eleven event shapes as `type`
      aliases (not interfaces — see design.md) discriminating on a kebab-case
      `type` field, each declaring exactly its own fields: every event carries
      the round number, and the eight agent-related events carry an `AgentId`;
      verify `npm run typecheck` passes
- [x] 2.3 Add the compile-time assertion that the event union satisfies
      `JsonValue`, with a comment naming the type-alias requirement; verify
      `npm run typecheck` passes, which is the positive case the assertion
      exists to prove
- [x] 2.4 Prove the serializability constraint bites: temporarily add an event
      variant carrying a `Date`, confirm the assertion fails to compile,
      record the error text in the change, then delete it and verify
      `npm run typecheck` passes
- [x] 2.5 Add a unit test that writes one event of every kind to JSON and reads
      it back, asserting each round-trips identically; verify `npm run test`
      passes
- [x] 2.6 Add a unit test asserting the verification-finished event carries
      only passed or failed and exposes no role field, and that no event kind
      means an agent left of its own accord; verify `npm run test` passes

## 3. Wire-up and integration check

- [x] 3.1 Re-export the step and event types and helpers from
      `web/src/game/index.ts`; verify `npm run typecheck` passes
- [x] 3.2 Confirm this change shipped no state machine and no event factories:
      grep the new modules for any function returning a `GameEvent` or
      asserting event order, and verify there is none
- [x] 3.3 Confirm nothing out of scope crept in: grep the new modules for age
      verification, automatic agent departure, and Concordium or token
      formats, and verify there are no matches
- [x] 3.4 Confirm `game` still imports only `shared` and its own modules:
      verify `npm run lint` passes with the boundaries rules unchanged
- [x] 3.5 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Compiler output from the temporary probes in tasks 1.3 and 2.4, recorded before
the probe code was removed.

Task 1.3 — the finished state is not a numbered step, and neither is an invented
one:

```
error TS2345: Argument of type '"round-finished"' is not assignable to parameter
  of type '"request" | "choose-service" | "pick-agent" | "verify" | "pay" | "receive"'.
error TS2345: Argument of type '"checkout"' is not assignable to parameter
  of type '"request" | "choose-service" | "pick-agent" | "verify" | "pay" | "receive"'.
```

The same probe's valid call, `roundStepPosition('verify')`, produced no error.

Task 2.4 — an event carrying a `Date` fails the recordable constraint:

```
error TS2344: Type 'GameEvent' does not satisfy the constraint 'JsonValue'.
  Type 'BadlyDated' is not assignable to type 'JsonValue'.
    Type 'BadlyDated' is not assignable to type '{ readonly [key: string]: JsonValue; }'.
```

The exhaustiveness assertion on `GAME_EVENT_TYPES` was probed in both
directions, since an assertion that cannot fail proves nothing. Removing a kind
from the list and adding a kind that is not an event each produced:

```
error TS2344: Type 'false' does not satisfy the constraint 'true'.
```

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
