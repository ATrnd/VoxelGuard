# Tasks

## 1. The stop-gate

Nothing else starts until this group passes. The two behaviours below were
confirmed by reading `@x402/concordium@2.32.0`'s source before this change was
planned (see `design.md` — Decisions), but that was a read of an unpacked
tarball outside the repo. This group pins them against the installed package
with checks that fail loudly if 2.32.0 behaves differently. **If either gate
fails, stop and report it — do not work around it.**

- [x] 1.1 Add `@x402/core@2.32.0` and `@x402/concordium@2.32.0` to `server`, and
      verify `npm run check` still passes and `npm ls @concordium/web-sdk`
      reports a single 12.1.0 with no duplicate SDK
- [x] 1.2 Write a check proving an explicit `{amount, asset: 'EUDemo'}` price in
      atomic units is passed through unchanged and needs no asset registration —
      verify it asserts the returned amount and asset match what went in, with
      EUDemo absent from `DEFAULT_ASSETS`
- [x] 1.3 Write a check pinning what a money string actually does. **Measured:
      a bare money string is NOT refused — it silently resolves to USDR.** The
      throw only happens when a ticker the network lacks is named
      (`'$1.00 EUDemo'`). Both directions are asserted, so the reason task 3.2
      must make money strings unexpressible is on record
- [x] 1.4 Write a check proving an EUDemo accept is filtered out when
      `spendControls.allowedAssets` omits it, and selected when it names it —
      verify both directions, so the allow-list entry is shown to be load-bearing

## 2. Settings and secrets

- [x] 2.1 Add `CCD_PLAYER_ACCOUNT`, `CCD_PLAYER_SIGNING_KEY`,
      `CCD_FACILITATOR_ACCOUNT`, `CCD_FACILITATOR_SIGNING_KEY` and the
      per-payment cap to `server/src/config.ts` as required settings with no
      defaults — verify `config.test.ts` covers each one absent and each one
      malformed
- [x] 2.2 Verify a refusal names the new settings and leaks nothing — add a
      check asserting no part of a planted key's value appears in
      `describeProblems`' output, in the failing direction
- [x] 2.3 **STOP HERE AND TELL THE USER.** Add the settings to `.env.example`
      with placeholder values only, note that the two keys are pasted by the
      user, and verify by grepping the tracked file for anything key-shaped and
      confirming `git check-ignore .env`

## 3. Prices that cannot be money strings

- [x] 3.1 Add a price module owning EUDemo's 6 decimals and building every price
      as explicit atomic units — verify unit tests cover the decimal conversion
      including a sub-unit amount
- [x] 3.2 Make a money-string price unexpressible in the type, not merely
      avoided — verify with a deliberately failing type probe, then confirm
      `npm run typecheck` rejects it before reverting the probe
- [x] 3.3 Document in the module why the explicit form is the only form, citing
      `parsePrice`'s short-circuit — verify a reader can tell why without
      opening the library

## 4. Where to pay, established from the registry

- [x] 4.1 Add a registry question for an agent's payment-routing wallet through
      the existing `RegistryClient` seam, answering wallet / no wallet / outage
      as a value — verify unit tests cover all three without a network
- [x] 4.2 Verify an unset wallet leaves the badge verdict untouched — add a
      check that an agent with a valid badge and no wallet is still legit and
      merely unpayable
- [x] 4.3 Verify the payee comes from the wallet answer and never the owner
      account — **the fixture MUST have wallet ≠ owner**, since the cast's 1309
      has them equal and an owner-reading bug would pass otherwise
- [x] 4.4 Add the wallet question to the live registry check and confirm by hand
      that 1309 answers with its wallet — verify it is in the opt-in network
      suite, not the standard check

## 5. The payment ledger

- [x] 5.1 Add a durable payment record keyed by order reference, with states
      recorded / submitted / settled / rejected / pending-unknown — verify unit
      tests cover each transition and that the file survives being reopened
- [x] 5.2 Write the record before anything is submitted — verify a check that
      fails if submission happens first, by asserting write order rather than
      only the end state
- [x] 5.3 Refuse a second payment for an order with any record but `rejected` —
      verify checks for settled, in-flight and recorded, each refusing without
      submitting
- [x] 5.4 Resolve a `submitted` or `pending-unknown` record on startup by
      reading the chain, never by submitting again — verify a check that starts
      with a planted record and asserts nothing is submitted
- [x] 5.5 Verify a refusal before signing is distinguishable in the ledger from
      a submitted-and-rejected transaction, so a legitimate retry is still
      possible

## 6. Paying, capped and checked

- [x] 6.1 Extend the `ChainClient` seam in `server/src/chain.ts` with a
      read-only transaction-status question answering settled / not settled /
      could-not-confirm as a value — verify `chain.test.ts` covers all three
      through a stand-in `NodeReader`, never throwing
