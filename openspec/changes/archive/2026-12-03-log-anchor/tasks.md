# Tasks

Seven sections. **Stop after each one** — report, `npm run check`, commit,
push, and wait for the go-ahead, per `CLAUDE.md`. Sections 1–5 and 6.0 sign
nothing, submit nothing and spend nothing; **only section 6 spends**, and it is
gated behind `VG_ALLOW_LIVE_PAYMENT` and a go-ahead.

## 1. The vocabulary and the record's head

- [x] 1.1 Add `packages/shared-types/src/trust-anchor.ts` declaring
  `AnchorFacts` (`version`, `seq`, `hash`, optional `previous` — and **no
  order reference**), `Anchor` (an indexed, confirmed anchor: `seq`, `hash`,
  `transaction`) and `AnchorStanding` as the four-outcome union
  (`none` | `anchored` with `seq`/`hash`/`transaction`/`beyond` |
  `contradicted` with `seq`/`transaction` | `unconfirmed` with `reason`), data
  only, exported from the package index. Verify `npm run typecheck` passes and
  the package's existing plain-data compile-time proof covers the new shapes.
- [x] 1.2 Add a compile-time proof that an `unconfirmed` standing has nowhere
  to put a position or hash, and that the standing names exactly its four
  outcomes so a fifth cannot be added without every reader's switch being
  revisited. Written as failing type aliases over an `AssertTrue` helper —
  the package's existing `AssertRecordable` idiom — rather than
  `// @ts-expect-error`, because the package ships no JavaScript and so has no
  value-level assertion available. Verify by violating both and confirming
  `tsc --noEmit` fails on each.
- [x] 1.3 Add `head()` to `TrustLog` in `server/src/log.ts`, answering
  `{seq, hash}` from the last entry's **stored** hash — never a rehash — with
  `{seq: 0, hash: CHAIN_ANCHOR}` for an empty record and the existing
  `LogOutcome` shape for an unreadable one. Verify new cases in
  `server/src/log.test.ts`: five entries, empty, after an append, unreadable,
  and an edited latest entry whose stored hash is still answered unchanged.

## 2. The bytes

- [x] 2.1 Add `server/src/anchor-bytes.ts` with a pure builder from
  `AnchorFacts` to `Uint8Array`: UTF-8 JSON, fixed key order `v, seq, hash,
  prev`, `prev` omitted when absent, and a refusal when the bytes exceed
  `MAX_REGISTER_DATA_BYTES = 256` that says the bytes were too long. Verify in
  `server/src/anchor-bytes.test.ts`.
- [x] 2.2 Pin the byte length as a literal: a test asserting **167** bytes for
  a five-digit position with a predecessor and **89** for a first anchor, so
  the headroom under 256 is a proven number rather than an estimate; and a
  test that an over-long value is refused with nothing submitted. Verify both
  tests pass.
- [x] 2.3 Probe that the bytes name nothing that unlocks anything: a test that
  the built bytes contain no order reference even when the record's latest
  entry carries one, and that `AnchorFacts` has no field an order reference
  could be put in. Verify the test reads the bytes as text and asserts the
  absence.
- [x] 2.4 Add a reader that parses those bytes back into `AnchorFacts`,
  rejecting anything that is not the shape we write — wrong version, missing
  field, unknown field. Verify a round-trip test and one rejection test per
  failure mode in `server/src/anchor-bytes.test.ts`.

## 3. The standing, with no chain in sight

- [x] 3.1 Add `server/src/anchor-standing.ts`: one pure function from
  `(entries, indexedAnchor | none, bytesOnChain | unavailable)` to
  `AnchorStanding`, with no I/O. Verify `server/src/anchor-standing.test.ts`
  covers `none`, `anchored` with the count beyond, `unconfirmed` carrying a
  reason, and that `unconfirmed` never claims either way.
