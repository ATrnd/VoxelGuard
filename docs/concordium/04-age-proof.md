# 4 · Zero-knowledge 18+ proof

The age-restricted shop unlocks only when the player proves they are 18 or older with a Concordium ID verifiable presentation (V1). The wallet shares a date-of-birth **range** proof. No birthdate, account address or other attribute is revealed.

## Flow

| #   | Step                     | Detail                                                                                                                                                                                                                                                               |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Connect                  | Browser connects Concordium Wallet for Web **before** the server is asked anything (an unconnected wallet would waste a request anchor)                                                                                                                              |
| 2   | `POST /age-check/begin`  | Server mints a session, builds the claim: `addAccountOrIdentityClaims(issuers, b => b.addMinimumAge(18))`, one range over `dob`. Refuses before writing the request anchor if the claim would disclose anything                                                      |
| 3   | Request anchor           | `VerificationRequestV1.createAnchor` → CBOR `{type:'CCDVRA', version:1, hash}`, 61 bytes, submitted as `register-data` by the facilitator; polled until finalized (~7 s). The wallet refuses a request whose anchor is not final                                     |
| 4   | Wallet                   | `requestVerifiablePresentationV1(request)` → `VerifiablePresentationV1`                                                                                                                                                                                              |
| 5   | `POST /age-check/finish` | Server judges with `VerificationAuditRecordV1.createChecked`: contexts match · presentation verifies against the node · every credential `Active` · request anchor registered on chain · proven claims match the asked claims. Plus our own check: nothing disclosed |
| 6   | Audit anchor             | On a pass only: `VerificationAuditRecordV1.createAnchor` → CBOR `CCDVAA`, `register-data`. Written after the answer; it never delays or reverses a pass                                                                                                              |
| 7   | `POST /age-check/state`  | Browser asks the server whether the session is unlocked; it never decides itself                                                                                                                                                                                     |

| Item            | Value                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| Issuers         | `IdentityProviderDID` per `AGE_IDENTITY_PROVIDERS` (testnet 0–3)                                                      |
| Minimum age     | `AGE_MINIMUM_YEARS` (18); bound is exclusive                                                                          |
| Proof body      | real presentation 6,377 bytes; `/age-check/finish` capped at 64 KiB, other routes 4 KiB                               |
| Session         | in memory, judged once, expires after `AGE_SESSION_TTL_MS` (15 min); a restart locks everything                       |
| Outage handling | node silent, slow or throwing → `unavailable`, never `failed`. The node is asked again after any rejection            |
| Not used        | `createAndAnchor`, `registerAnchor` (they sign outside our nonce queue); the hosted V0 verifier                       |
| Cost            | 4.4–5.7 CCD per anchor: 8.9–11.4 CCD per pass, one request anchor when a check does not pass; paid by the facilitator |

The game links the **request** anchor ("View record"). The audit anchor's transaction is kept server-side only.

**Code:** `server/src/age-claims.ts`, `age-proof.ts`, `age-proof-node.ts`, `age-anchoring.ts`, `age-gate.ts` · `web/src/services/age-flow.ts`, `age-check.ts`, `wallet.ts` · `web/src/ui/age-lock.ts`
**Tests:** `age-claims.test.ts`, `age-proof.test.ts`, `age-judging.test.ts`, `age-gate.test.ts`, `age-http.test.ts`, `age-anchoring.test.ts`, `age-flow.test.ts`, `wallet.test.ts`, `age-lock-round.test.ts`
**Proof:** request [`d1cc708a…51ad`](https://ccdexplorer.io/testnet/transaction/d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad) → audit [`79843c2e…66db`](https://ccdexplorer.io/testnet/transaction/79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db) 14 s later, carrying exactly the trust-log entry's record hash. 14 request and 7 audit anchors in total: [age anchors](transactions/age-anchors.md).
