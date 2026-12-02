# Tasks

**Status: 9/9 — complete, 2026-12-02.**
Nine tasks in six sections. The change is one thing: a reference unique across
sessions. The generator becomes an injected dependency, which is what keeps the
test churn to one new case instead of forty rewrites — see `design.md`, "The
page tests keep their literal references, deliberately".

Each section ends with `npm run check`, a commit and a push, and then waits for
the go-ahead before the next one. Section 5 is the by-hand round and spends
0.25 EUDemo **once**; for the first time the first paid press is the one that
pays, which is the evidence the change worked.

## 1. The reference

- [x] 1.1 Write the generator in `web/src/services/order-ref.ts`: `ord-`, a UTC
      stamp as `YYYYMMDD-HHMMSS`, then ten lowercase base32 characters from
      `crypto.getRandomValues` — verify every reference matches the server's
      `[A-Za-z0-9_-]{1,64}`, that two from one generator differ, that two
      generators built separately never collide, that two minted inside the same
      second still differ, and that a thousand draws reach all thirty-two
      symbols with no symbol favoured — because `byte & 31` is only unbiased
      while the alphabet divides 256, and a later change of alphabet must fail
      here rather than silently skew. Probe in the failing direction that
      nothing falls back to `Math.random` when `getRandomValues` is absent.
      **Done:** `web/src/services/order-ref.ts`, 12 tests.
      `ord-20261202-143055-a7k3m9x2qp` — 30 characters of `[a-z0-9-]`, well
      inside the server's 64. 200 draws all match the store's rule; 1000 from
      one generator are all distinct; 500 from each of two generators never
      collide; two minted inside a frozen second share the first 20 characters
      and still differ, which is the random half earning its place.

      The distribution test holds `byte & 31` to being unbiased: 10000 draws
      reach all 32 symbols with none outside 200..450 against an expected
      312.5. That is arithmetic rather than luck — 256 is exactly 8 × 32 — and
      the test exists so a later change to a 58- or 62-symbol alphabet fails
      here instead of quietly favouring the early symbols.

      Probed in the failing direction: `getRandomValues` is called exactly
      once, `Math.random` never, and when the cryptographic source throws the
      generator **throws too** rather than falling back. A weaker reference
      would look identical to a good one and would be guessable for the life of
      the record, so a throw is the safe failure.

      A fake-timer test pins the stamp to UTC. One thing this found: the first
      version of the file had no `afterEach`, so the throwing spy leaked into
      the next test and failed it. Fixed with a restore, and the comment says
      why it is there.

## 2. Injecting it

- [x] 2.1 Make the generator an injected dependency end to end: `round-session.ts`
      defaults to the unique one and accepts an override, and
      `mountDevRoundPage` passes one through — verify the default path mints
      unique references, that an injected counter is used when given, that
      `eslint` still passes since the page may name nothing under `services`,
      and that the runtime itself reads no clock and no randomness.
      **Done:** `createRoundSession(cast, parts)` defaults to
      `createOrderRefs()` and takes an override; `mountDevRoundPage(host, parts)`
      passes one through. `SessionParts` and `NewOrderRef` are re-exported from
      `round-session.ts` so `round-page.ts` can name them without importing
      anything under `services` — the same seam the runtime and the log reader
      already come through, confirmed by running `eslint`.

      The runtime is untouched: it still calls `parts.newOrderRef()` exactly
      where it did, and reads no clock and no randomness of its own.

- [x] 2.2 Stop the stand-ins minting: remove `newOrderRef` from
      `createFakeServices` so nothing in them varies with time or chance —
      verify `tsc` now refuses any runtime built without a generator supplied,
      that the stand-ins' own tests no longer assert a reference they minted,
      and that configuring them the same way twice still gives identical
      answers.
      **Done:** `newOrderRef` and its counter are gone from
      `createFakeServices`, so nothing in the stand-ins varies with time or
      chance.

      **The compile-time guarantee landed immediately and usefully.** `tsc`
      refused four call sites in `round-runtime.test.ts` that built a runtime
      from the fakes alone — exactly the "any runtime built without a generator"
      the task asked for. They now share one `partsOf` helper that adds a
      counting generator, which says in one place why those tests want
      `order-1`.

## 3. The tests

- [x] 3.1 Give `round-page.test.ts` a deterministic counter through the new
      injection point and keep its literal references — verify every existing
      page test passes with no change but the injection, so the diff shows the
      seam and not forty rewrites.
      **Done:** 16 page tests failed the moment the page started minting unique
      references, and all 16 passed again with nothing changed but the mount
      helper. Not one of the forty literal `order-1` references was rewritten.

      `mount()` and `mountAsPlayed()` are separate named helpers rather than one
      with a flag, because `exactOptionalPropertyTypes` refuses an explicit
      `{ newOrderRef: undefined }` — and two names read better than the trick I
      first reached for.

- [x] 3.2 Add the one case that uses the **real** generator, driving a whole
      order from payment to collected delivery by discovering the reference on
      screen — verify it passes, and then probe it the only way that means
      anything: make the page depend on the reference's shape and confirm this
      case fails while the other forty still pass. It is the single guard
      against the page quietly coming to need a short, numbered reference.
      **Done:** the case mounts with no injection, pays, finds the reference on
      screen, asserts it is the real shape and 30 characters, then collects,
      views and downloads under it. A `page.orders()` helper reads the
      references the page is showing.

      **Probed, and the guard is proven to be the only one.** Making the
      controls truncate the reference to seven characters — the length of
      `order-1`, so the counting tests cannot notice — failed **exactly this
      test** and left all 63 others passing. Restored from a copy and re-run
      green.

      One slip of mine on the way: I wrote the view control as `view-report`
      when the action is `view`, so the test failed on its own assertion before
      it tested anything.