- [x] 3.2 Probe `contradicted` in the failing direction: the rehashed-suffix
  case from `server/src/log-chain.test.ts:292` must come out `contradicted`
  while `verifyChain` still reports `intact`; a record shorter than its anchor
  must come out `contradicted`; and an index line whose chain bytes name a
  different hash must come out `contradicted`, not `unconfirmed`. Verify all
  three tests pass.
- [x] 3.3 Probe that an anchor proves only its prefix: an anchor at entry 4
  with a record of 7 reports `anchored` at 4 with 3 beyond, and a break at
  entry 6 leaves the standing `anchored` at 4 while the verdict reports the
  break. Verify both tests pass.
- [x] 3.4 Add `server/src/anchor-index.ts` over `server/.anchors.jsonl` —
  append-only, one line per confirmed anchor, newest last, `latest()` and
  `append()`, an unreadable file reported as an outage and never as no
  anchors, path derived from the module's own location like `LOG_PATH`. Verify
  `server/src/anchor-index.test.ts` covers append-after-append leaving the
  first unchanged, empty, unreadable, and a half-written final line. Add
  `.anchors.jsonl*` to `.gitignore`.

## 4. Writing an anchor

- [x] 4.1 Add `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS` to `server/src/config.ts`
  (optional, default 60000) by the four-edit pattern — field, default, read,
  and **both** the problem-collecting loop and the narrowing chain — then to
  `.env.example` under its own banner and to `docs/handoff/concordium.md`.
  Verify `server/src/config.test.ts` probes it in the failing direction and
  asserts the refusal names the setting and never its value.
- [x] 4.2 Add `server/src/anchor.ts`: `createAnchorWriter` behind a narrow
  seam a test can supply (submit bytes → transaction; read a transaction →
  bytes or not-yet), with its own `giveUpAfter` + `within` pair copied per the
  house convention and its reasons written locally. It builds facts from the
  log's head, submits, waits to finalisation under the deadline, reads the
  bytes back, compares them to what was sent, and only then appends to the
  index. Verify `server/src/anchor.test.ts` against the stand-in seam.
- [x] 4.3 Probe the write path in the failing direction: nothing to anchor on
  an empty record; the deadline passing leaves the index untouched and says
  the deadline passed; bytes that read back different leave the index
  untouched and say they did not match; a submit that throws is reported and
  never indexed. Verify all four tests pass and the index is asserted
  unchanged in each.
- [x] 4.4 Add one signing queue for the server's fee-paying account, built
  once beside the facilitator with `createQueue()` as `log.ts` does for
  appends, and pass it to both callers: the `POST /settle` handler's call to
  `facilitator.settle(...)` in `server/src/facilitator.ts`, and the anchor
  writer. Hold it for build-sign-submit only and release it before any wait on
  the chain; leave `POST /verify` unqueued, as it signs nothing. Verify every
  existing payment test in `server/src/facilitator.test.ts` and
  `server/src/payment.test.ts` still passes unchanged.
- [x] 4.5 Probe the queue in the failing direction: a test that an anchor and
  a settlement started in the same tick never overlap — the second does not
  begin building until the first has submitted — asserted by instrumenting the
  stand-in signer to record enter and leave order, so an overlap fails rather
  than merely being unlikely. Verify it fails when the queue is removed.
- [x] 4.6 Probe that the queue does not make a payment wait on the chain: a
  test where an anchor has submitted and is waiting out its finalisation
  deadline, and a settlement started meanwhile completes without waiting for
  it. Verify the test fails if the queue is held across the finalisation wait.
- [x] 4.7 Set each anchor's `previous` from the index's latest transaction.
  Verify a test that two concurrent anchor calls produce two anchors where the
  second names the first, and that neither is lost.
- [x] 4.8 Wire the real signing path: `Transaction.registerData` with a
  `DataBlob`, `buildBasicAccountSigner(settings.facilitatorSigningKey)`,
  `getNextAccountNonce`, an expiry, submit, and `getBlockItemStatus`
  narrowed by the SDK's own `TransactionSummaryType.AccountTransaction` and
  `TransactionKindString.RegisterData` enums for the read-back — leaving
  `server/src/chain.ts` untouched. **Written and typechecked only; nothing in
  this section runs it, so no transaction has been signed or submitted.** The
  first real one is section 6, by hand, on the go-ahead. Verify `npm run check`
  passes, that nothing imports this module yet, and that no key, environment
  or setting value is written out anywhere on this path.

