# Tasks

## 1. The stop-gate

Nothing else starts until this group passes. The two behaviours below were
confirmed by reading `@x402/concordium@2.32.0`'s source before this change was
planned (see `design.md` — Decisions), but that was a read of an unpacked
tarball outside the repo. This group pins them against the installed package
with checks that fail loudly if 2.32.0 behaves differently. **If either gate
fails, stop and report it — do not work around it.**

- [ ] 1.1 Add `@x402/core@2.32.0` and `@x402/concordium@2.32.0` to `server`, and
      verify `npm run check` still passes and `npm ls @concordium/web-sdk`
      reports a single 12.1.0 with no duplicate SDK
- [ ] 1.2 Write a check proving an explicit `{amount, asset: 'EUDemo'}` price in
      atomic units is passed through unchanged and needs no asset registration —
      verify it asserts the returned amount and asset match what went in, with
      EUDemo absent from `DEFAULT_ASSETS`
- [ ] 1.3 Write a check proving a money-string price for EUDemo is refused —
      verify it asserts the throw rather than a silent fallback to USDR or CCD
- [ ] 1.4 Write a check proving an EUDemo accept is filtered out when
      `spendControls.allowedAssets` omits it, and selected when it names it —
      verify both directions, so the allow-list entry is shown to be load-bearing

## 2. Settings and secrets

- [ ] 2.1 Add `CCD_PLAYER_ACCOUNT`, `CCD_PLAYER_SIGNING_KEY`,
      `CCD_FACILITATOR_ACCOUNT` and `CCD_FACILITATOR_SIGNING_KEY` to
      `server/src/config.ts` as required settings with no defaults — verify
      `config.test.ts` covers each one absent and each one malformed
- [ ] 2.2 Verify a refusal names the four settings and leaks nothing — add a
      check asserting no part of a planted key's value appears in
      `describeProblems`' output, in the failing direction
- [ ] 2.3 Add the four settings to `.env.example` with placeholder values only,
      and verify by grepping the tracked file for anything key-shaped
- [ ] 2.4 Note in `.env.example` that the two keys are pasted by the user and
      that `.env` is git-ignored — verify `git check-ignore .env` confirms it

## 3. Prices that cannot be money strings

- [ ] 3.1 Add a price module owning EUDemo's 6 decimals and building every price
      as explicit atomic units — verify unit tests cover the decimal conversion
      including a sub-unit amount
- [ ] 3.2 Make a money-string price unexpressible in the type, not merely
      avoided — verify with a deliberately failing type probe, then confirm
      `npm run typecheck` rejects it before reverting the probe
- [ ] 3.3 Document in the module why the explicit form is the only form, citing
      `parsePrice`'s short-circuit — verify a reader can tell why without
      opening the library

## 4. Paying, and confirming it on the chain

- [ ] 4.1 Extend the `ChainClient` seam in `server/src/chain.ts` with a
      read-only transaction-status question answering settled / not settled /
      could-not-confirm as a value — verify `chain.test.ts` covers all three
      through a stand-in `NodeReader`, never throwing
- [ ] 4.2 Add the payment module: build the price, make the x402 payment with
      the facilitator sponsoring the CCD fee, and return the transaction hash —
      verify a stand-in facilitator exercises the success path
- [ ] 4.3 Confirm settlement by reading the chain and ignoring the
      facilitator's `success` — verify a check where the facilitator reports
      success and the chain disagrees, and the payment is **not** reported paid
- [ ] 4.4 Wrap every wait in our own deadline, as `chain.ts` does, with a
      bounded number of confirmation attempts — verify a check where
      confirmation never finalises returns unconfirmed within the deadline and
      clears its timer
- [ ] 4.5 Verify "could not confirm" stays distinct from "did not happen" and
      carries the transaction hash — add a check asserting the two outcomes are
      not interchangeable

## 5. The server's paying request

- [ ] 5.1 Move the payment request and result into
      `@voxel-guard/shared-types` — verify `npm run check` passes with no
      behaviour change and nothing that runs was added to the package
- [ ] 5.2 Add `POST /pay` to `server/src/http.ts`, taking an order reference,
      the agent and the amount — verify `http.test.ts` covers the success answer
- [ ] 5.3 Reject a request carrying its own outcome, a key, an account, or a
      choice of payer — verify each is rejected rather than ignored, in the
      failing direction, mirroring `/verify`'s rejection tests
- [ ] 5.4 Refuse the payment when the browser's amount disagrees with the
      server's price for that order — verify the mismatch is refused and the
      reason says so
- [ ] 5.5 Verify the no-leak requirement still holds for the new route — assert
      neither key appears in any response body or log line on success or failure

## 6. The browser's payment port

- [ ] 6.1 Add a real `PaymentPort` in `web/src/services`, mirroring
      `services/verification.ts` — verify its tests cover paid, failed and
      unreachable, each as a value
- [ ] 6.2 Verify the game core is untouched by this change — confirm
      `web/src/game` has no new import and the `payment` capability's existing
      tests still pass unchanged
- [ ] 6.3 Confirm the layer rules still hold — verify `npm run lint` passes and
      no `@x402` import reaches `web/src/game` or the dev page

## 7. The real round trip, and the real chain

- [ ] 7.1 Add a round-trip check over a real socket on an ephemeral port: unpaid
      request, assert the payment-required answer and its requirements, repeat
      with the signature — verify it fails when the payment header is withheld
- [ ] 7.2 Read the protocol header names from `@x402/core` rather than string
      literals — verify by asserting the check and the implementation reference
      the same exported names
- [ ] 7.3 Add a live payment check to the existing `npm run test:network`
      command, paying a small EUDemo amount — verify it is excluded from
      `npm run check` and the pre-commit hook, and that the exclusion is
      asserted, not assumed
- [ ] 7.4 Run the live check by hand once and confirm on chain that EUDemo moved
      player to merchant, that VG Facilitator's EUDemo holding is still nil, and
      that its CCD fell by the fee only
- [ ] 7.5 Play a round by hand in the browser against the real server and
      confirm a payment succeeds end to end — the project's standing by-hand
      step, because a stand-in and the real thing can disagree about what
      decides an answer

## 8. Integration

- [ ] 8.1 Run `npm run check` and verify every test passes with no network
      required
- [ ] 8.2 Update `README.md` with how to run a real payment and which settings
      it needs — verify the documented commands run as written
- [ ] 8.3 Verify the four settings are the only new required ones, and that a
      fresh clone with `.env.example` copied and the two keys pasted starts the
      server

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- `docs/HANDOFF.md`'s next-changes list moves on to agent 1309 as a separate
  Concordium-native service.
