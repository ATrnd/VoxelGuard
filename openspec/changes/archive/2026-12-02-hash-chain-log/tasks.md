# Tasks

**Status: 21/21 — complete, 2026-12-02.**
Twenty-one tasks in eight sections, after the writer change was approved with
the trail split in two. This change is the server's half of it: the chain, the
file, and the server writing down everything it witnesses. Every entry it
produces is `server-observed`, and there is no route by which anything else can
add to the log — the append route, the player-action payloads and the recorder
are `browser-reported-log`. The first plan had one writer, the browser,
relaying the server's own work; `design.md` records why that was the wrong
shape.

The deferred checks-in-the-log question is decided in `design.md` before any of
these: the checks are recorded, in the server's own verification entry, and no
event changes shape.

Each section ends with `npm run check`, a commit and a push, and then waits for
the go-ahead before the next one. Section 7 is the by-hand browser round and
the tamper; it spends real EUDemo, because a payment entry can only be
witnessed by a payment, so it stops first and is gated behind
`VG_ALLOW_LIVE_PAYMENT=yes`.

## 1. The log's vocabulary

- [x] 1.1 Declare the log's shapes in `packages/shared-types/src/trust-log.ts`
      — an entry carrying its position, the previous hash, its source, a
      payload and its own hash; a source naming both `server-observed` and
      `browser-reported`; the three server payload kinds, verification with its
      checks or its reason, payment, and delivery; a verdict of either
      intact-with-a-count or broken-at-a-position-with-a-problem, where the
      problems tell contents-not-matching-their-hash from a link pointing
      elsewhere, from a gap, from an unanchored first entry; and the view that
      carries entries together with their verdict — verify no payload has a
      field for a role, the delivery payload has no field for a delivery
      reference, and the verification payload cannot carry both checks and a
      reason.
      **Done:** `trust-log.ts`, 9 exported types — `LogSource`,
      `VerificationPayload`, `PaymentPayload`, `DeliveryPayload`, `LogPayload`,
      `LogEntry`, `LogProblem`, `LogVerdict`, `LogView`. No field for a role
      anywhere; `role` appears once in the file, in a comment saying it never
      appears. No `deliveryRef`: the delivery payload is the order plus
      `kept | served | refused`, and `design.md` records why — the reference is
      due to become unguessable, and an append-only record cannot give back a
      value that later turns into a secret.

      Two things the plan did not anticipate. `PaymentPayload` mirrors
      `PaymentOutcome`'s five outcomes rather than the three the plan assumed,
      because `unknown` is a real outcome the server witnesses when it resolves
      a payment, and leaving it out would have meant a resolution it could not
      record. And "cannot carry both checks and a reason" is weaker than the
      plan implied: the union stops an `unavailable` payload *having* a
      `checks` field, which is the guarantee that matters, but structural
      typing still lets a wider object satisfy the type at a call site. Probed
      and recorded below rather than overstated.