## 5. Through the server and onto the page

- [x] 5.1 Add `POST /anchor` to `server/src/http.ts`: an empty body, a body
  carrying any field rejected rather than ignored, `405` for a wrong method
  via the existing `POST_ONLY_PATHS`, `503` when no anchor writer is wired,
  and an answer carrying the anchor written or the reason none was. Verify new
  cases in `server/src/http.test.ts`.
- [x] 5.2 Grow the `GET /log` answer with an `anchor` standing, computed from
  the index and the bytes the chain holds under the deadline, degrading to
  `unconfirmed` when the node cannot be asked. Verify `server/src/http.test.ts`
  covers `none`, `anchored`, `unconfirmed`, and `intact` paired with
  `contradicted`.
- [x] 5.3 Fire the automatic anchor after `/pay` has answered and the payment
  entry has been noted, only when the payment settled: fire-and-forget,
  failures to the server's own output, the payment never waiting on it or
  failing because of it. Verify tests that a payment is answered before the
  anchor runs, that a node refusing the transaction changes the payment's
  answer not at all, and that a refused payment anchors nothing.
- [x] 5.4 Read and re-validate the `anchor` field in
  `web/src/services/trust-log.ts`, collapsing anything malformed to a reason
  the browser wrote, and add a writer for `POST /anchor` with
  `AbortSignal.timeout`. Expose both through `web/src/dev/round-session.ts`
  and re-export the types the page needs. Verify the web tests cover each
  malformed answer.
- [x] 5.5 Show the standing in `web/src/dev/round-page.ts` beside the verdict —
  plain text, no layout invented — naming the position proven, the count
  beyond it and the transaction, and reword the intact line so it only calls
  itself mere self-consistency when nothing is anchored. Add a
  `data-action="anchor"` control that anchors now and re-reads. Verify
  `web/src/dev/round-page.test.ts` covers all four standings, the reworded
  intact line, and the control being present and pressable on an empty record.
- [x] 5.6 Document the anchor in `web/src/dev/README.md`: the control, the four
  standings in the words the page uses, the byte format, and how to read an
  anchor back from a block explorer by hand. Verify the documented by-hand
  steps run as written.

## 6.0 Before anything is spent

Nothing here signs, submits or spends. It is the preparation that makes the
spending section safe to run once rather than twice.

- [x] 6.0.1 Add `server/src/anchor-preflight.script.ts` — reads only, submits
  nothing: the record's state and head, the index's state, the exact bytes the
  next anchor would register with their length against the 256 cap, the
  fee-paying account's CCD, the paying account's EUDemo, a leftover record
  backup, whether the merchant agent answers, and the standing right now. It
  prints no setting's value, only chain state, file state and bytes. Verify by
  running it against the real testnet and reading its output for anything that
  looks like a setting.
- [x] 6.0.2 Add `server/src/tamper-log.script.ts` — edits one entry and
  rehashes that entry and every one after it, so the record verifies as
  `intact` and is not the record that was written. Backs up to
  `.log.jsonl.bak` first and refuses to overwrite an existing backup, because a
  second run would destroy the only good copy of a gitignored file. Verifies
  its own rewrite and refuses to claim success if it did not come out intact.
  Takes `--at <n>`, defaulting to the first entry.
- [x] 6.0.3 Keep both out of everything that ships: `tsconfig.build.json`
  excludes `src/**/*.script.ts`, so they are typechecked and linted like
  everything else and emitted nowhere. Add `server/src/scripts.test.ts`
  asserting the exclusion, that the scripts exist so the test is about
  something, that nothing which ships imports one, that no route mentions them,
  and that a build which has been made contains none of them. Verify by
  running `npm run build --workspace @voxel-guard/server` and listing `dist`.
