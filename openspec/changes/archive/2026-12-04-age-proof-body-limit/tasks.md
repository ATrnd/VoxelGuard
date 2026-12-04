# Tasks

One section. It ends with `npm run check`, commit and push, per `CLAUDE.md`.

**Nothing here signs, submits or spends anything.** The whole change is a body
limit and the tests around it; the chain is not asked, and no wallet is
involved. The by-hand browser step this unblocks is `age-proof-browser` §4.2,
which is **not** part of this change and needs its own go-ahead.

Use the Node in `.nvmrc` (26.13.1) for every command.

## 1. The limit, and the tests that should have caught it

- [x] 1.1 Give `readBody` a required `limit` parameter and pass it explicitly at
  all eight call sites in `server/src/http.ts`: `MAX_BODY_BYTES` (4096) at seven,
  and a new `MAX_PROOF_BODY_BYTES` (65536) at `/age-check/finish` alone. **No
  default** — a default is how the proof route acquired a cap chosen for an order
  reference, so the next route added has to state its own. Verify by type: the
  parameter is required, so a call site that says nothing does not compile.
- [x] 1.2 Accept a presentation of the size a real one is. Verify in
  `age-http.test.ts` that a finish request whose presentation is padded to a
  realistic size — padded in hex-encoded proof values, where a proof's bulk
  actually sits, not as one long string — is read and judged rather than refused.
  **This is the case whose absence let the bug ship**, so it asserts the proof
  was judged, not merely that the status was 200.
- [x] 1.3 Keep a too-large proof refused. Verify a finish body past
  `MAX_PROOF_BODY_BYTES` still answers 413, and that the gate judged nothing —
  raising a limit must not remove one.
- [x] 1.4 Leave every other route where it was. Verify that a body which the
  finish route now accepts is still refused by the routes that take an
  identifier, and that the existing 413 case on delivery is unchanged. The
  failing direction is the one that matters: a global raise would pass 1.2 and
  1.3 and fail here.
- [x] 1.5 Confirm the 413 path never reads as a failed age check. Verify in
  `web/src/services/age-check.test.ts` that a 413 from finish answers
  `unreachable` with the server-reported-a-problem reason, and **never**
  `failed`, `unavailable` or an unlocked feature. **Test-only; the browser is not
  changed** — it already behaved correctly by hand, and this pins an answer that
  arrives through a catch-all branch rather than through a case anybody wrote.
- [x] 1.6 Pin the cutoff against the bound the wallet displayed. Verify in
  `age-claims.test.ts`, with the clock pinned to **2026-12-04** — the day the
  real wallet was asked — that a holder born **2008-12-04** passes and one born
  **2008-12-05** is refused. `Dec 05 2008` is the string the extension showed as
  the range's late end, and a date in a UI is ambiguous between the last date
  that qualifies and the first that does not; this fixes the reading as
  **exclusive** against what was observed rather than against the library's
  source. No requirement changes — this confirms one that already exists.

**Both limits were probed by violation**, against a backed-up and checksummed
copy of `http.ts`. At `MAX_PROOF_BODY_BYTES = 4096` — the old cap — 1.2 fails,
which is the live bug reproduced in a test. At `MAX_BODY_BYTES = 65536` — a
global raise — 1.4 fails **and so does the existing delivery case**, which is
the guard that would otherwise have been lost silently. File restored and
checksum matched.

## Workflow follow-up

- **Both conditions met, 2026-12-04.** `age-proof-browser` §4.2 passed end to
  end with a real proof and §4.3 passed again after the refusal; the operator
  confirmed both. The fix was never demonstrated by its tests — a presentation
  padded to a realistic size is still a fixture — and what proves the limit is a
  real wallet's proof reaching the judge, which has now happened twice.
- **The real size is measured: 6,377 bytes** (`Content-Length` on
  `POST /age-check/finish`, §4.3's confirming pass). So 65,536 is **~10×** a
  real proof, and the old 4,096 was short by about 56%. The cap stands as
  chosen; nothing here needs revisiting.
