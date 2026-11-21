# Tasks

## 1. Shared vocabulary and identifiers

- [ ] 1.1 Move `Branded` from `web/src/game/agent.ts` to
      `web/src/shared/index.ts` beside `JsonValue`, and have `agent.ts` import
      it; verify `npm run typecheck` passes and the existing agent tests still
      pass unchanged, since this is behavior-preserving
- [ ] 1.2 Add `web/src/game/ids.ts` with branded `ServiceId`, `OrderRef` and
      `Amount` plus their plain branding constructors; verify
      `npm run typecheck` passes
- [ ] 1.3 Prove the three identifier kinds reject one another: temporarily pass
      an `Amount` where an `OrderRef` is expected and the reverse, confirm `tsc`
      rejects both, record the error text in the change, then delete the
      temporary code and verify `npm run typecheck` passes
- [ ] 1.4 Add a unit test that a `ServiceId` and an `OrderRef` can still be used
      as the plain-text `service` and `orderId` fields of the existing
      `service-chosen` and `payment-made` events, so no archived event code
      needs changing; verify `npm run test` passes

## 2. The legit-agent type

- [ ] 2.1 Add `LegitAgent` to `web/src/game/agent.ts` as `Agent` with role
      knowledge fixed to established legit, and narrow `isLegit` to the type
      predicate `agent is LegitAgent` without changing its body; verify
      `npm run typecheck` passes and every existing agent test still passes
- [ ] 2.2 Add a unit test asserting `isLegit` still answers the same for all
      four cases (established legit, villain, stranger, and not established),
      so the narrowing changed no behavior; verify `npm run test` passes
- [ ] 2.3 Prove the narrowing works both ways: temporarily pass a plain `Agent`
      where a `LegitAgent` is required, confirm `tsc` rejects it, confirm the
      same value is accepted inside an `isLegit` guard, record the error text in
      the change, then delete the temporary code and verify
      `npm run typecheck` passes

## 3. Verification: port, result and reveal

- [ ] 3.1 Add `web/src/game/verification.ts` with the verification port
      interface returning a promise, and the `VerificationResult` union as
      `type` aliases: passed with legit, failed with villain or stranger, and
      unavailable with a reason and no role; verify `npm run typecheck` passes
- [ ] 3.2 Add the compile-time assertion that `VerificationResult` satisfies
      `JsonValue`; verify `npm run typecheck` passes, which is the positive case
      the assertion exists to prove
- [ ] 3.3 Prove contradictions do not compile: temporarily write a result as
      passed with villain and as failed with legit, confirm `tsc` rejects both,
      record the error text in the change, then delete the temporary code and
      verify `npm run typecheck` passes
- [ ] 3.4 Add the reveal helper taking an agent and a result with
      `unavailable` excluded by type, returning a new agent with its role
      established; verify `npm run test` passes with cases for passed → legit,
      failed → villain, failed → stranger, and the original agent still reading
      as not established
- [ ] 3.5 Prove an outage cannot reveal a role: temporarily pass an
      `unavailable` result to the reveal helper, confirm `tsc` rejects it,
      record the error text in the change, then delete the temporary code and
      verify `npm run typecheck` passes
- [ ] 3.6 Add a unit test asserting an `unavailable` result exposes no role
      field at all and round-trips through JSON unchanged; verify
      `npm run test` passes

## 4. Payment and delivery ports

- [ ] 4.1 Add `web/src/game/payment.ts` with the port taking an `OrderRef`, a
      `LegitAgent` and an `Amount` and returning a promise of a result union of
      paid-with-reference or failed-with-reason, plus its `JsonValue`
      assertion; verify `npm run typecheck` passes
- [ ] 4.2 Add `web/src/game/delivery.ts` with the port taking an `OrderRef` and
      returning a promise of a result union of delivered-with-delivery or
      failed-with-reason, where a delivery carries an opaque reference plus what
      the player needs to view and download it, plus its `JsonValue`
      assertion; verify `npm run typecheck` passes
- [ ] 4.3 Add unit tests asserting payment and delivery results round-trip
      through JSON unchanged, that a failure is a value carrying a reason with
      nothing thrown, and that a delivery carries only its reference and the
      view and download handles — nothing about its contents or format; verify
      `npm run test` passes
- [ ] 4.4 Prove both new recordability assertions bite: temporarily give the
      payment result and the delivery result a `Date` field in turn, confirm
      `tsc` rejects each, record the error text in the change, then delete the
      temporary code and verify `npm run typecheck` passes

## 5. Wire-up and integration check

- [ ] 5.1 Re-export the ports, result types, identifiers and the reveal helper
      from `web/src/game/index.ts`; verify `npm run typecheck` passes
- [ ] 5.2 Confirm no implementation, mock or fake of any port shipped: grep the
      new modules for any value or class satisfying a port interface, and verify
      there is none — only the interfaces themselves
- [ ] 5.3 Confirm the reveal helper is the only producer of an established role:
      grep the whole of `web/src/game` for anything constructing established
      role knowledge outside that helper and the tests, and verify there is
      nothing
- [ ] 5.4 Confirm nothing out of scope crept in: grep the new modules for
      Concordium, x402, PLT, age verification, and any ordering or transition
      rule between steps or events, and verify there are no matches
- [ ] 5.5 Confirm `game` still imports only `shared` and its own modules, and
      that nothing in `game` imports `services`: verify `npm run lint` passes
      with the boundaries rules unchanged
- [ ] 5.6 Run `npm run check` and verify it exits 0 across both workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.

### Obligation carried to the first real verification implementation

The `agent-verification` requirement "An agent with no on-chain record is a
stranger" cannot be enforced by a type: the verification result never sees the
agent, so nothing in this change prevents an implementation returning passed
for an agent that claims no on-chain token. This change ships no implementation,
so there is nothing here to test it against.

**The change that first implements the verification port MUST carry a tracked
task for this**: a test that verifying an agent whose claimed on-chain token is
absent yields a failed result revealing stranger — never passed, and never
unavailable. Whoever proposes that change should copy this obligation into its
tasks rather than rediscovering it.