- [x] 6.2 Add a read-only balance question for the payer's EUDemo holding
      through the same seam — verify a check covering sufficient, insufficient
      and could-not-read
- [x] 6.3 Refuse before signing when the amount exceeds the configured
      per-payment cap, or the balance does not cover it — verify both refuse
      with nothing signed, and that the cap's configured value is not printed
- [x] 6.4 Add the payer module holding the player's key and signing against the
      merchant's requirements — verify its tests cover a signed payment and a
      refused demand
- [x] 6.5 Add the facilitator module holding the fee-paying key and submitting
      to the chain — verify a stand-in exercises submission and that it never
      holds EUDemo
- [x] 6.6 Add the merchant module answering `402` with the requirements and
      verifying the payment — verify its tests cover the unpaid and paid answers

## 7. Confirming settlement

- [x] 7.1 Confirm settlement by reading the chain and ignoring the
      facilitator's `success` — verify a check where the facilitator reports
      success and the chain disagrees, and the payment is **not** reported paid
- [x] 7.2 Wrap every wait in our own deadline, as `chain.ts` does, with a
      bounded number of confirmation attempts — verify a check where
      confirmation never finalises returns within the deadline and clears its
      timer
- [x] 7.3 Report an unconfirmed settlement as pending and unknown, carrying the
      transaction hash — verify it is reported neither as failed nor as
      successful, and that the three outcomes are not interchangeable
- [x] 7.4 Resolve a pending payment by re-reading the chain — verify a check
      that a pending record becomes settled or rejected from what the chain
      says, with nothing submitted
- [x] 7.5 Verify a payment that went through is never reported as failed — add a
      check asserting that a failure implies either nothing submitted or a
      chain-recorded rejection

## 8. The server's paying request

- [x] 8.1 Move the payment request and result into
      `@voxel-guard/shared-types` — verify `npm run check` passes with no
      behaviour change and nothing that runs was added to the package
- [x] 8.2 Add `POST /pay` to `server/src/http.ts`, taking an order reference,
      the agent and the amount — verify `http.test.ts` covers the success answer
- [x] 8.3 Re-establish the agent as legit by asking the registry at the moment
      of paying — verify a check where an agent legit earlier no longer
      verifies, and no payment is made
- [x] 8.4 Reject a request carrying its own outcome, a key, an account, a
      recipient or a choice of payer — verify each is rejected rather than
      ignored, in the failing direction, mirroring `/verify`'s rejection tests
- [x] 8.5 Refuse the payment when the browser's amount disagrees with the
      server's price for that order — verify the mismatch is refused and the
      reason says so
- [x] 8.6 Verify the no-leak requirement still holds for the new route — assert
      neither key appears in any response body or log line on success or failure

## 9. The browser's payment port

- [x] 9.1 Add a real `PaymentPort` in `web/src/services`, mirroring
      `services/verification.ts` — verify its tests cover paid, failed, pending
      and unreachable, each as a value
- [x] 9.2 Verify the game core is untouched by this change — confirm
      `web/src/game` has no new import and the `payment` capability's existing
      tests still pass unchanged
- [x] 9.3 Confirm the layer rules still hold — verify `npm run lint` passes and
      no `@x402` import reaches `web/src/game` or the dev page

## 10. The real round trip, and the real chain

- [x] 10.1 Add a round-trip check over a real socket on an ephemeral port:
      unpaid request, assert the payment-required answer and its requirements,
      repeat with the signature — verify it fails when the payment header is
      withheld
- [x] 10.2 Verify the three parties reach each other only over HTTP — assert
      each is separately addressable and that replacing one leaves the others
      untouched
- [x] 10.3 Read the protocol header names from `@x402/core` rather than string
      literals — verify by asserting the check and the implementation reference
      the same exported names
- [x] 10.4 Gate the live payment check behind an explicit opt-in setting **on
      top of** its exclusion from `npm run check` and the pre-commit hook —
      verify it skips without the setting and that the exclusion is asserted,
      not assumed
- [x] 10.5 Run the live check by hand once with the opt-in set, paying a small
      EUDemo amount, and confirm on chain that EUDemo moved from the player to
      1309's wallet, that VG Facilitator's EUDemo holding is still nil, and that
      its CCD fell by the fee only
- [ ] 10.6 Play a round by hand in the browser against the real server and
      confirm a payment succeeds end to end — the project's standing by-hand
      step, because a stand-in and the real thing can disagree about what
      decides an answer

## 11. Integration

- [ ] 11.1 Run `npm run check` and verify every test passes with no network
      required and no opt-in set
- [ ] 11.2 Update `README.md` with how to run a real payment, which settings it
      needs and how to set the live check's opt-in — verify the documented
      commands run as written
- [ ] 11.3 Verify a fresh clone with `.env.example` copied and the two keys
      pasted starts the server, and that a missing ledger file is created rather
      than fatal

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- `docs/HANDOFF.md`'s next-changes list moves on to agent 1309 as a separate
  Concordium-native service.