## 4. What it changes elsewhere

- [x] 4.1 Record the consequences in the two places that are now wrong or
      incomplete. `docs/handoff/obligations.md`: this **partly** addresses the
      guessable delivery reference — guessing becomes impractical at fifty bits,
      and the reference is still the order reference and still not a capability
      token, so the owed fix stands; say which part is load bearing.
      `web/src/dev/README.md`: delete the paragraph about pressing Pay once per
      order the ledger holds, which this change makes obsolete — verify neither
      document still tells somebody to expect a refusal on the first press.
      **Done:** `obligations.md`'s delivery-reference item now states the
      boundary in three parts — guessing becomes impractical; the reference is
      still the order reference and still not a capability token; and the
      strength is the **fifty bits** in the random half, not the thirty
      characters' length, which is the number somebody should check. The owed
      fix is explicitly unchanged, so the item is downgraded rather than ticked.

      `web/src/dev/README.md` loses the press-counting advice — including the
      counting one-liner added only a commit ago — and says instead that the
      first paid press is the one that pays, with a note on why the harness
      tests still name `order-1`. Both documents grepped to confirm the
      obsolete advice is gone.

## 5. The round by hand

- [x] 5.0 **STOP HERE AND WAIT FOR AN OK.** The round below spends real EUDemo
      and is gated behind `VG_ALLOW_LIVE_PAYMENT=yes`.
      **Done:** checked before asking, 2026-12-02. Server on 8787 up with the
      chain reachable at block 51591086; agent on 8788 ready; web on 5173 over
      IPv6, so `localhost:5173`. VG Player holds **99.00 EUDemo** — 0.25 less
      than before the log round, which is that round's payment — and its
      address matches the documented one, confirmed as a match rather than
      printed.

      **The server accepts the new shape, proven without spending anything.** A
      freshly minted `ord-20261202-195525-4tcykybhkz` is 30 characters, passes
      the store's `[A-Za-z0-9_-]{1,64}`, and the two routes that only *ask*
      answer about the order rather than refusing its shape — `/delivery` says
      "nothing was bought for that order" and `/payment-status` says "no
      payment has been made for this order". So nothing on the server path can
      reject the format once a payment carries it.

      The running dev server serves the new generator: `order-ref.ts` comes
      back with `getRandomValues` and the base32 alphabet in it, and
      `round-session.ts` with `createOrderRefs()` as its default.

      The ledger holds `order-1`, `order-2`, `order-3` and `live-100000000`,
      all settled — **four**, so the old counter would now have needed four
      presses before one went through. The round below needs one.

      A free pre-check is included in the steps, and it is why the
      single-attempt budget is safe: a round played against the stand-ins costs
      nothing, touches no server and records nothing, and still shows the
      reference the generator minted. A stale browser tab holding the old
      counter is the one innocent thing that could waste the paid press, and
      that check catches it before anything is signed.

- [x] 5.1 Play one round in the browser from request to collected delivery —
      verify **the first paid press goes through**, which is the whole change;
      that the report is kept, viewed and downloaded under the new reference;
      that the log's entries carry it; and that `.payments.jsonl` and
      `.reports/` hold it under a name the shape guard accepts. Record the
      reference, the transaction and the log's verdict.
      **Done:** run by hand on 2026-12-02. **The first and only Pay press went
      through**, which is the whole change.

      | | |
      | --- | --- |
      | pre-check, stand-ins | `ord-20261202-200844-ejzrvntwt3` — new format, nothing spent, nothing recorded |
      | order | `ord-20261202-201101-tiafcaue5t` |
      | transaction | `53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7` |
      | spent | 0.25 EUDemo, once |
      | record | 12 entries, intact, all `server-observed` |

      Entries 8 to 12 are the verification, the report kept, the payment, and
      both forms served — the same `kept`-before-`paid` order as last time, for
      the same reason.

      The free pre-check earned its place: it proved the browser had the new
      generator before anything was signed, which is the one innocent thing
      that could have spent the single budgeted press on a stale tab.

## 6. Closing up

- [x] 6.1 Update the handoff — `status.md` for the requirement counts and the
      round, `decisions.md` for the injected generator and for what the format
      does and does not do about the delivery reference, `obligations.md` to
      retire "order references must be unique across sessions" from the work
      owed before the real game page, and `next.md` so
      `browser-reported-log` becomes item 1. Then `npm run check`, commit, push,
      `openspec validate --strict`, archive the change and promote its specs.
      **Done:** `status.md` to 225 requirements across 18 capabilities, 1258
      tests, 19 archived, with the round's reference and transaction.
      `decisions.md` gains two entries: how an identifier that outlives a
      session is minted and why the generator is injected, and — separately —
      that a mitigation is recorded as a mitigation rather than as a fix.
      `HANDOFF.md` brought up to date too, since it carries the same counts.

      **`obligations.md` needed restructuring, not just a deletion.** Retiring
      the order-reference item left "Owed before the real game page" empty, so
      **orders surviving a page reload moved into it** from unscheduled work —
      its stated precondition was a reference stable and unique enough to
      persist under, and that is exactly what this change delivered. What is
      left of it is the storage question, which is now named.

      `next.md` has `browser-reported-log` as item 1.

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- The limitations named in `design.md` go to `docs/handoff/obligations.md`, not
  into this change: the delivery reference still needs its own unguessable
  value minted when the report is kept; a reference now carries its creation
  time to the second; and the forty tests that name a reference prove nothing
  about real ones, which is what §3.2 exists to cover.
- **Orders surviving a page reload** stays owed work. This change is its
  precondition and not its companion — see `proposal.md`, "As small as it can
  be".