- [x] 1.2 Prove at compile time that every one of them survives being written
      and read back as plain data, reusing `VerificationCheck` rather than
      declaring a second one, and export them from the package index and its
      README table — verify `npm run typecheck` passes, that the proof fails to
      compile when a non-plain field is added, and that the file declares no
      functions, since the package ships no JavaScript and a runtime list of
      payload kinds therefore cannot live in it.
      **Done:** four proofs — `LogEntryIsRecordable`,
      `LogPayloadIsRecordable`, `LogVerdictIsRecordable`,
      `LogViewIsRecordable` — over a local `JsonValue` and `AssertRecordable`,
      following the per-file pattern in `web/src/game`. `VerificationCheck` is
      reused from `./verification.js`, not redeclared. Exported from the
      package index and added to the README table, with the note about why the
      kinds list cannot live here.

      `JsonValue` is declared locally, which makes a third copy alongside
      `web/src/shared` and the per-file ones in `web/src/game`. Safe, and for a
      different reason than `Branded`'s duplication: `JsonValue` is structural
      with no `unique symbol`, so the copies are the same type and interchange
      freely, where two brands would not. Said so at the declaration.

      Both guards probed in the failing direction by appending them to the file
      and confirming `tsc` rejects them, then removing the probe —
      `AssertRecordable<{ readonly when: Date }>` fails TS2344 ("Date is not
      assignable to JsonValue"), and
      `Extract<VerificationPayload, { outcome: 'unavailable' }>['checks']`
      fails TS2339 ("Property 'checks' does not exist"). So an outage provably
      cannot carry evidence about an agent.

      **The proof is typecheck-only, and the test count did not move
      (1162 → 1162).** `packages/shared-types` has no `test` script — it ships
      no JavaScript, so there is nothing to run — and `npm run check` therefore
      covers these shapes through `tsc` alone. A round-trip executed against
      real values arrives in §2, where the server's chain module hashes and
      rereads them.

## 2. The chain, as pure functions

- [x] 2.1 Write the canonical form and the hash in a new `server/src` module: a
      recursive key-sort that leaves array order alone, and a hash over the
      entry's position, previous hash, source and payload, excluding its own
      hash — verify two entries whose fields were written in different orders
      hash identically, that changing any one of position, previous hash,
      source or payload changes the hash, and that the same payload at two
      positions hashes differently.
      **Done:** `server/src/log-chain.ts` — `canonical` sorts object keys
      recursively and leaves array order alone, because the checks behind a
      verdict are a sequence and not a set. `hashEntry` is sha256 over
      `canonicalBytes` of `EntryToHash`, which is `Omit<LogEntry, 'hash'>`
      rather than a hand-written shape, so a field added to the entry is hashed
      instead of silently left out — the one mistake here that would not fail
      loudly. `CHAIN_ANCHOR` is 64 zeros.

      All four hashed fields probed: changing `seq`, `prev`, `source` or
      `payload` each changes the hash; field write-order does not; the same
      payload at two positions hashes differently.

- [x] 2.2 Write the verification over a list of entries, answering intact with
      a count or the first break with its position and problem, anchoring the
      first entry against a fixed starting value — verify an unedited chain is
      intact, an empty list is intact and holds none, and that when two entries
      are broken the earlier one is reported.
      **Done:** `verifyChain` walks once, carrying `prev` forward rather than
      indexing backwards, and returns on the first failure. Checks run in a
      fixed order — unanchored first entry, then position, then link, then
      contents — so breaking two things at once always names the same problem,
      the discipline `round-state.ts:256` already applies to the game's rules.
      `at` is the position in the file counting from 1, which for a gap names a
      position that has no line.

      **The plan asked for a distinction that cannot exist.** It assumed a
      removal and a swap were tellable apart, and I had written a spec scenario
      claiming it. Because `seq` is hashed, both present identical evidence at
      the first break: an entry whose own hash is sound in a place that is not
      its own. Separating them needs reading ahead for the missing number,
      which is no longer reporting the first break. Both are now
      `position-missing`; `link-points-elsewhere` keeps the narrower real case
      of a re-pointed entry that was rehashed to match. The spec scenario was
      corrected and `design.md` records it rather than the implementation being
      bent to fit.

- [x] 2.3 Probe every tamper shape in the failing direction — an edited
      payload, a forged source, a deleted entry, two entries swapped, a
      re-pointed previous hash, a deleted first entry, and a suffix rehashed
      after an edit. Verify each is caught at the right position with the right
      problem, and record in the test what the last one proves and does not: a
      fully rehashed suffix reads as intact, which is the limit `log-anchor`
      closes.
      **Done:** `server/src/log-chain.test.ts`, 16 tests, server 467 → 483.
      Every shape caught at the right position with the right problem: edited
      payload, forged source, two edits (earlier named), deleted entry, swapped
      pair, deleted first entry, re-pointed-and-rehashed link. Plus intact for
      a sound chain, an empty one, and one reformatted with its fields in
      another order.

      The rehashed suffix is kept as a passing test asserting `intact`, with a
      comment saying what it proves and does not — the limit is recorded rather
      than left to be discovered. Its sibling shows the tamper still caught
      when the first link is the one edited.

      **The suite was itself probed.** Weakening `rehash` to ignore the entry's
      real source failed exactly one test — the forged-source one — and left
      the other 15 passing, so hashing `source` is proven load-bearing and that
      test is proven to be what guards it. Restored from a copy and re-run
      green.

      Two notes on the test file. `noUncheckedIndexedAccess` is on, so indexing
      goes through an `at` helper that throws, which is right in a test where a
      missing entry is a broken test rather than a condition the chain handles.
      And `LogEntry` cannot be spread — `payload` is a union, which widens
      every other field to optional and the compiler refuses — so a `withPart`
      helper rebuilds field by field.

## 3. The log file

- [x] 3.1 Write the log file module beside the ledger, one JSON object per
      line, appending only, with its path derived from the module's own
      location and the source stamped by the log rather than passed in —
      verify an append lands in the file next to the installed server whatever
      directory it was started from, that appending twice leaves two lines with
      the second carrying the first's hash, and that every entry it writes says
      it was observed by the server.
      **Done:** `server/src/log.ts`. `record(payload)` takes a payload and
      nothing else; position, previous hash, source and hash are all assigned
      inside. `LOG_PATH` comes from `fileURLToPath(new URL('../.log.jsonl',
      import.meta.url))`, the ledger's rule, and the test asserts it equals the
      same expression evaluated from a sibling module — which is the guarantee
      itself, since a module-relative path cannot be moved by a working
      directory.

      The last entry is re-read from the file on every append rather than
      remembered, as `design.md` decided: remembering it would make an
      in-memory value authoritative over the file, which is backwards for a
      record whose point is that the file is the truth.

- [x] 3.2 Read the log back, treating an absent file as an empty chain and an
      unreadable one as an outage — verify a missing file answers no entries
      and not an error, an unreadable file answers an outage and never an empty
      chain, and a file whose last line is a partial write is reported as a
      break rather than skipped.
      **Done:** absent file answers an empty intact chain; a file holding
      nothing likewise; an unreadable one answers `unavailable` and never
      empty. The unreadable case is provoked with a directory where a file
      should be, so it cannot go flaky on permissions.

      **The plan needed a fifth problem, which §1 did not have.** A line that
      is not an entry at all — what a write cut short leaves behind — is not
      "contents do not match their hash", because there are no contents to
      hash. `entry-unreadable` was added to `LogProblem`. It earns its place by
      the test the removal-versus-swap lesson set: unlike those two, a damaged
      line genuinely *is* distinguishable from a deletion, so the distinction
      is real rather than invented.

      Reading **stops** at the first unreadable line rather than skipping it.
      Skipping would shift every later position and turn one damaged line into
      a record quietly disagreeing with itself. An earlier break outranks the
      damaged line, and `record` refuses to append onto damage at all, because
      chaining a sound entry to an unsound one buries the break under later
      entries that all verify.

- [x] 3.3 Serialise appends so that two recorded at once cannot be given the
      same position or the same previous hash — verify by firing concurrent
      appends that every position from the first to the last appears exactly
      once and the resulting chain verifies intact, and that the probe fails
      against an unserialised append, so it is proven to be testing the thing
      it claims.
      **Done:** appends go through a promise queue inside `log.ts`, following
      the tail on both settlements so one failure cannot stall the work behind
      it. Eight concurrent records take positions 1 to 8 exactly once and
      verify intact; twenty-five concurrent ones stay one unbroken chain.

      **Proven to have teeth, twice over.** A naive appender written inside the
      test — read the last entry, then write, with no queue — reliably forks and
      fails verification, kept as a passing test so the concurrency probes are
      not vacuous. That appender lives in the test and not behind a flag on the
      real log, because a code path existing only to be broken is the demo-only
      code `openspec/config.yaml` forbids. Then the real module was weakened by
      taking `record` out of the queue: **exactly the two concurrency tests
      failed and the other twenty passed**, so the queue is load-bearing and
      those two tests are what guard it. Restored from a copy and re-run
      green.

- [x] 3.4 Refuse a payload carrying a URL or a value shaped like a machine
      account address, naming the kind of thing found and never the value —
      verify each is refused and nothing is appended, that the refusal text
      contains no part of the offending value, and that a payment's transaction
      hash is **accepted**, since the guard has to tell a 64-character
      transaction from a base58 account address in both directions.
      **Done:** the guard walks the payload's string values rather than
      regexing the serialised blob, which is what makes the transaction case
      safe: an account address is matched as a *whole* fifty-character base58
      value, so a sixty-four-character transaction hash cannot trip it. Both
      directions tested — the address refused, the transaction recorded. URLs
      are caught by any scheme, not just http, since `file://` has no business
      here either. A refusal names the kind found, and the test asserts the
      reason contains no part of the value.

      Also added, as `design.md` named but this task did not: a size bound, and
      the runtime `PAYLOAD_KINDS` list with a compile-time assertion that it
      and `LogPayload` cover each other, so adding a kind to the type without
      adding it to the list stops the file compiling. The list cannot live in
      `shared-types` because that package ships no JavaScript. Strictly ahead
      of this task, and worth it because `record` is the single door and
      guarding one door once beats guarding two later.

      A whole round of eight real payloads passes the guard and verifies
      intact, with nothing containing `://`.

## 4. The server's own entries

- [x] 4.1 Record a verification when `/verify` answers, carrying the claimed
      token, the outcome and the checks behind it — or the reason when there
      was no verdict — verify an entry is written for a pass, a fail and an
      outage, that no entry names a role, and that a refused malformed claim
      records nothing because no verification happened.
      **Done:** `server/src/recording.ts` holds the mappings and the recorder;
      `/verify` records after it answers. The role and the registry's `issues`
      are both dropped — the role because it is a conclusion and the checks are
      the evidence, the issues because they are prose rather than evidence.
      Tested by serialising the payload and asserting it contains none of
      `legit`, `villain`, `stranger` or `role`.

      **The plan missed that a claim can name no token.** `/verify` accepts
      `claimedToken: null` and answers it, so `VerificationPayload.claimedToken`
      became `string | null` rather than flattening a claim that was never sent
      into an empty string. A malformed claim is rejected before any check runs
      and records nothing, which the test holds.

- [x] 4.2 Record a payment when it reaches an outcome, carrying the order, the
      outcome, the amount and the transaction when there is one — verify an
      entry is written for paid, pending, failed and refused, that the
      transaction is present where the outcome has one and absent where it does
      not, and that resolving a pending payment later records its own entry.
      **Done:** `/pay` records after it answers, carrying the order, the
      outcome, the amount the request named, and the transaction on exactly the
      two outcomes that have one. All five of `PaymentOutcome`'s outcomes are
      covered.

      **Resolving a pending payment is NOT recorded — a deliberate shortfall,
      not an oversight.** `/payment-status` is a question the browser may ask as
      often as somebody presses a control, and it answers from the ledger
      without submitting anything. Recording every ask would fill the record
      with entries for work that did not happen and assert something was
      witnessed when nothing was. Telling a poll that merely read the ledger
      from one that actually settled a payment against the chain needs
      `PaymentService` to say which it did — a change inside the payment path,
      which is its own task and not one to improvise here. Goes to
      `obligations.md` in §8.2.

- [x] 4.3 Record a delivery when a report is kept, served or refused, carrying
      the order and which form was served — verify each of the three is
      recorded, that a view and a download are distinguishable, and that no
      entry carries the delivery's own reference.
      **Done:** `served` and `refused` are recorded where the bytes are actually
      handed over, on the view and download routes; `kept` in
      `createKeepReport`, the only place a report is stored. Neither carries a
      delivery reference, which the test asserts directly.

      **`POST /delivery` is deliberately not recorded.** It asks where a
      delivery is and hands nothing over. Recording a question as though it were
      work is the same mistake as recording a payment-status poll, so the
      handover on the `GET` is the recorded moment.

      **A fourth `what` was needed: `not-kept`.** `createKeepReport` can fail
      after the money has moved, and the first vocabulary had nowhere to say so
      — the record would have gone quiet at precisely the most expensive failure
      the server has. It records the reason `readReport` or the store already
      gives, rather than text invented at the call site.

- [x] 4.4 Make a failing record harmless to the work — verify a verification is
      still answered, a payment still settles and a delivery is still served
      when the log cannot be written; that the failure is reported in the
      server's output and never to the caller as a failure of the work; and
      that the output names no value from the payload.
      **Done:** `note` returns `void`, not a promise — deliberately, because a
      caller that *could* await it is a caller that might, and the guarantee is
      that nobody waits. It catches a rejection and a synchronous throw and
      reports both through an injected sink, so a test reads what was said
      without listening to the console. `drained()` exists for shutdown, so an
      in-flight append is not lost; the tests use it as a consequence of that,
      not as its reason.

      Probed against all five ways a log can fail — refusing, unavailable,
      rejecting, throwing before it returns a promise, and **never answering at
      all**. `/pay` answers identically and within time in every one, and the
      report names no value from the payload.

      **The guarantee is proven, not asserted.** `/pay` was weakened to `note`,
      then `await drained()`, then answer: the never-answers case **hung for 15
      seconds and failed**, the ordering proof failed at once, and the other 25
      tests passed — so those two are precisely what guard it. Restored from a
      copy and re-run green.

      One of my own tests had to be replaced on the way: the first ordering
      check compared a flag against itself and would have passed even if
      recording ran first. It now drives `createRequestHandler` with a response
      the test owns, and asks the only question that matters — at the moment
      `record` was reached, had the answer already been written?

## 5. Reading the log

- [x] 5.1 Add the route that answers the log with its verdict, wire the log
      into `server/src/index.ts` and the request handler alongside the other
      collaborators, and put its path in the method lists where it belongs —
      verify the answer carries entries and a verdict, a tampered file is
      answered with entries and a break naming the first bad entry, the wrong
      method answers 405 and an unknown path 404, and that a whole round's
      worth of server work end to end produces a chain that verifies intact.
      **Done:** `GET /log` answers `LogView` — entries and verdict together,
      never entries alone. An unreadable record answers `503` with the outage,
      because answering an empty record instead would present a file the server
      cannot read as a record of nothing having happened. `/log` needed no entry
      in `POST_ONLY_PATHS`: the existing `method !== 'GET'` guard already gives
      a `POST` a 405, and a path beside it still gives 404.

      `index.ts` builds the log and the recorder and threads both — through
      `createPaying` so `keepReport` can record, and into the handler. The
      recorder's sink is `console.error`, the one place an outage already speaks
      up.

      The end-to-end test runs a verification, a payment, both delivery forms
      and a refusal through the real handler into a **real file**, then asserts
      the verdict is intact over five entries, the payloads are exactly right
      and in order, every source is `server-observed`, nothing reached the sink,
      and the entries contain no `://`, no `legit` and no `role`. That is the
      test that would catch a payload the chain refuses or an order that does
      not verify — neither of which the in-memory unit tests can see.

## 6. The readout

- [x] 6.1 Hand the page a log reader beside the runtime, and show the entries
      with their positions, their sources and what each payload says, read from
      the server rather than from anything the page kept — verify a played
      round lists the server's entries in order, a verification shows its
      checks or its reason, each entry shows its source, and an empty log says
      nothing has been recorded.
      **Done:** `web/src/services/trust-log.ts` reads `GET /log` and
      re-validates it field by field, the way `verification.ts` treats a
      verdict. One unreadable entry makes the **whole** answer unreadable rather
      than being dropped — dropping it would silently shorten the record, which
      is a tamper the reader would then be performing itself.

      The page receives the reader from `round-session.ts`, which re-exports
      `LogReading` so `round-page.ts` can name the type without importing
      anything under `services` — lint forbids it that, and this is the same
      seam the page already gets the runtime through. Verified by running
      `eslint` on the three files rather than assuming.

      **The readout keeps no copy.** Tested by changing the record between two
      presses and asserting the second answer is shown; a page rendering a
      remembered copy would still show the first, and could never show a
      tamper.

      **Reading on mount was removed after it broke two existing tests.**
      `restart()` runs on every cast switch, so reading there sent a request per
      toggle and made the log the first `fetch` call the report tests assert on.
      The fix was the better design: the record is the server's and no cast
      switch affects it, so it is asked for by hand — which is what the tamper
      demo needs anyway.

- [x] 6.2 Show the verdict beside the entries, naming the first broken entry
      and what is wrong with it, and say in the readout itself that intact
      means consistent-with-itself and not untampered — verify the intact line
      carries the count and the caveat, a tampered file names the right entry
      and problem, and a server that is not running says the log could not be
      read rather than reporting a verdict.
      **Done:** an intact verdict reads "Consistent with itself — not proof it
      is the record that was written", and a test asserts that clause is there.
      The wording is the task: the difference between a readout that informs and
      one that reassures. A broken chain names the entry and the problem; an
      unreachable server says the record could not be read and shows no verdict;
      an answer not shaped like a record says the same rather than showing an
      empty one.

      10 new page tests, web 399 → 409.

## 7. The round by hand, and the tamper

- [x] 7.0 **STOP HERE AND WAIT FOR AN OK.** The round below spends real
      EUDemo and is gated behind `VG_ALLOW_LIVE_PAYMENT=yes`.
      **Done:** checked before asking, 2026-12-02. Server on 8787 answers
      `{"up":true,"network":"testnet"}` and the chain is reachable at block
      51585829; agent on 8788 answers `{"ready":true}`; web dev server listens
      on 5173 — **over IPv6, so `localhost:5173` answers and `127.0.0.1:5173`
      does not.** `GET /log` answers an empty intact chain and `POST /log`
      answers 405, so the running server is the one these sections built.
      `.log.jsonl` does not exist yet: the round starts the chain at entry 1.

      VG Player holds **99.25 EUDemo**, and its address matches the one
      documented in `handoff/concordium.md` — confirmed as a match rather than
      printed, since it arrives from `.env`. That is 397 attempts at 0.25, so
      the two-attempt budget is not near any limit.

      **The budget arithmetic is worse than the plan assumed, and it is
      `obligations.md`'s known fault biting harder.** The ledger holds
      `order-1` **and** `order-2`, both settled, plus `live-100000000`.
      `newOrderRef` is a per-session counter consumed on every accepted Pay
      press (`web/src/services/round-runtime.ts:389`), and every cast switch
      rebuilds the session and resets it to zero. So the first **two** Pay
      presses are refused as already attempted and cost nothing, and only the
      **third** spends. One paid attempt buys the round; the budget's second is
      spare.

      That sharpens the first item under "Owed before the real game page": it is
      recorded there as having cost the `agent-delivery` round *one* wasted
      press. It now costs two, and it grows by one for every live round anybody
      ever plays. Goes to §8.2.

- [x] 7.1 Play a round in the browser from request to collected delivery, with
      the server and the agent running — verify the readout lists the
      verification with its checks, the payment with its transaction, and the
      delivery, each marked observed by the server; that no entry names a role,
      a URL, an address or a delivery reference; and that the verdict reads
      intact. Record the entry count, the order, the transaction and the last
      hash.
      **Done:** run by hand on 2026-12-02, with screenshots. Pay presses 1 and
      2 were refused on `order-1` and `order-2` and spent nothing; press 3 paid
      `order-3`.

      | | |
      | --- | --- |
      | order | `order-3` |
      | transaction | `b79bd9684593f802532cbcf4358c8ebfe28954686a9e57668965e96d02dc5b88` |
      | entries | 7, every one `server-observed` |
      | verdict | intact |
      | last hash | `f7997f833496a036f8acd10002030024a9bc37d0fcbc970ce4998640403fbf44` |

      The chain read: verification passed with its checks; `order-1` refused;
      `order-2` refused; **`order-3` kept**; `order-3` paid; `order-3` served
      view; `order-3` served download. No entry named a role, a URL, an address
      or a delivery reference.

      **The `kept`-before-`paid` ordering was predicted before the round and
      held.** Keeping the report happens inside `/pay` while the payment's own
      entry is written after the answer goes out, so that is genuinely the order
      the server witnessed them in. It reads as a bug and is not; it is now
      written down in `web/src/dev/README.md` so the next person does not have
      to work it out.

      One expected absence worth recording: the server establishes the verdict
      again during payment, and that re-check produces **no** second
      verification entry, because only the route records.

- [x] 7.2 Tamper by hand and watch it be caught: stop the server, edit one
      entry's payload in `.log.jsonl` in an editor, restart and refresh the
      readout — verify it names that entry as the first broken link with its
      contents not matching its hash. Then change a source and verify the same.
      Then delete a different line and verify a gap is named instead. Restore
      the file and verify it reads intact again. Record what the readout said
      for each.
      **Done:** by hand against the real file, with screenshots.

      | tamper | readout |
      | --- | --- |
      | `claimedToken` in entry 1 changed | `BROKEN at entry 1: contents-do-not-match-hash` |
      | entry 2's source set to `browser-reported` | `BROKEN at entry 2: contents-do-not-match-hash` |
      | line 3 deleted | `BROKEN at entry 3: position-missing` |
      | restored from the backup | intact, 7 entries |

      The second one is the one worth having: **a forged source is caught like
      any other edit**, which is what hashing `source` was for. Nothing in the
      product exists to perform any of these — the demo is done from outside
      with an editor, which is the point.

## 8. Closing up

- [x] 8.1 Add `.log.jsonl` to `.gitignore`, and note the tamper procedure in
      `web/src/dev/README.md` where somebody will find it — verify the file
      does not appear in `git status` after a round, and that the note says
      plainly what an intact verdict does and does not prove.
      **Done:** `.log.jsonl*` ignored — the glob rather than the bare name, so
      it also covers the backup the tamper demo now tells people to make.
      Confirmed absent from `git status` with the real post-round file and its
      `.bak` both present.

      `web/src/dev/README.md` gains "The log, and proving it can be broken": how
      to read the record, the tamper table above, why a removal and a reordering
      answer the same, the `kept`-before-`paid` ordering, and — in those words —
      that intact means "nothing careless has happened to this file".

      It also **corrects a paragraph this change made wrong.** The README said
      the first paid press is refused and "the next press mints `order-2` and
      goes through". That stopped being true the moment `order-2` settled. It
      now says you must press once per order the ledger already holds, and
      gives the one-liner that counts them.

- [x] 8.2 Update the handoff — `status.md` for the new capability and the test
      counts; `decisions.md` for the writer split, the checks decision, the
      hashed source, and the delivery reference deliberately left out;
      `obligations.md` to retire the deferred checks question and record what
      `design.md` leaves open, including the gap an unrecorded answer leaves
      that the chain cannot see; and `next.md` for the two changes that follow
      and what each closes. Then `npm run check`, commit, push,
      `openspec validate --strict`, archive the change and promote its specs.
      **Done:** `status.md` to 18 capabilities and 220 requirements, tests 1245,
      18 archived, with the round's order, transaction and last hash.
      `decisions.md` gains seven entries — the writer split, a record being
      worth less than the work it describes, the checks decision, chaining not
      being comprehension, serialised appends, refusing to claim a distinction
      that cannot be made, and never recording a value that may become a
      secret.

      `obligations.md` retires the deferred checks question as settled and
      records what the log leaves open: the gap an unrecorded answer leaves,
      `/payment-status` not being recorded, unbounded growth with whole-file
      verification, and — under proven gaps — that an intact chain is not proof
      the record was not rewritten.

      **`next.md` was reordered rather than appended to.** Unique order
      references is now item 1, promoted out of owed work, because the round
      proved the waste grows by one per live round. `browser-reported-log` and
      `log-anchor` follow it.

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- The limitations named in `design.md` go to `docs/handoff/obligations.md` as
  owed work and deferred questions, not into this change: the log grows without
  bound, verifying re-reads the whole file, an answer the server could not
  record leaves a gap the chain cannot see, the log is not yet a narrative of a
  round, and a rehashed suffix reads as intact until there is an anchor.
- `browser-reported-log` is next and is not planned yet: the append route that
  stamps the source and refuses a caller that claims one, the player-action
  payloads, the recorder, the readout showing both sources, and what ties a
  browser-reported pick to the server-observed verification that followed it.
- `log-anchor` follows that, and is what makes an intact verdict mean more than
  internally consistent.
