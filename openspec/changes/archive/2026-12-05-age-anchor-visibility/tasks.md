# Tasks

**Five sections, server-only, and this change spends nothing.** No task here
signs or submits anything. Every chain interaction is a free read, and
`preflight:anchor` keeps its guarantee of submitting nothing — section 4 adds
to it under that guarantee, and 4.4 probes it.

**Stop after each section** — report, `npm run check`, commit, push, and wait
for the go-ahead, per `CLAUDE.md`. Use the Node in `.nvmrc` (26.13.1) for every
command.

**Every guard is probed in the failing direction.** Each section lands its own
tests; there is no test section at the end.

**This change's by-hand step is a terminal one, not a browser one, and that is
deliberate.** Checked while planning: there is no free by-hand age check — no
setting gates whether the age anchors are submitted, the request anchor
finalises before the wallet is asked, and the harness mounts the real ports.
A real pass costs ~8.85 CCD. So section 5 is `preflight:anchor` run by hand
against the real chain, free, including resolving the real audit anchor
`79843c2e…66db`. **What that leaves owed is named in 5.4** rather than quietly
skipped.

## 1. The labelled line

- [x] 1.1 Label the audit anchor's success line in `server/src/age-anchoring.ts`
      so it names itself an age audit anchor and carries both the transaction
      and the audit-record hash, using the `[voxel-guard/server]` prefix the
      repo already uses for its startup and refusal lines. Verify by the
      existing `age-anchoring.test.ts` success case, updated to assert the
      exact new string.
- [x] 1.2 Probe it in the failing direction: assert the submitted line and each
      of the two failure lines (`the audit anchor could not be submitted`, `the
      audit anchor is too long to register`) cannot be mistaken for one
      another, and that no line carries a date of birth, an account address or
      any other holder attribute. Verify the three new assertions in
      `age-anchoring.test.ts` pass.
- [x] 1.3 Write the `age-proof` delta's first requirement into the change's
      spec and confirm `openspec validate age-anchor-visibility --strict`
      reports no warning on it.

## 2. The record of audit anchors

- [x] 2.1 Add `server/src/age-anchor-index.ts`: a server-local entry type
      (transaction, audit-record hash, when it was submitted), an
      absolute-from-module-URL path at `server/.age-anchors.jsonl`, and
      `latest`/`recent`/`append` over JSON Lines, mirroring
      `anchor-index.ts`'s outcome type and its fixed in-module refusal
      reasons. Verify the new `age-anchor-index.test.ts` covers an append and
      a read back.
- [x] 2.2 Probe the failing directions in `age-anchor-index.test.ts`: a missing
      file reads as none rather than an outage; an unparseable line makes the
      whole file `unavailable`, not a shorter list; a blank line is skipped; a
      write failure answers `unavailable` with a fixed reason carrying no
      system message; concurrent appends do not interleave. Verify all five
      pass.
- [x] 2.3 Confirm the new file is ignored by git and never shipped: add
      `.age-anchors.jsonl` alongside the existing `.anchors.jsonl` ignore rule
      and verify `git status` stays clean after an append in test.
- [x] 2.4 Write the `server-runtime` delta's index-location requirement and the
      `trust-anchor` MODIFIED requirement, keeping that requirement's heading
      byte-identical. Verify `openspec validate age-anchor-visibility
      --strict` passes and that the MODIFIED block holds the whole original
      requirement plus the new scenario.

## 3. Recording an anchor when it is submitted

- [x] 3.1 Decode the registered bytes inside `age-anchoring.ts` with
      `VerificationAuditRecordV1.decodeAnchor` and append an entry on
      submission, keeping `anchor` synchronous, `void`-returning,
      never-throwing and its work inside `drained()`. Verify
      `age-anchoring.test.ts` asserts the appended entry's hash equals the
      hash the bytes carry, not one the caller supplied.