- [x] 6.0.4 Add `npm run preflight:anchor` and `npm run tamper:log` to the
  server workspace, and document both in `web/src/dev/README.md` together with
  the budgeted by-hand sequence — four anchors and one paid round, with one
  anchor spare — including the back-chain read, the index-loss proof and the
  contradicted demonstration. Verify the documented commands run as written.

## 6. Against the real chain, and by hand in a browser

The tools and the written sequence for 6.3, 6.4 and 6.6 are in §6.0 and
`web/src/dev/README.md`. **Nothing below runs without the go-ahead: it spends.**

- [x] 6.7 Fix what the round found: the automatic anchor read the record's head
  before the payment's own entry had been appended, so it covered the delivery
  and missed the payment it was meant to notarise. Wait for the recorder to
  drain before anchoring — still after the answer has been sent, still nothing
  the caller waits on. Verify with a test using a real record, a real recorder
  and a real `createAnchoring`, asserting the anchored position is the payment
  entry's; and by reverting the fix and confirming the test reports `seq 0`.
- [x] 6.8 Fix the second thing the round found: the tamper script advised
  restoring a backup without comparing it to the record, and a 7-entry backup
  from the day before sat beside an 18-entry record. Report both entry counts
  and times, suggest restoring only when the backup is not shorter, and suggest
  moving it aside otherwise. Do the same in the pre-flight, which gave the same
  advice. Verify both branches by planting each kind of backup and confirming
  the record is byte-identical afterwards.

- [x] 6.1 Add `server/src/anchor.network.test.ts`, excluded from
  `npm run check` by the existing `*.network.test.ts` pattern and gated behind
  `VG_ALLOW_LIVE_PAYMENT === 'yes'` with the gate itself asserted as
  `payment.network.test.ts` does: anchor for real, wait to finalisation, read
  the bytes back from the node and assert them byte-for-byte equal. Verify the
  gate test passes with the opt-in unset and the excluded-by-config assertion
  holds.
- [x] 6.2 Record the real anchors in `docs/handoff/concordium.md` beside the
  two payments already there, with the measured fee. **The live evidence is the
  by-hand round, not the gated test:** four anchors were written from the
  harness on 2026-12-03 and `1d6d90f1…` was decoded on ccdexplorer to confirm
  its `prev`. The network test was verified gated *off* — three live cases
  skipped, nothing spent — and deliberately not run live, because the round had
  already proved the path and a fifth anchor would have spent for nothing.
- [x] 6.3 Prove the back-chain and the loss of the index by hand: write two
  anchors, confirm the second names the first, then move `.anchors.jsonl`
  aside and confirm the second anchor's bytes still reach the first from the
  chain alone. Verify by reading both transactions back from the node, and
  record what was done.
- [x] 6.4 Prove `contradicted` by hand in the browser: play a paid order so an
  anchor is written, stop the server, edit an entry and rehash every entry
  after it so the chain reads intact, restart, and confirm the page reports
  intact-and-contradicted. **Commit or stash first** — this edits files the
  record owns. Verify by the page's own readout.
- [x] 6.5 Update `docs/handoff/obligations.md`: strike the known gap "an intact
  chain is not a proof that the record was not rewritten" as closed for the
  prefix an anchor covers, and state what remains uncovered — the tail beyond
  the anchor, and a reader outside this repo. Then update `docs/HANDOFF.md`
  and `docs/handoff/next.md` to put age verification first. Verify by reading
  the three files for anything the change has made untrue.
- [x] 6.6 Run `npm run check` on the `.nvmrc` Node and the by-hand browser
  step end to end: a round played to a paid delivery, the anchor appearing on
  its own, the control pressed, the standing moving to cover the served
  delivery, and the transaction opened in an explorer. Verify every check
  passes and the explorer shows the bytes the page named.

## Workflow follow-up

- Archive the change once the sections are done and the go-ahead is given.
- Verify the archived result with `openspec validate`.