- [x] 3.2 Wire the index into `createAgeAnchoring` from `server/src/index.ts`
      as one added field. Verify `npm run check` passes with no change to any
      route, to `packages/shared-types`, or to `AgeOutcome`.
- [x] 3.3 Probe the failing directions: a record that cannot be written leaves
      the outcome `passed`, still submits the anchor, and reports the failure
      separately from a failure to anchor; a refused submission appends
      nothing; a failed proof appends nothing; bytes that do not read as a
      version 1 audit anchor append nothing and report the disagreement; and
      the outcome is answered without waiting for the append. Verify all five
      pass.
- [x] 3.4 Confirm an audit anchor still never reaches the record's index and
      never changes a standing: assert the record's index holds what it held
      and the standing is unchanged across an age check that anchors. Verify
      the new assertion passes and write the remaining `age-proof` delta
      requirements.

## 4. The pre-flight section

- [x] 4.1 Add a `the age audit anchors` section to
      `server/src/anchor-preflight.script.ts` listing the recent entries,
      newest first and bounded, each through the existing `say(label, value)`
      helper with its transaction and recorded hash. Verify by running
      `npm run preflight:anchor --workspace @voxel-guard/server` against an
      empty index and seeing it say none have been written.
- [x] 4.2 Confirm each listed anchor against the chain with the single-hash
      read, reporting confirmed, a differing hash, the other kind of anchor, or
      unconfirmed. Push a problem only for a differing hash, for the other
      kind, or for an unreadable index — never for unconfirmed, matching the
      existing treatment of a `contradicted` versus an `unconfirmed` standing.
      Verify the `NOT ready` list gains an entry for a contradiction and none
      for an unconfirmed anchor.
- [x] 4.3 Accept a transaction from `process.argv` — the script's first
      argument — and report what its registered bytes are and the hash they
      carry, whether or not the index knows it. Verify a transaction the chain
      does not know says so and does not fail the run with an error.
- [x] 4.4 Probe the submits-nothing guarantee in the failing direction: assert
      the script reaches no submit path, with and without an argument, and that
      `scripts.test.ts`'s existing rules still hold — the script stays out of
      `dist`, is imported by nothing shipped, and is unreachable from a route.
      Verify `npm run check` passes.
- [x] 4.5 Confirm no setting's value is printed by the new section, keeping the
      script's standing rule. Verify by reading the section's output against
      `.env` by hand and by the assertion that the new lines print only
      hashes and fixed labels.

## 5. By hand, against the real chain — free, submits nothing

- [x] 5.1 Run `npm run preflight:anchor --workspace @voxel-guard/server` by
      hand and confirm the new section appears, reports the index honestly, and
      the run still ends `ready`. Verify nothing was submitted by re-reading
      the fee account's balance before and after and seeing it unchanged.
- [x] 5.2 Resolve the real audit anchor `79843c2e…66db` by hand with
      `npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>`
      and confirm it reports a version 1 audit anchor carrying **exactly** trust-log
      entry 19's record hash. Verify against the hash recorded in
      `docs/handoff/concordium.md` — this is the §4.2 by-hand chain read, now
      done by the tool instead of by eye.
- [x] 5.3 Resolve a request anchor (`CCDVRA`) and a non-registration
      transaction by hand and confirm each is named for what it is rather than
      reported as an audit anchor. Verify both answers against
      `docs/handoff/concordium.md`'s recorded transactions.
- [x] 5.4 Record the round in `docs/handoff/status.md`, `concordium.md` and
      `next.md`: what the pre-flight now shows, that this change spent
      nothing, and **that the labelled line and the index entry have not yet
      been seen beside a real audit anchor** — owed at the next paid age check,
      which `obligations.md` already calls for over the unproven `failed`
      verdict. Verify by reading each file back and confirming no claim of
      by-hand evidence this change did not produce.

## Workflow follow-up

- Archive the change once `npm run check` passes and the by-hand section above
  is recorded.
- Verify the archived result and that `openspec/specs/` carries the three
  deltas.
